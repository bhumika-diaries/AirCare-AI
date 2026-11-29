import React, { useEffect, useState } from 'react';
import { deleteUser } from 'firebase/auth';
import {
  MapPin,
  Save,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useAirCare } from '../../context/AirCareContext';
import { searchLocationsApi } from '../../services/apiClient';
import { deleteAllUserData, updateUserProfile } from '../../services/firestoreService';
import type {
  AqiScaleType,
  CommutePreference,
  CookingFuelType,
  Coordinates,
  HomeType,
  LifestyleType,
  LocationSearchResult,
} from '../../types/aircare';
import { ConfirmDialog } from '../ui/ConfirmDialog';

const LANGUAGES = [
  'English',
  'Hindi',
  'Spanish',
  'French',
  'Arabic',
  'Mandarin',
  'Japanese',
  'German',
  'Portuguese',
];

export function SettingsView() {
  const {
    user,
    profile,
    refreshProfile,
    selectLocation,
    theme,
    setThemeMode,
    preferredScale,
    setPreferredScale,
    addToast,
  } = useAirCare();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [city, setCity] = useState(profile?.city || '');
  const [country, setCountry] = useState(profile?.country || '');
  const [coords, setCoords] = useState<Coordinates | null>(profile?.locationCoordinates ?? null);
  const [lifestyle, setLifestyle] = useState<LifestyleType>(
    profile?.lifestyle || 'working_professional'
  );
  const [householdSize, setHouseholdSize] = useState<number>(profile?.householdSize || 1);
  const [commutePreference, setCommutePreference] = useState<CommutePreference>(
    profile?.commutePreference || 'public_transit'
  );
  const [dailyTravelDistanceKm, setDailyTravelDistanceKm] = useState<string>(
    profile?.dailyTravelDistanceKm != null ? String(profile.dailyTravelDistanceKm) : ''
  );
  const [homeType, setHomeType] = useState<HomeType>(profile?.homeType || 'apartment');
  const [cookingFuel, setCookingFuel] = useState<CookingFuelType>(
    profile?.cookingFuel || 'piped_natural_gas'
  );
  const [outdoorActivityPreference, setOutdoorActivityPreference] = useState(
    profile?.outdoorActivityPreference || ''
  );

  // Preferences
  const [language, setLanguage] = useState(profile?.preferences?.language || 'English');
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    profile?.preferences?.notificationsEnabled ?? true
  );
  const [highAqiAlertThreshold, setHighAqiAlertThreshold] = useState(
    profile?.preferences?.highAqiAlertThreshold ?? 100
  );
  const [shareRegionInCommunity, setShareRegionInCommunity] = useState(
    profile?.preferences?.shareRegionInCommunity ?? true
  );

  // Location lookup helper
  const [locSearch, setLocSearch] = useState('');
  const [locResults, setLocResults] = useState<LocationSearchResult[]>([]);
  const [searchingLoc, setSearchingLoc] = useState(false);

  const [saving, setSaving] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setCity(profile.city);
    setCountry(profile.country);
    setCoords(profile.locationCoordinates ?? null);
    setLifestyle(profile.lifestyle);
    setHouseholdSize(profile.householdSize);
    setCommutePreference(profile.commutePreference);
    setDailyTravelDistanceKm(
      profile.dailyTravelDistanceKm != null ? String(profile.dailyTravelDistanceKm) : ''
    );
    setHomeType(profile.homeType);
    setCookingFuel(profile.cookingFuel || 'piped_natural_gas');
    setOutdoorActivityPreference(profile.outdoorActivityPreference || '');
    setLanguage(profile.preferences?.language || 'English');
    setNotificationsEnabled(profile.preferences?.notificationsEnabled ?? true);
    setHighAqiAlertThreshold(profile.preferences?.highAqiAlertThreshold ?? 100);
    setShareRegionInCommunity(profile.preferences?.shareRegionInCommunity ?? true);
  }, [profile]);

  const handleCitySearch = async () => {
    if (locSearch.trim().length < 2) return;
    setSearchingLoc(true);
    try {
      const results = await searchLocationsApi(locSearch.trim());
      setLocResults(results);
    } catch {
      addToast('Location search failed', 'error');
    } finally {
      setSearchingLoc(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (displayName.trim().length < 1 || city.trim().length < 1 || country.trim().length < 1) {
      addToast('Name, city, and country are required.', 'error');
      return;
    }

    setSaving(true);
    try {
      const parsedDist =
        dailyTravelDistanceKm.trim() === '' ? null : Number(dailyTravelDistanceKm);

      await updateUserProfile(user.uid, {
        displayName: displayName.trim(),
        city: city.trim(),
        country: country.trim(),
        locationCoordinates: coords,
        lifestyle,
        householdSize,
        commutePreference,
        dailyTravelDistanceKm:
          parsedDist !== null && Number.isFinite(parsedDist) ? parsedDist : null,
        homeType,
        cookingFuel,
        outdoorActivityPreference: outdoorActivityPreference.trim() || null,
        preferences: {
          language,
          theme,
          notificationsEnabled,
          highAqiAlertThreshold,
          shareRegionInCommunity,
          preferredAqiScale: preferredScale,
        },
      });

      if (coords) {
        await selectLocation(
          { name: city.trim(), country: country.trim(), lat: coords.lat, lon: coords.lon },
          false
        );
      }
      await refreshProfile();
      addToast('Settings saved', 'success');
    } catch (err) {
      addToast(
        'Could not save settings',
        'error',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!user) return;
    setDeletingAccount(true);
    try {
      await deleteAllUserData(user.uid);
      await deleteUser(user);
      addToast('Account and personal data deleted', 'info');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('requires-recent-login')) {
        addToast(
          'Re-authentication required',
          'error',
          'For security, please sign out, sign back in, and retry deleting your account.'
        );
      } else {
        addToast('Failed to delete account', 'error', msg);
      }
    } finally {
      setDeletingAccount(false);
      setDeleteConfirmOpen(false);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <section className="pb-6 border-b border-[#E1E7E0] dark:border-[#20312A]">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-[#5A6B63] dark:text-[#96ABA0] mt-1">
          Manage your profile, monitored location, lifestyle preferences, language, theme, and
          privacy controls.
        </p>
      </section>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Profile & Location */}
        <section className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-6 space-y-5">
          <h2 className="text-base font-semibold">Profile &amp; Location</h2>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="set-name"
                className="block text-xs font-medium text-[#46574F] dark:text-[#A9BCB2] mb-1.5"
              >
                Display Name
              </label>
              <input
                id="set-name"
                type="text"
                required
                maxLength={100}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="set-email"
                className="block text-xs font-medium text-[#46574F] dark:text-[#A9BCB2] mb-1.5"
              >
                Account Email (Private)
              </label>
              <input
                id="set-email"
                type="email"
                disabled
                value={user?.email || ''}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#EEF1EC] dark:bg-[#121C18] border border-[#D4DDD4] dark:border-[#24362E] text-sm text-[#64756D]"
              />
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <label className="block text-xs font-medium text-[#46574F] dark:text-[#A9BCB2]">
              Update Monitored City
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#6F8078] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={locSearch}
                  onChange={(e) => setLocSearch(e.target.value)}
                  placeholder="Search a new city to update coordinates..."
                  className="w-full pl-9 pr-4 py-2 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-xs"
                />
              </div>
              <button
                type="button"
                disabled={searchingLoc}
                onClick={handleCitySearch}
                className="px-3.5 py-2 rounded-xl border border-[#D4DDD4] dark:border-[#283B33] text-xs font-medium hover:bg-[#F2F5F0] dark:hover:bg-[#1C2C26]"
              >
                {searchingLoc ? 'Finding...' : 'Lookup'}
              </button>
            </div>

            {locResults.length > 0 && (
              <div className="border border-[#DCE3DB] dark:border-[#263931] rounded-xl divide-y divide-[#EAEFEA] dark:divide-[#20312A] overflow-hidden">
                {locResults.map((loc) => (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => {
                      setCity(loc.name);
                      setCountry(loc.country);
                      setCoords({ lat: loc.lat, lon: loc.lon });
                      setLocResults([]);
                      setLocSearch('');
                    }}
                    className="w-full px-4 py-2.5 text-left text-xs hover:bg-[#F4F7F2] dark:hover:bg-[#1B2B25] flex justify-between"
                  >
                    <span>
                      {loc.name}
                      {loc.admin1 ? `, ${loc.admin1}` : ''}, {loc.country}
                    </span>
                    <span className="font-mono text-[#64756D]">
                      {loc.lat.toFixed(2)}, {loc.lon.toFixed(2)}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
                className="px-3.5 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
              />
              <input
                type="text"
                required
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="Country"
                className="px-3.5 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
              />
            </div>

            {coords && (
              <div className="flex items-center justify-between text-xs text-[#607169] dark:text-[#91A69B]">
                <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                  <MapPin className="w-3.5 h-3.5" />
                  Saved private coordinates: {coords.lat.toFixed(4)}, {coords.lon.toFixed(4)}
                </span>
                <button
                  type="button"
                  onClick={() => setCoords(null)}
                  className="text-xs text-[#991B1B] dark:text-[#FCA5A5] hover:underline"
                >
                  Clear coordinates
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Lifestyle & Home */}
        <section className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-semibold">Lifestyle &amp; Household Context</h2>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#46574F] dark:text-[#A9BCB2] mb-1.5">
                Lifestyle
              </label>
              <select
                value={lifestyle}
                onChange={(e) => setLifestyle(e.target.value as LifestyleType)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
              >
                <option value="student">Student</option>
                <option value="working_professional">Working Professional</option>
                <option value="family">Family</option>
                <option value="senior_citizen">Senior Citizen</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#46574F] dark:text-[#A9BCB2] mb-1.5">
                Household Size
              </label>
              <input
                type="number"
                min={1}
                max={25}
                value={householdSize}
                onChange={(e) =>
                  setHouseholdSize(Math.max(1, Math.min(25, Number(e.target.value) || 1)))
                }
                className="w-full px-3 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#46574F] dark:text-[#A9BCB2] mb-1.5">
                Daily Travel (km)
              </label>
              <input
                type="number"
                min={0}
                max={1000}
                step="0.5"
                value={dailyTravelDistanceKm}
                onChange={(e) => setDailyTravelDistanceKm(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#46574F] dark:text-[#A9BCB2] mb-1.5">
                Commute Method
              </label>
              <select
                value={commutePreference}
                onChange={(e) => setCommutePreference(e.target.value as CommutePreference)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
              >
                <option value="public_transit">Public Transit</option>
                <option value="walk_cycle">Walk / Cycle</option>
                <option value="carpool">Carpool / Shared</option>
                <option value="private_car">Private Vehicle</option>
                <option value="ev_hybrid">EV / Hybrid</option>
                <option value="remote">Remote</option>
                <option value="mixed">Mixed</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#46574F] dark:text-[#A9BCB2] mb-1.5">
                Home Type
              </label>
              <select
                value={homeType}
                onChange={(e) => setHomeType(e.target.value as HomeType)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
              >
                <option value="apartment">Apartment</option>
                <option value="independent_house">Independent House</option>
                <option value="shared_housing">Shared Housing</option>
                <option value="dormitory">Dormitory</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#46574F] dark:text-[#A9BCB2] mb-1.5">
                Cooking Fuel
              </label>
              <select
                value={cookingFuel}
                onChange={(e) => setCookingFuel(e.target.value as CookingFuelType)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
              >
                <option value="electric_induction">Electric / Induction</option>
                <option value="piped_natural_gas">Piped Natural Gas</option>
                <option value="lpg_cylinder">LPG Cylinder</option>
                <option value="biomass_solid">Solid Fuel / Biomass</option>
                <option value="other">Other</option>
                <option value="prefer_not_to_say">Prefer not to say</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#46574F] dark:text-[#A9BCB2] mb-1.5">
              Outdoor Activity Preferences
            </label>
            <input
              type="text"
              maxLength={160}
              value={outdoorActivityPreference}
              onChange={(e) => setOutdoorActivityPreference(e.target.value)}
              placeholder="e.g. Morning jogging, cycling, playground walks"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
            />
          </div>
        </section>

        {/* Language, Theme, Notifications & Privacy */}
        <section className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-6 space-y-5">
          <h2 className="text-base font-semibold">Appearance, Language, Alerts &amp; Privacy</h2>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#46574F] dark:text-[#A9BCB2] mb-1.5">
                Assistant Language
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#46574F] dark:text-[#A9BCB2] mb-1.5">
                Theme
              </label>
              <select
                value={theme}
                onChange={(e) => setThemeMode(e.target.value as 'light' | 'dark')}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
              >
                <option value="light">Light Theme</option>
                <option value="dark">Dark Theme</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#46574F] dark:text-[#A9BCB2] mb-1.5">
                Preferred AQI Scale
              </label>
              <select
                value={preferredScale}
                onChange={(e) => void setPreferredScale(e.target.value as AqiScaleType)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
              >
                <option value="us_aqi">US EPA AQI (0–500)</option>
                <option value="european_aqi">European AQI (EEA)</option>
              </select>
            </div>
          </div>

          <div className="space-y-3 pt-2 text-xs">
            <label className="flex items-center justify-between gap-4 py-2 border-b border-[#EAEFEA] dark:border-[#20312A] cursor-pointer">
              <div>
                <p className="font-medium text-sm">Air Pollution Threshold Advisories</p>
                <p className="text-[#607169] dark:text-[#91A69B]">
                  Show in-app alerts when US AQI reaches or exceeds your chosen threshold.
                </p>
              </div>
              <input
                type="checkbox"
                checked={notificationsEnabled}
                onChange={(e) => setNotificationsEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#174C3A]"
              />
            </label>

            {notificationsEnabled && (
              <div className="flex items-center justify-between gap-4 py-2 border-b border-[#EAEFEA] dark:border-[#20312A]">
                <label htmlFor="set-threshold" className="text-sm font-medium">
                  Alert Threshold (US AQI)
                </label>
                <input
                  id="set-threshold"
                  type="number"
                  min={25}
                  max={400}
                  value={highAqiAlertThreshold}
                  onChange={(e) =>
                    setHighAqiAlertThreshold(
                      Math.max(25, Math.min(400, Number(e.target.value) || 100))
                    )
                  }
                  className="w-24 px-3 py-1.5 rounded-lg bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm font-mono tabular-nums text-right"
                />
              </div>
            )}

            <label className="flex items-center justify-between gap-4 py-2 cursor-pointer">
              <div>
                <p className="font-medium text-sm">Show Broad City/Country in Community Posts</p>
                <p className="text-[#607169] dark:text-[#91A69B]">
                  When off, your community challenges and tips show &ldquo;Global Community&rdquo;
                  instead of your city. Exact coordinates are never shared.
                </p>
              </div>
              <input
                type="checkbox"
                checked={shareRegionInCommunity}
                onChange={(e) => setShareRegionInCommunity(e.target.checked)}
                className="w-4 h-4 accent-[#174C3A]"
              />
            </label>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#174C3A] hover:bg-[#123D2E] text-white text-sm font-medium transition-colors disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving Changes...' : 'Save Settings'}
            </button>
          </div>
        </section>
      </form>

      {/* Danger Zone: Account & Data Deletion */}
      <section className="bg-white dark:bg-[#15201C] border border-[#E8C4C4] dark:border-[#5C292C] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-[#B91C1C] dark:text-[#FCA5A5] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-[#991B1B] dark:text-[#FCA5A5]">
              Delete Account &amp; Personal Data
            </h2>
            <p className="text-xs text-[#5E6F67] dark:text-[#98ACA1] mt-1 leading-relaxed max-w-xl">
              Permanently erases your profile, saved routines, impact history, assistant chats,
              saved recommendations, and Firebase authentication account.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDeleteConfirmOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-medium whitespace-nowrap shrink-0"
        >
          <Trash2 className="w-4 h-4" />
          Delete Account
        </button>
      </section>

      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Permanently delete your AirCare AI account?"
        description="This action cannot be undone. All of your private Firestore records (profile, routines, logged actions, impact records, and assistant conversations) and your sign-in account will be erased."
        confirmLabel="Delete Everything"
        destructive
        busy={deletingAccount}
        onConfirm={handleDeleteAccount}
        onCancel={() => setDeleteConfirmOpen(false)}
      />
    </div>
  );
}
