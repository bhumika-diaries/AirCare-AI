import { auth } from '../lib/firebase';
import type {
  ActivityType,
  AirQualityResponse,
  AqiScaleType,
  HistoricalAirQualityResponse,
  ImpactCalculationResult,
  IndoorGuideAIResponse,
  LocationSearchResult,
  OverviewRecommendationCard,
  RoutineActivityItem,
  UserProfile,
} from '../types/aircare';

async function getAuthHeaders(requireAuth = false): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const currentUser = auth.currentUser;
  if (currentUser) {
    const token = await currentUser.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  } else if (requireAuth) {
    throw new Error('Please sign in to access personalized AI features.');
  }
  return headers;
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let parsed: unknown = {};
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(`Unexpected server response (${res.status}).`);
    }
  }
  if (!res.ok) {
    const errMsg =
      typeof parsed === 'object' && parsed !== null && 'error' in parsed
        ? String((parsed as { error?: unknown }).error)
        : `Request failed with status ${res.status}`;
    throw new Error(errMsg);
  }
  return parsed as T;
}

export interface ProviderStatusResponse {
  geminiConfigured: boolean;
  openAqConfigured: boolean;
  openMeteoAvailable: boolean;
}

export async function fetchProviderStatus(): Promise<ProviderStatusResponse> {
  const res = await fetch('/api/providers/status');
  return parseJsonResponse<ProviderStatusResponse>(res);
}

export async function searchLocationsApi(query: string): Promise<LocationSearchResult[]> {
  const url = `/api/searchLocations?q=${encodeURIComponent(query.trim())}`;
  const res = await fetch(url);
  const data = await parseJsonResponse<{ results: LocationSearchResult[] }>(res);
  return data.results ?? [];
}

export async function getAirQualityApi(params: {
  lat: number;
  lon: number;
  locationName: string;
  country?: string;
  preferredScale?: AqiScaleType;
  preferProvider?: 'auto' | 'openaq_v3' | 'open_meteo_cams';
}): Promise<AirQualityResponse> {
  const res = await fetch('/api/getAirQuality', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonResponse<AirQualityResponse>(res);
}

export async function getHistoricalAirQualityApi(params: {
  lat: number;
  lon: number;
  days?: number;
}): Promise<HistoricalAirQualityResponse> {
  const res = await fetch('/api/getHistoricalAirQuality', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonResponse<HistoricalAirQualityResponse>(res);
}

export async function generateDailyRoutineApi(params: {
  profile: Partial<UserProfile>;
  airQuality: AirQualityResponse | null;
  workOrStudyHours?: string;
  householdNeeds?: string;
  date: string;
}): Promise<{ date: string; summary: string; schedule: RoutineActivityItem[] }> {
  const headers = await getAuthHeaders(true);
  const res = await fetch('/api/generateDailyRoutine', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return parseJsonResponse<{ date: string; summary: string; schedule: RoutineActivityItem[] }>(res);
}

export async function generateOverviewRecommendationsApi(params: {
  profile: Partial<UserProfile>;
  airQuality: AirQualityResponse | null;
}): Promise<OverviewRecommendationCard[]> {
  const headers = await getAuthHeaders(true);
  const res = await fetch('/api/generateOverviewRecommendations', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await parseJsonResponse<{ recommendations: OverviewRecommendationCard[] }>(res);
  return data.recommendations ?? [];
}

export async function generateIndoorGuideApi(params: {
  profile: Partial<UserProfile>;
  airQuality: AirQualityResponse | null;
  roomAreaSqm?: number;
  hasAirPurifier?: boolean;
  hasKitchenExhaust?: boolean;
  budgetFocus?: boolean;
}): Promise<IndoorGuideAIResponse> {
  const headers = await getAuthHeaders(true);
  const res = await fetch('/api/generateIndoorRecommendations', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return parseJsonResponse<IndoorGuideAIResponse>(res);
}

export async function chatWithAirCareApi(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  language: string;
  profile: Partial<UserProfile> | null;
  airQuality: AirQualityResponse | null;
}): Promise<{ reply: string; model: string }> {
  const headers = await getAuthHeaders(true);
  const res = await fetch('/api/chatWithAirCare', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return parseJsonResponse<{ reply: string; model: string }>(res);
}

export async function calculateEnvironmentalImpactApi(params: {
  activityType: ActivityType;
  quantity: number;
  description?: string;
}): Promise<ImpactCalculationResult> {
  const res = await fetch('/api/calculateEnvironmentalImpact', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonResponse<ImpactCalculationResult>(res);
}
