export type NavSection =
  | 'overview'
  | 'air-quality'
  | 'planner'
  | 'indoor-guide'
  | 'assistant'
  | 'alternatives'
  | 'impact'
  | 'community'
  | 'settings';

export type LifestyleType =
  | 'student'
  | 'working_professional'
  | 'family'
  | 'senior_citizen'
  | 'other';

export type CommutePreference =
  | 'public_transit'
  | 'walk_cycle'
  | 'carpool'
  | 'private_car'
  | 'ev_hybrid'
  | 'remote'
  | 'mixed';

export type HomeType =
  | 'apartment'
  | 'independent_house'
  | 'shared_housing'
  | 'dormitory'
  | 'other';

export type CookingFuelType =
  | 'electric_induction'
  | 'piped_natural_gas'
  | 'lpg_cylinder'
  | 'biomass_solid'
  | 'other'
  | 'prefer_not_to_say';

export type AqiScaleType = 'us_aqi' | 'european_aqi';

export interface Coordinates {
  lat: number;
  lon: number;
}

export interface UserPreferences {
  language: string;
  theme: 'light' | 'dark' | 'system';
  notificationsEnabled: boolean;
  highAqiAlertThreshold: number;
  shareRegionInCommunity: boolean;
  preferredAqiScale: AqiScaleType;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  country: string;
  city: string;
  locationCoordinates?: Coordinates | null;
  lifestyle: LifestyleType;
  householdSize: number;
  commutePreference: CommutePreference;
  dailyTravelDistanceKm?: number | null;
  homeType: HomeType;
  cookingFuel?: CookingFuelType | null;
  outdoorActivityPreference?: string | null;
  environmentalGoals: string[];
  preferences: UserPreferences;
  onboardingCompleted: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LocationSearchResult {
  id: string;
  name: string;
  admin1?: string;
  country: string;
  countryCode?: string;
  lat: number;
  lon: number;
  source: 'open-meteo-geocoding' | 'openaq-v3';
  stationCount?: number;
}

export interface PollutantMeasurement {
  parameter: 'pm25' | 'pm10' | 'no2' | 'o3' | 'co' | 'so2';
  label: string;
  value: number | null;
  unit: string;
  lastUpdated: string | null;
  status: 'live' | 'stale' | 'unavailable';
  sensorId?: number;
  who24hGuideline?: number;
}

export interface MonitoringStation {
  id: string;
  name: string;
  provider: string;
  locality?: string;
  country?: string;
  distanceKm: number | null;
  coordinates: Coordinates;
  lastUpdated: string | null;
  isStale: boolean;
  parameters: string[];
  latestValues: Record<string, { value: number; unit: string; datetime: string | null }>;
}

export interface WeatherSnapshot {
  available: boolean;
  provider: string | null;
  temperatureC: number | null;
  humidityPercent: number | null;
  windSpeedKmh: number | null;
  lastUpdated: string | null;
}

export interface AirQualityResponse {
  location: {
    name: string;
    country?: string;
    lat: number;
    lon: number;
  };
  providerId: string;
  providerName: string;
  providerAttribution: string;
  stationName: string | null;
  stationDistanceKm: number | null;
  dataFreshness: 'live' | 'recent' | 'stale' | 'unavailable';
  lastUpdated: string | null;
  aqi: {
    value: number | null;
    scale: AqiScaleType | null;
    scaleLabel: string | null;
    category: string;
    source: string | null;
    note: string;
  };
  pollutants: {
    pm25: PollutantMeasurement;
    pm10: PollutantMeasurement;
    no2: PollutantMeasurement;
    o3: PollutantMeasurement;
    co: PollutantMeasurement;
    so2: PollutantMeasurement;
  };
  nearbyStations: MonitoringStation[];
  weather: WeatherSnapshot;
  openAqStatus: {
    configured: boolean;
    stationsFound: number;
    message: string;
  };
  availableProviders: {
    id: string;
    name: string;
    status: 'active' | 'fallback' | 'unconfigured' | 'no_coverage';
    note: string;
  }[];
}

export interface HistoricalDataPoint {
  date: string;
  label: string;
  pm25: number | null;
  pm10: number | null;
  no2: number | null;
  o3: number | null;
  usAqi: number | null;
}

export interface HistoricalAirQualityResponse {
  available: boolean;
  providerName: string;
  unit: string;
  note: string;
  points: HistoricalDataPoint[];
}

export type DayPeriod = 'Morning' | 'Afternoon' | 'Evening' | 'Night';
export type PriorityLevel = 'High' | 'Medium' | 'Low';

export interface RoutineActivityItem {
  id: string;
  period: DayPeriod;
  timeWindow: string;
  activity: string;
  reason: string;
  airPollutionConsideration: string;
  environmentalBenefit: string;
  estimatedImpact: string;
  priority: PriorityLevel;
  indoorAlternative?: string;
}

export interface DailyRoutineRecord {
  id?: string;
  uid: string;
  date: string;
  locationName: string;
  aqiSnapshot: string;
  schedule: RoutineActivityItem[];
  completedActivities: string[];
  summary: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OverviewRecommendationCard {
  id: string;
  title: string;
  category: string;
  rationale: string;
  actionStep: string;
  benefit: string;
  priority: PriorityLevel;
  basis: 'Measured Data' | 'Profile Estimate' | 'General Guidance';
}

export type IndoorCategoryId =
  | 'ventilation'
  | 'dust_management'
  | 'cooking_pollution'
  | 'air_filtration'
  | 'household_habits';

export interface IndoorRecommendationItem {
  id: string;
  category: IndoorCategoryId;
  title: string;
  guidance: string;
  whyItMatters: string;
  budgetTip: string;
  cautionNote?: string;
}

export interface IndoorGuideAIResponse {
  summary: string;
  outdoorContextNote: string;
  cadrGuidance: string;
  recommendations: IndoorRecommendationItem[];
  safetyReminders: string[];
}

export type ActivityType =
  | 'public_transport'
  | 'shared_journey'
  | 'combined_errands'
  | 'reusable_products'
  | 'energy_saving'
  | 'waste_reduction';

export interface SustainableActivityRecord {
  id?: string;
  uid: string;
  activityType: ActivityType;
  description: string;
  date: string;
  quantity: number;
  unit: string;
  impactEstimate: number;
  verified: boolean;
  calculationAssumptions: string;
  sourceReference: string;
  createdAt?: unknown;
}

export interface ImpactRecord {
  id?: string;
  uid: string;
  date: string;
  transportEmissionsEstimate: number;
  energySavingsEstimate: number;
  wasteSavingsEstimate: number;
  totalEstimatedCO2eAvoided: number;
  actionsCount: number;
  updatedAt?: unknown;
}

export interface ImpactCalculationResult {
  activityType: ActivityType;
  quantity: number;
  unit: string;
  estimatedCO2eKg: number;
  verified: boolean;
  verificationNote: string;
  formula: string;
  assumptions: string;
  sourceReference: string;
  categoryGroup: 'transport' | 'energy' | 'waste';
}

export interface ChatThread {
  id: string;
  uid: string;
  title: string;
  language: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  uid: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp?: unknown;
}

export interface SavedRecommendation {
  id: string;
  uid: string;
  title: string;
  description: string;
  category: string;
  createdAt?: unknown;
}

export interface CommunityChallenge {
  id: string;
  title: string;
  description: string;
  category: 'commute' | 'energy' | 'cleanup' | 'awareness' | 'waste';
  regionLabel: string;
  weekLabel: string;
  creatorUid: string;
  creatorDisplayName: string;
  participantCount: number;
  visibility: 'public';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CommunityTip {
  id: string;
  authorUid: string;
  authorDisplayName: string;
  category: 'indoor_air' | 'commute' | 'energy' | 'waste' | 'awareness';
  regionLabel: string;
  title: string;
  body: string;
  visibility: 'public';
  createdAt?: unknown;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'alert';
  timestamp: string;
  read: boolean;
  targetSection?: NavSection;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'error' | 'info';
}
