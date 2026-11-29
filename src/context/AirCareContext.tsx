import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut as firebaseSignOut, type User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { classifyAqi } from '../lib/aqiUtils';
import {
  fetchProviderStatus,
  generateOverviewRecommendationsApi,
  getAirQualityApi,
  getHistoricalAirQualityApi,
  type ProviderStatusResponse,
} from '../services/apiClient';
import {
  getUserProfile,
  subscribeToActivities,
  subscribeToImpactRecords,
  subscribeToRoutines,
  subscribeToSavedRecommendations,
  updateUserProfile,
} from '../services/firestoreService';
import type {
  AirQualityResponse,
  AppNotification,
  AqiScaleType,
  DailyRoutineRecord,
  HistoricalAirQualityResponse,
  ImpactRecord,
  NavSection,
  OverviewRecommendationCard,
  SavedRecommendation,
  SustainableActivityRecord,
  ToastMessage,
  UserProfile,
} from '../types/aircare';

interface ActiveLocation {
  name: string;
  country?: string;
  lat: number;
  lon: number;
}

interface AirCareContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  profileLoading: boolean;
  refreshProfile: () => Promise<void>;
  setProfileState: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  signOut: () => Promise<void>;

  activeSection: NavSection;
  setActiveSection: (section: NavSection) => void;

  theme: 'light' | 'dark';
  toggleTheme: () => void;
  setThemeMode: (mode: 'light' | 'dark') => void;

  activeLocation: ActiveLocation | null;
  selectLocation: (loc: ActiveLocation, persistToProfile?: boolean) => Promise<void>;
  preferredScale: AqiScaleType;
  setPreferredScale: (scale: AqiScaleType) => Promise<void>;

  airQuality: AirQualityResponse | null;
  airQualityLoading: boolean;
  airQualityError: string | null;
  refreshAirQuality: (preferProvider?: 'auto' | 'openaq_v3' | 'open_meteo_cams') => Promise<void>;

  historicalAirQuality: HistoricalAirQualityResponse | null;
  historicalLoading: boolean;

  providerStatus: ProviderStatusResponse | null;

  overviewRecommendations: OverviewRecommendationCard[];
  overviewRecsLoading: boolean;
  overviewRecsError: string | null;
  refreshOverviewRecommendations: () => Promise<void>;

  routines: DailyRoutineRecord[];
  activities: SustainableActivityRecord[];
  impactRecords: ImpactRecord[];
  savedRecommendations: SavedRecommendation[];

  notifications: AppNotification[];
  markAllNotificationsRead: () => void;
  markNotificationRead: (id: string) => void;

  toasts: ToastMessage[];
  addToast: (title: string, variant?: ToastMessage['variant'], description?: string) => void;
  dismissToast: (id: string) => void;
}

const AirCareContext = createContext<AirCareContextValue | null>(null);

export function AirCareProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = window.localStorage.getItem('aircare_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // Ignore storage access errors
    }
    return 'light';
  });

  const [activeLocation, setActiveLocation] = useState<ActiveLocation | null>(null);
  const [preferredScale, setPreferredScaleState] = useState<AqiScaleType>('us_aqi');

  const [airQuality, setAirQuality] = useState<AirQualityResponse | null>(null);
  const [airQualityLoading, setAirQualityLoading] = useState(false);
  const [airQualityError, setAirQualityError] = useState<string | null>(null);

  const [historicalAirQuality, setHistoricalAirQuality] =
    useState<HistoricalAirQualityResponse | null>(null);
  const [historicalLoading, setHistoricalLoading] = useState(false);

  const [providerStatus, setProviderStatus] = useState<ProviderStatusResponse | null>(null);

  const [overviewRecommendations, setOverviewRecommendations] = useState<
    OverviewRecommendationCard[]
  >([]);
  const [overviewRecsLoading, setOverviewRecsLoading] = useState(false);
  const [overviewRecsError, setOverviewRecsError] = useState<string | null>(null);

  const [routines, setRoutines] = useState<DailyRoutineRecord[]>([]);
  const [activities, setActivities] = useState<SustainableActivityRecord[]>([]);
  const [impactRecords, setImpactRecords] = useState<ImpactRecord[]>([]);
  const [savedRecommendations, setSavedRecommendations] = useState<SavedRecommendation[]>([]);

  const [readNotificationIds, setReadNotificationIds] = useState<Set<string>>(new Set());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback(
    (title: string, variant: ToastMessage['variant'] = 'info', description?: string) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Sync Tailwind v4 .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('aircare_theme', theme);
    } catch {
      // Ignore
    }
  }, [theme]);

  // Fetch server provider status once on mount
  useEffect(() => {
    fetchProviderStatus()
      .then(setProviderStatus)
      .catch(() => {
        setProviderStatus(null);
      });
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setProfile(null);
        setRoutines([]);
        setActivities([]);
        setImpactRecords([]);
        setSavedRecommendations([]);
        setOverviewRecommendations([]);
        setAuthReady(true);
        return;
      }

      setProfileLoading(true);
      try {
        const fetched = await getUserProfile(firebaseUser.uid);
        setProfile(fetched);
        if (fetched?.preferences?.theme === 'dark' || fetched?.preferences?.theme === 'light') {
          setTheme(fetched.preferences.theme);
        }
        if (fetched?.preferences?.preferredAqiScale) {
          setPreferredScaleState(fetched.preferences.preferredAqiScale);
        }
        if (fetched?.locationCoordinates) {
          setActiveLocation({
            name: fetched.city || 'My Location',
            country: fetched.country || undefined,
            lat: fetched.locationCoordinates.lat,
            lon: fetched.locationCoordinates.lon,
          });
        }
      } catch (err) {
        console.error('Failed to load user profile:', err);
      } finally {
        setProfileLoading(false);
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    setProfileLoading(true);
    try {
      const fetched = await getUserProfile(user.uid);
      setProfile(fetched);
      if (fetched?.locationCoordinates) {
        setActiveLocation({
          name: fetched.city || 'My Location',
          country: fetched.country || undefined,
          lat: fetched.locationCoordinates.lat,
          lon: fetched.locationCoordinates.lon,
        });
      }
    } finally {
      setProfileLoading(false);
    }
  }, [user]);

  // Attach Firestore real-time listeners ONLY when authenticated & profile exists
  useEffect(() => {
    if (!authReady || !user || !profile) return;

    const unsubRoutines = subscribeToRoutines(user.uid, setRoutines);
    const unsubActivities = subscribeToActivities(user.uid, setActivities);
    const unsubImpact = subscribeToImpactRecords(user.uid, setImpactRecords);
    const unsubSaved = subscribeToSavedRecommendations(user.uid, setSavedRecommendations);

    return () => {
      unsubRoutines();
      unsubActivities();
      unsubImpact();
      unsubSaved();
    };
  }, [authReady, user, profile]);

  const loadEnvironmentalData = useCallback(
    async (
      loc: ActiveLocation,
      scale: AqiScaleType,
      preferProvider: 'auto' | 'openaq_v3' | 'open_meteo_cams' = 'auto'
    ) => {
      setAirQualityLoading(true);
      setAirQualityError(null);
      setHistoricalLoading(true);

      try {
        const [aq, hist] = await Promise.all([
          getAirQualityApi({
            lat: loc.lat,
            lon: loc.lon,
            locationName: loc.name,
            country: loc.country,
            preferredScale: scale,
            preferProvider,
          }),
          getHistoricalAirQualityApi({
            lat: loc.lat,
            lon: loc.lon,
            days: 7,
          }),
        ]);
        setAirQuality(aq);
        setHistoricalAirQuality(hist);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to fetch environmental measurements.';
        setAirQualityError(message);
      } finally {
        setAirQualityLoading(false);
        setHistoricalLoading(false);
      }
    },
    []
  );

  // Trigger air quality load whenever activeLocation or preferredScale changes
  useEffect(() => {
    if (!activeLocation) return;
    void loadEnvironmentalData(activeLocation, preferredScale);
  }, [activeLocation, preferredScale, loadEnvironmentalData]);

  const refreshAirQuality = useCallback(
    async (preferProvider: 'auto' | 'openaq_v3' | 'open_meteo_cams' = 'auto') => {
      if (!activeLocation) return;
      await loadEnvironmentalData(activeLocation, preferredScale, preferProvider);
    },
    [activeLocation, preferredScale, loadEnvironmentalData]
  );

  const selectLocation = useCallback(
    async (loc: ActiveLocation, persistToProfile = false) => {
      setActiveLocation(loc);
      if (persistToProfile && user && user.emailVerified && profile) {
        try {
          await updateUserProfile(user.uid, {
            city: loc.name,
            country: loc.country ?? profile.country,
            locationCoordinates: { lat: loc.lat, lon: loc.lon },
          });
          setProfile((prev) =>
            prev
              ? {
                  ...prev,
                  city: loc.name,
                  country: loc.country ?? prev.country,
                  locationCoordinates: { lat: loc.lat, lon: loc.lon },
                }
              : prev
          );
          addToast('Location updated', 'success', `Monitoring ${loc.name}.`);
        } catch {
          addToast('Could not save location to profile', 'error');
        }
      }
    },
    [user, profile, addToast]
  );

  const setPreferredScale = useCallback(
    async (scale: AqiScaleType) => {
      setPreferredScaleState(scale);
      if (user && user.emailVerified && profile) {
        try {
          const nextPrefs = { ...profile.preferences, preferredAqiScale: scale };
          await updateUserProfile(user.uid, { preferences: nextPrefs });
          setProfile((prev) => (prev ? { ...prev, preferences: nextPrefs } : prev));
        } catch {
          // Non-blocking preference save
        }
      }
    },
    [user, profile]
  );

  const setThemeMode = useCallback(
    (mode: 'light' | 'dark') => {
      setTheme(mode);
      if (user && user.emailVerified && profile) {
        const nextPrefs = { ...profile.preferences, theme: mode };
        void updateUserProfile(user.uid, { preferences: nextPrefs }).catch(() => {});
        setProfile((prev) => (prev ? { ...prev, preferences: nextPrefs } : prev));
      }
    },
    [user, profile]
  );

  const toggleTheme = useCallback(() => {
    setThemeMode(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setThemeMode]);

  const refreshOverviewRecommendations = useCallback(async () => {
    if (!user || !profile) return;
    setOverviewRecsLoading(true);
    setOverviewRecsError(null);
    try {
      const cards = await generateOverviewRecommendationsApi({
        profile,
        airQuality,
      });
      setOverviewRecommendations(cards);
    } catch (err) {
      setOverviewRecsError(
        err instanceof Error ? err.message : 'Unable to generate recommendations.'
      );
    } finally {
      setOverviewRecsLoading(false);
    }
  }, [user, profile, airQuality]);

  // Real, data-driven notifications (never fabricated fake alerts)
  const notifications = useMemo<AppNotification[]>(() => {
    const items: AppNotification[] = [];
    const threshold = profile?.preferences?.highAqiAlertThreshold ?? 100;
    const alertsEnabled = profile?.preferences?.notificationsEnabled ?? true;

    if (alertsEnabled && airQuality) {
      if (
        airQuality.aqi.value !== null &&
        airQuality.aqi.scale === 'us_aqi' &&
        airQuality.aqi.value >= threshold
      ) {
        const band = classifyAqi(airQuality.aqi.value, airQuality.aqi.scale);
        items.push({
          id: `aqi_high_${airQuality.location.name}_${airQuality.aqi.value}`,
          title: `Elevated Air Pollution (${band.label})`,
          message: `${airQuality.location.name} is at US AQI ${airQuality.aqi.value} (threshold ${threshold}). Prefer indoor activities and filtered ventilation.`,
          severity: airQuality.aqi.value >= 151 ? 'alert' : 'warning',
          timestamp: airQuality.lastUpdated ?? new Date().toISOString(),
          read: readNotificationIds.has(
            `aqi_high_${airQuality.location.name}_${airQuality.aqi.value}`
          ),
          targetSection: 'air-quality',
        });
      }

      if (airQuality.dataFreshness === 'stale') {
        items.push({
          id: `stale_${airQuality.location.name}`,
          title: 'Monitoring Reading is Stale',
          message: `The latest measurement for ${airQuality.location.name} is older than 6 hours. Check nearby stations or refresh.`,
          severity: 'warning',
          timestamp: airQuality.lastUpdated ?? new Date().toISOString(),
          read: readNotificationIds.has(`stale_${airQuality.location.name}`),
          targetSection: 'air-quality',
        });
      }

      if (!airQuality.openAqStatus.configured) {
        items.push({
          id: 'openaq_setup_info',
          title: 'OpenAQ Ground Stations Optional Setup',
          message:
            'Currently displaying live Copernicus CAMS atmospheric data. Add OPENAQ_API_KEY in server secrets to enable ground-station monitors.',
          severity: 'info',
          timestamp: new Date().toISOString(),
          read: readNotificationIds.has('openaq_setup_info'),
          targetSection: 'air-quality',
        });
      }
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const todayRoutine = routines.find((r) => r.date === todayIso);
    if (profile && !todayRoutine) {
      items.push({
        id: `routine_prompt_${todayIso}`,
        title: 'Plan Today’s Low-Emission Routine',
        message: 'Generate a personalized schedule tailored to today’s local air quality conditions.',
        severity: 'info',
        timestamp: new Date().toISOString(),
        read: readNotificationIds.has(`routine_prompt_${todayIso}`),
        targetSection: 'planner',
      });
    }

    return items;
  }, [airQuality, profile, routines, readNotificationIds]);

  const markNotificationRead = useCallback((id: string) => {
    setReadNotificationIds((prev) => new Set(prev).add(id));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setReadNotificationIds(new Set(notifications.map((n) => n.id)));
  }, [notifications]);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setActiveSection('overview');
    addToast('Signed out', 'info');
  }, [addToast]);

  const value: AirCareContextValue = {
    authReady,
    user,
    profile,
    profileLoading,
    refreshProfile,
    setProfileState: setProfile,
    signOut,
    activeSection,
    setActiveSection,
    theme,
    toggleTheme,
    setThemeMode,
    activeLocation,
    selectLocation,
    preferredScale,
    setPreferredScale,
    airQuality,
    airQualityLoading,
    airQualityError,
    refreshAirQuality,
    historicalAirQuality,
    historicalLoading,
    providerStatus,
    overviewRecommendations,
    overviewRecsLoading,
    overviewRecsError,
    refreshOverviewRecommendations,
    routines,
    activities,
    impactRecords,
    savedRecommendations,
    notifications,
    markAllNotificationsRead,
    markNotificationRead,
    toasts,
    addToast,
    dismissToast,
  };

  return <AirCareContext.Provider value={value}>{children}</AirCareContext.Provider>;
}

export function useAirCare() {
  const ctx = useContext(AirCareContext);
  if (!ctx) throw new Error('useAirCare must be used within AirCareProvider');
  return ctx;
}
