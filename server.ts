import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  fetchHistoricalAirQuality,
  openAqAdapter,
  resolveAirQuality,
  searchGlobalLocations,
} from './server/airQualityProviders.ts';
import {
  chatWithAirCareGemini,
  generateDailyRoutineWithGemini,
  generateIndoorGuideWithGemini,
  generateOverviewRecommendationsWithGemini,
} from './server/geminiService.ts';
import { calculateTransparentImpact } from './src/lib/emissionFactors.ts';
import type { ActivityType, AqiScaleType } from './src/types/aircare.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');
app.use(express.json({ limit: '512kb' }));

// ============================================================================
// Sensible In-Memory Rate Limiter (per IP + route bucket)
// ============================================================================
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimit(bucketName: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
        : req.socket.remoteAddress) || 'unknown';
    const key = `${bucketName}:${ip}`;
    const now = Date.now();
    const entry = rateBuckets.get(key);

    if (!entry || now > entry.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (entry.count >= maxRequests) {
      const retrySec = Math.ceil((entry.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retrySec));
      return res.status(429).json({
        error: `Rate limit exceeded for ${bucketName}. Please retry in ${retrySec}s.`,
      });
    }

    entry.count += 1;
    return next();
  };
}

// Periodic cleanup of expired rate limit buckets
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of rateBuckets.entries()) {
    if (now > v.resetAt) rateBuckets.delete(k);
  }
}, 60_000).unref();

// ============================================================================
// Auth Header Guard for User-Scoped AI Operations
// ============================================================================
function requireAuthBearer(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'Authentication required. Please sign in to use personalized AirCare AI services.',
    });
  }
  const token = authHeader.slice('Bearer '.length).trim();
  // Verify JWT structure (header.payload.signature) from Firebase Auth ID token
  const segments = token.split('.');
  if (segments.length !== 3 || token.length < 40) {
    return res.status(401).json({
      error: 'Invalid authentication token format. Please sign in again.',
    });
  }
  return next();
}

function parseCoordinate(value: unknown, min: number, max: number): number | null {
  const num = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : NaN;
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return num;
}

function parseScale(value: unknown): AqiScaleType {
  return value === 'european_aqi' ? 'european_aqi' : 'us_aqi';
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : 'Unexpected server error';
  if (msg.includes('GEMINI_API_KEY')) {
    return { status: 503, message: msg };
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'Gemini API quota temporarily reached. Please retry shortly or verify billing/quota in Settings > Secrets.',
    };
  }
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message:
        'Gemini API key was rejected. Please verify your GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  return { status: 500, message: msg };
}

// ============================================================================
// Provider Configuration Status (never exposes secret values)
// ============================================================================
app.get('/api/providers/status', (_req: Request, res: Response) => {
  res.json({
    geminiConfigured: Boolean(
      process.env.GEMINI_API_KEY &&
        process.env.GEMINI_API_KEY.trim().length > 0 &&
        process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    ),
    openAqConfigured: openAqAdapter.isConfigured(),
    openMeteoAvailable: true,
  });
});

// ============================================================================
// 1. getAirQuality
// ============================================================================
async function handleGetAirQuality(req: Request, res: Response) {
  const src = req.method === 'GET' ? req.query : req.body;
  const lat = parseCoordinate(src?.lat, -90, 90);
  const lon = parseCoordinate(src?.lon, -180, 180);
  const locationName =
    typeof src?.locationName === 'string' && src.locationName.trim().length > 0
      ? src.locationName.trim().slice(0, 120)
      : 'Selected Location';
  const country =
    typeof src?.country === 'string' ? src.country.trim().slice(0, 80) : undefined;
  const preferredScale = parseScale(src?.preferredScale);
  const preferProvider =
    src?.preferProvider === 'openaq_v3' || src?.preferProvider === 'open_meteo_cams'
      ? src.preferProvider
      : 'auto';

  if (lat === null || lon === null) {
    return res.status(400).json({
      error: 'Valid latitude (-90 to 90) and longitude (-180 to 180) are required.',
    });
  }

  try {
    const data = await resolveAirQuality({
      lat,
      lon,
      locationName,
      country,
      preferredScale,
      preferProvider,
    });
    return res.json(data);
  } catch (err) {
    console.error('getAirQuality error:', err);
    return res.status(502).json({
      error: 'Failed to retrieve live air quality data from environmental providers.',
    });
  }
}

app.get('/api/getAirQuality', rateLimit('air_quality', 60, 60_000), handleGetAirQuality);
app.post('/api/getAirQuality', rateLimit('air_quality', 60, 60_000), handleGetAirQuality);

// ============================================================================
// 2. searchLocations
// ============================================================================
async function handleSearchLocations(req: Request, res: Response) {
  const src = req.method === 'GET' ? req.query : req.body;
  const query = typeof src?.q === 'string' ? src.q.trim() : '';

  if (query.length < 2 || query.length > 100) {
    return res.status(400).json({
      error: 'Search query must be between 2 and 100 characters.',
    });
  }

  try {
    const results = await searchGlobalLocations(query);
    return res.json({ query, results });
  } catch (err) {
    console.error('searchLocations error:', err);
    return res.status(502).json({ error: 'Location search service is temporarily unavailable.' });
  }
}

app.get('/api/searchLocations', rateLimit('search_locations', 60, 60_000), handleSearchLocations);
app.post('/api/searchLocations', rateLimit('search_locations', 60, 60_000), handleSearchLocations);

// ============================================================================
// 3. getHistoricalAirQuality
// ============================================================================
app.post(
  '/api/getHistoricalAirQuality',
  rateLimit('historical_aq', 40, 60_000),
  async (req: Request, res: Response) => {
    const lat = parseCoordinate(req.body?.lat, -90, 90);
    const lon = parseCoordinate(req.body?.lon, -180, 180);
    const days = typeof req.body?.days === 'number' ? req.body.days : 7;

    if (lat === null || lon === null) {
      return res.status(400).json({ error: 'Valid latitude and longitude are required.' });
    }

    try {
      const data = await fetchHistoricalAirQuality({ lat, lon, days });
      return res.json(data);
    } catch (err) {
      console.error('getHistoricalAirQuality error:', err);
      return res.status(502).json({ error: 'Failed to retrieve historical air quality trends.' });
    }
  }
);

// ============================================================================
// 4. generateDailyRoutine
// ============================================================================
app.post(
  '/api/generateDailyRoutine',
  requireAuthBearer,
  rateLimit('ai_routine', 15, 60_000),
  async (req: Request, res: Response) => {
    const { profile, airQuality, workOrStudyHours, householdNeeds, date } = req.body ?? {};
    const dateStr =
      typeof date === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date)
        ? date
        : new Date().toISOString().slice(0, 10);

    try {
      const result = await generateDailyRoutineWithGemini({
        profile: profile ?? {},
        airQuality: airQuality ?? null,
        workOrStudyHours:
          typeof workOrStudyHours === 'string' ? workOrStudyHours.slice(0, 80) : undefined,
        householdNeeds:
          typeof householdNeeds === 'string' ? householdNeeds.slice(0, 240) : undefined,
        date: dateStr,
      });
      return res.json({ date: dateStr, ...result });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      return res.status(status).json({ error: message });
    }
  }
);

// ============================================================================
// 4b. generateOverviewRecommendations (dashboard personalized cards)
// ============================================================================
app.post(
  '/api/generateOverviewRecommendations',
  requireAuthBearer,
  rateLimit('ai_overview', 15, 60_000),
  async (req: Request, res: Response) => {
    const { profile, airQuality } = req.body ?? {};
    try {
      const recommendations = await generateOverviewRecommendationsWithGemini({
        profile: profile ?? {},
        airQuality: airQuality ?? null,
      });
      return res.json({ recommendations });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      return res.status(status).json({ error: message });
    }
  }
);

// ============================================================================
// 5. chatWithAirCare
// ============================================================================
app.post(
  '/api/chatWithAirCare',
  requireAuthBearer,
  rateLimit('ai_chat', 25, 60_000),
  async (req: Request, res: Response) => {
    const { message, history, language, profile, airQuality } = req.body ?? {};

    if (typeof message !== 'string' || message.trim().length < 1 || message.length > 4000) {
      return res.status(400).json({
        error: 'Message must be a non-empty string under 4000 characters.',
      });
    }

    const safeHistory = Array.isArray(history)
      ? history
          .filter(
            (m): m is { role: 'user' | 'assistant'; content: string } =>
              m &&
              (m.role === 'user' || m.role === 'assistant') &&
              typeof m.content === 'string'
          )
          .slice(-12)
      : [];

    try {
      const result = await chatWithAirCareGemini({
        message: message.trim(),
        history: safeHistory,
        language: typeof language === 'string' ? language.slice(0, 32) : 'English',
        profile: profile ?? null,
        airQuality: airQuality ?? null,
      });
      return res.json(result);
    } catch (err) {
      const { status, message: errMsg } = formatGeminiError(err);
      return res.status(status).json({ error: errMsg });
    }
  }
);

// ============================================================================
// 6. generateIndoorRecommendations
// ============================================================================
app.post(
  '/api/generateIndoorRecommendations',
  requireAuthBearer,
  rateLimit('ai_indoor', 15, 60_000),
  async (req: Request, res: Response) => {
    const { profile, airQuality, roomAreaSqm, hasAirPurifier, hasKitchenExhaust, budgetFocus } =
      req.body ?? {};
    const safeArea =
      typeof roomAreaSqm === 'number' && Number.isFinite(roomAreaSqm)
        ? Math.max(5, Math.min(300, roomAreaSqm))
        : 22;

    try {
      const result = await generateIndoorGuideWithGemini({
        profile: profile ?? {},
        airQuality: airQuality ?? null,
        roomAreaSqm: safeArea,
        hasAirPurifier: Boolean(hasAirPurifier),
        hasKitchenExhaust: Boolean(hasKitchenExhaust),
        budgetFocus: Boolean(budgetFocus),
      });
      return res.json(result);
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      return res.status(status).json({ error: message });
    }
  }
);

// ============================================================================
// 7. calculateEnvironmentalImpact
// ============================================================================
app.post(
  '/api/calculateEnvironmentalImpact',
  rateLimit('impact_calc', 60, 60_000),
  (req: Request, res: Response) => {
    const { activityType, quantity, description } = req.body ?? {};
    const validTypes: ActivityType[] = [
      'public_transport',
      'shared_journey',
      'combined_errands',
      'reusable_products',
      'energy_saving',
      'waste_reduction',
    ];

    if (typeof activityType !== 'string' || !validTypes.includes(activityType as ActivityType)) {
      return res.status(400).json({ error: 'Invalid activityType provided.' });
    }

    const numericQty =
      typeof quantity === 'number'
        ? quantity
        : typeof quantity === 'string' && quantity.trim() !== ''
          ? Number(quantity)
          : 0;

    try {
      const result = calculateTransparentImpact({
        activityType: activityType as ActivityType,
        quantity: Number.isFinite(numericQty) ? numericQty : 0,
        description: typeof description === 'string' ? description.slice(0, 300) : undefined,
      });
      return res.json(result);
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to compute environmental impact.',
      });
    }
  }
);

// ============================================================================
// Vite Dev Middleware / Static Production Assets
// ============================================================================
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AirCare AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
