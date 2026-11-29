import { GoogleGenAI } from '@google/genai';
import * as admin from 'firebase-admin';
import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';

if (!admin.apps.length) {
  admin.initializeApp();
}

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');
const OPENAQ_API_KEY = defineSecret('OPENAQ_API_KEY');
const GEMINI_MODEL = 'gemini-4-hydrogen';

async function verifyBearerToken(authHeader?: string): Promise<string | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const decoded = await admin.auth().verifyIdToken(token);
    return decoded.uid;
  } catch {
    return null;
  }
}

export const getAirQuality = onRequest(
  { secrets: [OPENAQ_API_KEY], maxInstances: 10 },
  async (req, res) => {
    const src = req.method === 'GET' ? req.query : req.body;
    const lat = Number(src?.lat);
    const lon = Number(src?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({ error: 'Valid latitude and longitude are required.' });
      return;
    }

    const openAqKey = OPENAQ_API_KEY.value();
    const aqUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&current=us_aqi,european_aqi,pm2_5,pm10,nitrogen_dioxide,ozone,carbon_monoxide,sulphur_dioxide&timezone=GMT`;
    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&current=temperature_2m,relative_humidity_2m,wind_speed_10m&timezone=GMT`;

    const [aqResp, weatherResp] = await Promise.all([fetch(aqUrl), fetch(weatherUrl)]);
    const aqJson = await aqResp.json();
    const weatherJson = await weatherResp.json();

    res.json({
      providerId: openAqKey ? 'openaq_v3_or_cams' : 'open_meteo_cams',
      openAqConfigured: Boolean(openAqKey),
      airQuality: aqJson,
      weather: weatherJson,
    });
  }
);

export const searchLocations = onRequest({ maxInstances: 10 }, async (req, res) => {
  const src = req.method === 'GET' ? req.query : req.body;
  const q = typeof src?.q === 'string' ? src.q.trim() : '';
  if (q.length < 2 || q.length > 100) {
    res.status(400).json({ error: 'Query must be 2–100 characters.' });
    return;
  }
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=en&format=json`;
  const resp = await fetch(url);
  const data = await resp.json();
  res.json(data);
});

export const getHistoricalAirQuality = onRequest({ maxInstances: 10 }, async (req, res) => {
  const lat = Number(req.body?.lat);
  const lon = Number(req.body?.lon);
  const days = Math.max(1, Math.min(7, Number(req.body?.days) || 7));
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    res.status(400).json({ error: 'Valid coordinates required.' });
    return;
  }
  const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&hourly=pm2_5,pm10,nitrogen_dioxide,ozone,us_aqi&past_days=${days}&forecast_days=1&timezone=GMT`;
  const resp = await fetch(url);
  res.json(await resp.json());
});

export const generateDailyRoutine = onRequest(
  { secrets: [GEMINI_API_KEY], maxInstances: 10 },
  async (req, res) => {
    const uid = await verifyBearerToken(req.headers.authorization);
    if (!uid) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const ai = new GoogleGenAI({
      apiKey: GEMINI_API_KEY.value(),
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `Create a JSON daily low-emission routine for ${JSON.stringify(req.body ?? {})}`,
      config: { responseMimeType: 'application/json' },
    });
    res.json(JSON.parse(response.text ?? '{}'));
  }
);

export const chatWithAirCare = onRequest(
  { secrets: [GEMINI_API_KEY], maxInstances: 10 },
  async (req, res) => {
    const uid = await verifyBearerToken(req.headers.authorization);
    if (!uid) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!message || message.length > 4000) {
      res.status(400).json({ error: 'Valid message required.' });
      return;
    }
    const ai = new GoogleGenAI({
      apiKey: GEMINI_API_KEY.value(),
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: message,
      config: {
        systemInstruction:
          'You are AirCare Assistant. Never fabricate live AQI readings, never give medical diagnoses, never recommend ozone generators, and explain every recommendation clearly.',
      },
    });
    res.json({ reply: response.text ?? '', model: GEMINI_MODEL });
  }
);

export const generateIndoorRecommendations = onRequest(
  { secrets: [GEMINI_API_KEY], maxInstances: 10 },
  async (req, res) => {
    const uid = await verifyBearerToken(req.headers.authorization);
    if (!uid) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const ai = new GoogleGenAI({
      apiKey: GEMINI_API_KEY.value(),
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `Generate structured JSON indoor air recommendations across ventilation, dust_management, cooking_pollution, air_filtration, and household_habits for ${JSON.stringify(req.body ?? {})}. Never recommend ozone generators or claim houseplants replace HEPA filtration.`,
      config: { responseMimeType: 'application/json' },
    });
    res.json(JSON.parse(response.text ?? '{}'));
  }
);

export const calculateEnvironmentalImpact = onRequest({ maxInstances: 10 }, (req, res) => {
  const FACTORS: Record<string, { factor: number; unit: string; min: number; source: string }> = {
    public_transport: { factor: 0.103, unit: 'km', min: 0.5, source: 'UK DESNZ / DEFRA 2024' },
    shared_journey: { factor: 0.085, unit: 'km', min: 0.5, source: 'UK DESNZ / DEFRA 2024' },
    combined_errands: { factor: 0.171, unit: 'km_avoided', min: 0.5, source: 'UK DESNZ / DEFRA 2024' },
    reusable_products: { factor: 0.065, unit: 'items', min: 1, source: 'US EPA WARM v16' },
    energy_saving: { factor: 0.445, unit: 'kwh', min: 0.2, source: 'IEA Emissions Factors 2024' },
    waste_reduction: { factor: 0.58, unit: 'kg', min: 0.2, source: 'US EPA WARM v16' },
  };
  const type = String(req.body?.activityType || '');
  const def = FACTORS[type];
  if (!def) {
    res.status(400).json({ error: 'Invalid activityType.' });
    return;
  }
  const qty = Math.max(0, Number(req.body?.quantity) || 0);
  const verified = qty >= def.min;
  res.json({
    activityType: type,
    quantity: qty,
    unit: def.unit,
    verified,
    estimatedCO2eKg: verified ? Number((qty * def.factor).toFixed(3)) : 0,
    sourceReference: def.source,
  });
});
