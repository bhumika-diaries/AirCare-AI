import type {
  AirQualityResponse,
  AqiScaleType,
  HistoricalAirQualityResponse,
  LocationSearchResult,
  MonitoringStation,
  PollutantMeasurement,
  WeatherSnapshot,
} from '../src/types/aircare.ts';

/**
 * Provider-Adapter Interface so country-specific official government AQI
 * adapters (e.g. US EPA AirNow, India CPCB, EEA Europe) can be registered
 * cleanly alongside OpenAQ v3 and Open-Meteo CAMS.
 */
export interface AirQualityProviderAdapter {
  readonly id: string;
  readonly name: string;
  readonly attribution: string;
  isConfigured(): boolean;
  fetchAirQuality(params: {
    lat: number;
    lon: number;
    locationName: string;
    country?: string;
    preferredScale: AqiScaleType;
  }): Promise<AirQualityResponse | null>;
}

const REQUEST_TIMEOUT_MS = 10000;

async function fetchJsonWithTimeout<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        ...headers,
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      const bodyText = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}: ${bodyText.slice(0, 180)}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Number((2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1));
}

function evaluateFreshness(iso: string | null): 'live' | 'recent' | 'stale' | 'unavailable' {
  if (!iso) return 'unavailable';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 'unavailable';
  const ageHours = (Date.now() - ts) / 3600000;
  if (ageHours <= 2) return 'live';
  if (ageHours <= 6) return 'recent';
  return 'stale';
}

function makeUnavailablePollutant(
  parameter: PollutantMeasurement['parameter'],
  label: string,
  unit: string,
  who24hGuideline?: number
): PollutantMeasurement {
  return {
    parameter,
    label,
    value: null,
    unit,
    lastUpdated: null,
    status: 'unavailable',
    who24hGuideline,
  };
}

function emptyPollutants() {
  return {
    pm25: makeUnavailablePollutant('pm25', 'PM2.5', 'µg/m³', 15),
    pm10: makeUnavailablePollutant('pm10', 'PM10', 'µg/m³', 45),
    no2: makeUnavailablePollutant('no2', 'NO₂', 'µg/m³', 25),
    o3: makeUnavailablePollutant('o3', 'O₃', 'µg/m³', 100),
    co: makeUnavailablePollutant('co', 'CO', 'µg/m³', 4000),
    so2: makeUnavailablePollutant('so2', 'SO₂', 'µg/m³', 40),
  };
}

/**
 * Fetch real meteorological conditions from Open-Meteo Forecast API.
 * Returns available: false if the upstream request fails (never invents readings).
 */
export async function fetchOpenMeteoWeather(lat: number, lon: number): Promise<WeatherSnapshot> {
  try {
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.searchParams.set('latitude', lat.toFixed(4));
    url.searchParams.set('longitude', lon.toFixed(4));
    url.searchParams.set('current', 'temperature_2m,relative_humidity_2m,wind_speed_10m');
    url.searchParams.set('timezone', 'GMT');

    interface WeatherApiResp {
      current?: {
        time?: string;
        temperature_2m?: number;
        relative_humidity_2m?: number;
        wind_speed_10m?: number;
      };
    }

    const data = await fetchJsonWithTimeout<WeatherApiResp>(url.toString());
    if (!data.current) {
      return {
        available: false,
        provider: null,
        temperatureC: null,
        humidityPercent: null,
        windSpeedKmh: null,
        lastUpdated: null,
      };
    }

    return {
      available: true,
      provider: 'Open-Meteo Weather',
      temperatureC:
        typeof data.current.temperature_2m === 'number' ? data.current.temperature_2m : null,
      humidityPercent:
        typeof data.current.relative_humidity_2m === 'number'
          ? data.current.relative_humidity_2m
          : null,
      windSpeedKmh:
        typeof data.current.wind_speed_10m === 'number' ? data.current.wind_speed_10m : null,
      lastUpdated: data.current.time ? `${data.current.time}Z` : new Date().toISOString(),
    };
  } catch {
    return {
      available: false,
      provider: null,
      temperatureC: null,
      humidityPercent: null,
      windSpeedKmh: null,
      lastUpdated: null,
    };
  }
}

interface OpenAQLocationRaw {
  id: number;
  name?: string;
  locality?: string;
  country?: { code?: string; name?: string };
  provider?: { name?: string };
  coordinates?: { latitude: number; longitude: number };
  datetimeLast?: { utc?: string };
  sensors?: Array<{
    id: number;
    parameter?: { name?: string; units?: string; displayName?: string };
  }>;
}

interface OpenAQLatestRaw {
  datetime?: { utc?: string };
  value?: number;
  sensorsId?: number;
}

/**
 * Primary Ground-Station Provider: OpenAQ API v3
 * Requires server-side OPENAQ_API_KEY secret.
 * Never fabricates an AQI number if only pollutant concentrations are reported.
 */
export class OpenAQv3Adapter implements AirQualityProviderAdapter {
  readonly id = 'openaq_v3';
  readonly name = 'OpenAQ API v3 (Ground Monitoring Stations)';
  readonly attribution = 'OpenAQ API v3 — Government & Reference Air Quality Monitors';

  isConfigured(): boolean {
    return Boolean(process.env.OPENAQ_API_KEY && process.env.OPENAQ_API_KEY.trim().length > 0);
  }

  async fetchAirQuality(params: {
    lat: number;
    lon: number;
    locationName: string;
    country?: string;
    preferredScale: AqiScaleType;
  }): Promise<AirQualityResponse | null> {
    if (!this.isConfigured()) {
      return null;
    }

    const apiKey = process.env.OPENAQ_API_KEY!.trim();
    const locUrl = new URL('https://api.openaq.org/v3/locations');
    locUrl.searchParams.set('coordinates', `${params.lat.toFixed(4)},${params.lon.toFixed(4)}`);
    locUrl.searchParams.set('radius', '25000');
    locUrl.searchParams.set('limit', '8');

    const [locResponse, weather] = await Promise.all([
      fetchJsonWithTimeout<{ results?: OpenAQLocationRaw[] }>(locUrl.toString(), {
        'X-API-Key': apiKey,
      }),
      fetchOpenMeteoWeather(params.lat, params.lon),
    ]);

    const rawStations = locResponse.results ?? [];
    if (rawStations.length === 0) {
      return null;
    }

    const mappedStations: MonitoringStation[] = rawStations
      .filter((s) => s.coordinates && typeof s.coordinates.latitude === 'number')
      .map((s) => {
        const dist = haversineKm(
          params.lat,
          params.lon,
          s.coordinates!.latitude,
          s.coordinates!.longitude
        );
        const lastUtc = s.datetimeLast?.utc ?? null;
        return {
          id: String(s.id),
          name: s.name || `Station #${s.id}`,
          provider: s.provider?.name || 'OpenAQ Network',
          locality: s.locality || undefined,
          country: s.country?.name || undefined,
          distanceKm: dist,
          coordinates: {
            lat: s.coordinates!.latitude,
            lon: s.coordinates!.longitude,
          },
          lastUpdated: lastUtc,
          isStale: evaluateFreshness(lastUtc) === 'stale',
          parameters: (s.sensors ?? [])
            .map((sen) => sen.parameter?.name)
            .filter((p): p is string => Boolean(p)),
          latestValues: {},
        };
      })
      .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));

    const primaryRaw =
      rawStations.find((s) => String(s.id) === mappedStations[0]?.id) ?? rawStations[0];
    const primaryStation = mappedStations[0];

    const latestUrl = `https://api.openaq.org/v3/locations/${primaryRaw.id}/latest`;
    const latestResp = await fetchJsonWithTimeout<{ results?: OpenAQLatestRaw[] }>(latestUrl, {
      'X-API-Key': apiKey,
    });

    const sensorMap = new Map<number, { name: string; unit: string }>();
    for (const sen of primaryRaw.sensors ?? []) {
      if (sen.parameter?.name) {
        sensorMap.set(sen.id, {
          name: sen.parameter.name.toLowerCase(),
          unit: sen.parameter.units || 'µg/m³',
        });
      }
    }

    const pollutants = emptyPollutants();
    let newestIso: string | null = primaryStation.lastUpdated;

    for (const reading of latestResp.results ?? []) {
      if (typeof reading.sensorsId !== 'number' || typeof reading.value !== 'number') continue;
      const meta = sensorMap.get(reading.sensorsId);
      if (!meta) continue;
      const readingIso = reading.datetime?.utc ?? null;
      if (readingIso && (!newestIso || new Date(readingIso) > new Date(newestIso))) {
        newestIso = readingIso;
      }

      const key = meta.name as keyof typeof pollutants;
      if (key in pollutants) {
        const freshness = evaluateFreshness(readingIso);
        pollutants[key] = {
          ...pollutants[key],
          value: Number(reading.value.toFixed(2)),
          unit: meta.unit,
          lastUpdated: readingIso,
          status: freshness === 'stale' ? 'stale' : 'live',
          sensorId: reading.sensorsId,
        };
        primaryStation.latestValues[key] = {
          value: Number(reading.value.toFixed(2)),
          unit: meta.unit,
          datetime: readingIso,
        };
      }
    }

    const overallFreshness = evaluateFreshness(newestIso);

    // OpenAQ v3 provides raw ground-sensor pollutant concentrations rather than an official AQI score.
    // Per AirCare specification: do NOT invent an AQI from partial raw sensor readings.
    return {
      location: {
        name: params.locationName,
        country: params.country || primaryStation.country,
        lat: params.lat,
        lon: params.lon,
      },
      providerId: this.id,
      providerName: this.name,
      providerAttribution: `${this.attribution} (${primaryStation.provider})`,
      stationName: primaryStation.name,
      stationDistanceKm: primaryStation.distanceKm,
      dataFreshness: overallFreshness,
      lastUpdated: newestIso,
      aqi: {
        value: null,
        scale: null,
        scaleLabel: null,
        category: 'Concentrations Only',
        source: null,
        note: 'OpenAQ v3 reports direct ground-station pollutant concentrations without an official AQI index. Individual measured concentrations are shown below.',
      },
      pollutants,
      nearbyStations: mappedStations,
      weather,
      openAqStatus: {
        configured: true,
        stationsFound: mappedStations.length,
        message: `Connected to OpenAQ API v3 (${mappedStations.length} station${mappedStations.length === 1 ? '' : 's'} within 25 km).`,
      },
      availableProviders: [
        {
          id: 'openaq_v3',
          name: 'OpenAQ API v3',
          status: 'active',
          note: `${mappedStations.length} nearby ground station(s) found.`,
        },
        {
          id: 'open_meteo_cams',
          name: 'Open-Meteo CAMS Atmospheric Model',
          status: 'fallback',
          note: 'Available for regional AQI & weather context.',
        },
      ],
    };
  }
}

/**
 * Real Global Atmospheric Fallback Provider: Open-Meteo Air Quality (Copernicus CAMS)
 * Supplies real live PM2.5, PM10, NO2, O3, CO, SO2, US EPA AQI & European AQI (kept strictly separate).
 */
export class OpenMeteoAtmosphericAdapter implements AirQualityProviderAdapter {
  readonly id = 'open_meteo_cams';
  readonly name = 'Open-Meteo Air Quality (Copernicus CAMS)';
  readonly attribution = 'Open-Meteo Air Quality API powered by Copernicus Atmosphere Monitoring Service (CAMS)';

  isConfigured(): boolean {
    return true;
  }

  async fetchAirQuality(params: {
    lat: number;
    lon: number;
    locationName: string;
    country?: string;
    preferredScale: AqiScaleType;
  }): Promise<AirQualityResponse | null> {
    const url = new URL('https://air-quality-api.open-meteo.com/v1/air-quality');
    url.searchParams.set('latitude', params.lat.toFixed(4));
    url.searchParams.set('longitude', params.lon.toFixed(4));
    url.searchParams.set(
      'current',
      'us_aqi,european_aqi,pm2_5,pm10,nitrogen_dioxide,ozone,carbon_monoxide,sulphur_dioxide'
    );
    url.searchParams.set('timezone', 'GMT');

    interface OpenMeteoAQResp {
      current?: {
        time?: string;
        us_aqi?: number;
        european_aqi?: number;
        pm2_5?: number;
        pm10?: number;
        nitrogen_dioxide?: number;
        ozone?: number;
        carbon_monoxide?: number;
        sulphur_dioxide?: number;
      };
    }

    const [aqData, weather] = await Promise.all([
      fetchJsonWithTimeout<OpenMeteoAQResp>(url.toString()),
      fetchOpenMeteoWeather(params.lat, params.lon),
    ]);

    const c = aqData.current;
    if (!c) return null;

    const timestampIso = c.time ? `${c.time}Z` : new Date().toISOString();
    const freshness = evaluateFreshness(timestampIso);
    const statusVal = freshness === 'stale' ? 'stale' : 'live';

    const pollutants = emptyPollutants();
    const setReading = (
      key: keyof typeof pollutants,
      val: number | undefined,
      unit = 'µg/m³'
    ) => {
      if (typeof val === 'number' && Number.isFinite(val)) {
        pollutants[key] = {
          ...pollutants[key],
          value: Number(val.toFixed(1)),
          unit,
          lastUpdated: timestampIso,
          status: statusVal,
        };
      }
    };

    setReading('pm25', c.pm2_5, 'µg/m³');
    setReading('pm10', c.pm10, 'µg/m³');
    setReading('no2', c.nitrogen_dioxide, 'µg/m³');
    setReading('o3', c.ozone, 'µg/m³');
    setReading('co', c.carbon_monoxide, 'µg/m³');
    setReading('so2', c.sulphur_dioxide, 'µg/m³');

    const useEu = params.preferredScale === 'european_aqi';
    const selectedAqi = useEu
      ? typeof c.european_aqi === 'number'
        ? Math.round(c.european_aqi)
        : null
      : typeof c.us_aqi === 'number'
        ? Math.round(c.us_aqi)
        : null;

    const openAqConfigured = Boolean(process.env.OPENAQ_API_KEY?.trim());

    return {
      location: {
        name: params.locationName,
        country: params.country,
        lat: params.lat,
        lon: params.lon,
      },
      providerId: this.id,
      providerName: this.name,
      providerAttribution: this.attribution,
      stationName: `CAMS Grid Cell (${params.lat.toFixed(2)}, ${params.lon.toFixed(2)})`,
      stationDistanceKm: 0,
      dataFreshness: freshness,
      lastUpdated: timestampIso,
      aqi: {
        value: selectedAqi,
        scale: selectedAqi !== null ? (useEu ? 'european_aqi' : 'us_aqi') : null,
        scaleLabel:
          selectedAqi !== null
            ? useEu
              ? 'European AQI (EEA Scale)'
              : 'US EPA AQI (0–500 Scale)'
            : null,
        category: selectedAqi !== null ? 'Calculated by Provider' : 'Unavailable',
        source: selectedAqi !== null ? 'Open-Meteo CAMS' : null,
        note: useEu
          ? 'Reported on the European Air Quality Index (EEA) scale. Do not directly compare numeric values with US EPA AQI.'
          : 'Reported on the US EPA AQI (0–500) scale from Copernicus CAMS atmospheric modeling.',
      },
      pollutants,
      nearbyStations: [],
      weather,
      openAqStatus: {
        configured: openAqConfigured,
        stationsFound: 0,
        message: openAqConfigured
          ? 'No active OpenAQ v3 ground monitoring stations were found within 25 km. Displaying real regional atmospheric data from Open-Meteo CAMS.'
          : 'OPENAQ_API_KEY is not configured in server secrets. Displaying real live atmospheric data from Open-Meteo CAMS; add OPENAQ_API_KEY for ground-station sensor monitoring.',
      },
      availableProviders: [
        {
          id: 'openaq_v3',
          name: 'OpenAQ API v3',
          status: openAqConfigured ? 'no_coverage' : 'unconfigured',
          note: openAqConfigured
            ? 'No ground stations within 25 km radius.'
            : 'Requires OPENAQ_API_KEY server secret.',
        },
        {
          id: 'open_meteo_cams',
          name: 'Open-Meteo CAMS Atmospheric Model',
          status: 'active',
          note: 'Active global atmospheric and weather provider.',
        },
      ],
    };
  }
}

export const openAqAdapter = new OpenAQv3Adapter();
export const openMeteoAdapter = new OpenMeteoAtmosphericAdapter();

/**
 * Orchestrates provider resolution cleanly:
 * 1. Try OpenAQ v3 if configured (and optionally enrich AQI context from CAMS ONLY if clearly attributed,
 *    never mixing scales or hiding raw station readings).
 * 2. Fall back to Open-Meteo CAMS real atmospheric data if OpenAQ is unconfigured or has no station coverage.
 */
export async function resolveAirQuality(params: {
  lat: number;
  lon: number;
  locationName: string;
  country?: string;
  preferredScale: AqiScaleType;
  preferProvider?: 'auto' | 'openaq_v3' | 'open_meteo_cams';
}): Promise<AirQualityResponse> {
  const mode = params.preferProvider ?? 'auto';

  if (mode !== 'open_meteo_cams' && openAqAdapter.isConfigured()) {
    try {
      const stationData = await openAqAdapter.fetchAirQuality(params);
      if (stationData) {
        return stationData;
      }
    } catch (err) {
      console.error('OpenAQ v3 lookup failed, falling back to Open-Meteo CAMS:', err);
    }
  }

  const camsData = await openMeteoAdapter.fetchAirQuality(params);
  if (camsData) {
    return camsData;
  }

  // Honest unavailable state — never fabricate readings
  return {
    location: {
      name: params.locationName,
      country: params.country,
      lat: params.lat,
      lon: params.lon,
    },
    providerId: 'unavailable',
    providerName: 'Environmental Data Unavailable',
    providerAttribution: 'Upstream environmental providers could not be reached.',
    stationName: null,
    stationDistanceKm: null,
    dataFreshness: 'unavailable',
    lastUpdated: null,
    aqi: {
      value: null,
      scale: null,
      scaleLabel: null,
      category: 'Unavailable',
      source: null,
      note: 'Live air quality readings are currently unavailable. Please retry shortly or verify provider connectivity.',
    },
    pollutants: emptyPollutants(),
    nearbyStations: [],
    weather: {
      available: false,
      provider: null,
      temperatureC: null,
      humidityPercent: null,
      windSpeedKmh: null,
      lastUpdated: null,
    },
    openAqStatus: {
      configured: openAqAdapter.isConfigured(),
      stationsFound: 0,
      message: 'Could not retrieve live data from OpenAQ or Open-Meteo.',
    },
    availableProviders: [
      {
        id: 'openaq_v3',
        name: 'OpenAQ API v3',
        status: openAqAdapter.isConfigured() ? 'no_coverage' : 'unconfigured',
        note: openAqAdapter.isConfigured() ? 'Temporarily unreachable.' : 'OPENAQ_API_KEY not configured.',
      },
      {
        id: 'open_meteo_cams',
        name: 'Open-Meteo CAMS',
        status: 'no_coverage',
        note: 'Temporarily unreachable.',
      },
    ],
  };
}

export async function searchGlobalLocations(query: string): Promise<LocationSearchResult[]> {
  const cleaned = query.trim();
  if (cleaned.length < 2) return [];

  const results: LocationSearchResult[] = [];

  try {
    const geoUrl = new URL('https://geocoding-api.open-meteo.com/v1/search');
    geoUrl.searchParams.set('name', cleaned);
    geoUrl.searchParams.set('count', '8');
    geoUrl.searchParams.set('language', 'en');
    geoUrl.searchParams.set('format', 'json');

    interface GeoResp {
      results?: Array<{
        id: number;
        name: string;
        admin1?: string;
        country?: string;
        country_code?: string;
        latitude: number;
        longitude: number;
      }>;
    }

    const geoData = await fetchJsonWithTimeout<GeoResp>(geoUrl.toString());
    for (const item of geoData.results ?? []) {
      results.push({
        id: `geo_${item.id}`,
        name: item.name,
        admin1: item.admin1,
        country: item.country || 'Unknown',
        countryCode: item.country_code,
        lat: item.latitude,
        lon: item.longitude,
        source: 'open-meteo-geocoding',
      });
    }
  } catch (err) {
    console.error('Geocoding search error:', err);
  }

  return results;
}

export async function fetchHistoricalAirQuality(params: {
  lat: number;
  lon: number;
  days?: number;
}): Promise<HistoricalAirQualityResponse> {
  const pastDays = Math.max(1, Math.min(7, params.days ?? 7));

  try {
    const url = new URL('https://air-quality-api.open-meteo.com/v1/air-quality');
    url.searchParams.set('latitude', params.lat.toFixed(4));
    url.searchParams.set('longitude', params.lon.toFixed(4));
    url.searchParams.set('hourly', 'pm2_5,pm10,nitrogen_dioxide,ozone,us_aqi');
    url.searchParams.set('past_days', String(pastDays));
    url.searchParams.set('forecast_days', '1');
    url.searchParams.set('timezone', 'GMT');

    interface HourlyResp {
      hourly?: {
        time?: string[];
        pm2_5?: Array<number | null>;
        pm10?: Array<number | null>;
        nitrogen_dioxide?: Array<number | null>;
        ozone?: Array<number | null>;
        us_aqi?: Array<number | null>;
      };
    }

    const data = await fetchJsonWithTimeout<HourlyResp>(url.toString());
    const times = data.hourly?.time ?? [];
    if (times.length === 0) {
      return {
        available: false,
        providerName: 'Open-Meteo CAMS Archive',
        unit: 'µg/m³',
        note: 'Historical air quality trend data is unavailable for these coordinates.',
        points: [],
      };
    }

    // Aggregate hourly observations into clean daily averages for readable 7-day trend charts
    const buckets = new Map<
      string,
      { pm25: number[]; pm10: number[]; no2: number[]; o3: number[]; usAqi: number[] }
    >();

    for (let i = 0; i < times.length; i++) {
      const dayKey = times[i].slice(0, 10);
      if (!buckets.has(dayKey)) {
        buckets.set(dayKey, { pm25: [], pm10: [], no2: [], o3: [], usAqi: [] });
      }
      const b = buckets.get(dayKey)!;
      const pushIfNum = (arr: number[], val: number | null | undefined) => {
        if (typeof val === 'number' && Number.isFinite(val)) arr.push(val);
      };
      pushIfNum(b.pm25, data.hourly?.pm2_5?.[i]);
      pushIfNum(b.pm10, data.hourly?.pm10?.[i]);
      pushIfNum(b.no2, data.hourly?.nitrogen_dioxide?.[i]);
      pushIfNum(b.o3, data.hourly?.ozone?.[i]);
      pushIfNum(b.usAqi, data.hourly?.us_aqi?.[i]);
    }

    const avg = (arr: number[]) =>
      arr.length > 0 ? Number((arr.reduce((s, n) => s + n, 0) / arr.length).toFixed(1)) : null;

    const points = Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-pastDays)
      .map(([date, b]) => {
        const dt = new Date(`${date}T00:00:00Z`);
        const label = dt.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          timeZone: 'UTC',
        });
        return {
          date,
          label,
          pm25: avg(b.pm25),
          pm10: avg(b.pm10),
          no2: avg(b.no2),
          o3: avg(b.o3),
          usAqi: b.usAqi.length > 0 ? Math.round(avg(b.usAqi)!) : null,
        };
      });

    return {
      available: points.length > 0,
      providerName: 'Open-Meteo Air Quality (Copernicus CAMS Daily Mean)',
      unit: 'µg/m³',
      note: 'Daily arithmetic mean of hourly atmospheric concentrations over the past 7 days.',
      points,
    };
  } catch (err) {
    console.error('Historical air quality fetch failed:', err);
    return {
      available: false,
      providerName: 'Open-Meteo CAMS Archive',
      unit: 'µg/m³',
      note: 'Could not retrieve historical trend data at this time.',
      points: [],
    };
  }
}
