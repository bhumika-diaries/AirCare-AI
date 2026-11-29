import React, { useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  MapPin,
  RefreshCw,
  Search,
  ShieldCheck,
  Wind,
} from 'lucide-react';
import { useAirCare } from '../../context/AirCareContext';
import { searchLocationsApi } from '../../services/apiClient';
import { createUserProfile } from '../../services/firestoreService';
import type {
  CommutePreference,
  CookingFuelType,
  Coordinates,
  HomeType,
  LifestyleType,
  LocationSearchResult,
} from '../../types/aircare';

const ENVIRONMENTAL_GOAL_OPTIONS = [
  'Reduce family PM2.5 exposure',
  'Lower daily commute emissions',
  'Improve indoor kitchen & bedroom air',
  'Cut household electricity waste',
  'Minimize single-use packaging',
  'Plan cleaner outdoor exercise windows',
];

export function OnboardingFlow() {
  const { user, refreshProfile, selectLocation, addToast, signOut } = useAirCare();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [submitting, setSubmitting] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);

  // Step 1: Location
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');
  const [coordinates, setCoordinates] = useState<Coordinates | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<LocationSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [showGeoExplainer, setShowGeoExplainer] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  // Step 2: Household & Commute
  const [householdSize, setHouseholdSize] = useState<number>(2);
  const [lifestyle, setLifestyle] = useState<LifestyleType>('working_professional');
  const [commutePreference, setCommutePreference] = useState<CommutePreference>('public_transit');
  const [dailyTravelDistanceKm, setDailyTravelDistanceKm] = useState<string>('');
  const [homeType, setHomeType] = useState<HomeType>('apartment');

  // Step 3: Optional indoor & goals
  const [cookingFuel, setCookingFuel] = useState<CookingFuelType>('piped_natural_gas');
  const [outdoorActivityPreference, setOutdoorActivityPreference] = useState('');
  const [environmentalGoals, setEnvironmentalGoals] = useState<string[]>([
    'Reduce family PM2.5 exposure',
    'Lower daily commute emissions',
  ]);

  if (!user) return null;

  // Email verification gate for Email/Password registrations so Firestore rules succeed cleanly
  if (!user.emailVerified) {
    return (
      <div className="min-h-screen bg-[#F7F8F4] dark:bg-[#0F1714] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#263931] rounded-2xl p-8">
          <div className="flex items-center gap-2.5 mb-5">
            <div className="w-9 h-9 rounded-lg bg-[#174C3A] text-[#D7E8A8] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-[#24312B] dark:text-[#EDF2EE]">
                Verify your email address
              </h1>
              <p className="text-xs text-[#5E6E66] dark:text-[#96ABA0]">{user.email}</p>
            </div>
          </div>

          <p className="text-sm text-[#4A5952] dark:text-[#A5B8AE] leading-relaxed mb-6">
            To protect your private household preferences and routines in Firestore, please click the
            verification link we sent to your inbox, then refresh your verification status below.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={async () => {
                await user.reload();
                if (user.emailVerified) {
                  await user.getIdToken(true);
                  addToast('Email verified', 'success');
                  window.location.reload();
                } else {
                  addToast(
                    'Verification not detected yet',
                    'info',
                    'Click the link in your inbox and try refreshing again.'
                  );
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#174C3A] hover:bg-[#123D2E] text-white text-sm font-medium transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              I&apos;ve Verified — Continue
            </button>

            <button
              type="button"
              disabled={resendingEmail}
              onClick={async () => {
                setResendingEmail(true);
                try {
                  await sendEmailVerification(user);
                  addToast('Verification email resent', 'success');
                } catch {
                  addToast('Could not resend email right now', 'error');
                } finally {
                  setResendingEmail(false);
                }
              }}
              className="px-4 py-2.5 rounded-xl border border-[#D4DDD4] dark:border-[#2A3E35] text-sm font-medium text-[#24312B] dark:text-[#EDF2EE] hover:bg-[#F2F5F0] dark:hover:bg-[#1D2D27] transition-colors"
            >
              {resendingEmail ? 'Sending...' : 'Resend Email'}
            </button>

            <button
              type="button"
              onClick={signOut}
              className="text-xs text-[#64756D] hover:text-[#24312B] dark:hover:text-white ml-auto"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleSearchLocations = async (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim().length < 2) return;
    setSearching(true);
    try {
      const results = await searchLocationsApi(searchQuery.trim());
      setSearchResults(results);
      if (results.length === 0) {
        addToast('No matching cities found', 'info', 'Try searching a nearby major city.');
      }
    } catch {
      addToast('Location search failed', 'error');
    } finally {
      setSearching(false);
    }
  };

  const handleSelectSearchResult = (loc: LocationSearchResult) => {
    setCity(loc.name);
    setCountry(loc.country);
    setCoordinates({ lat: loc.lat, lon: loc.lon });
    setSearchResults([]);
    setSearchQuery(`${loc.name}, ${loc.country}`);
  };

  const handleRequestBrowserLocation = () => {
    if (!navigator.geolocation) {
      setGeoError('Browser geolocation is unavailable on this device. Please search manually.');
      return;
    }
    setGeoLoading(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoordinates({
          lat: Number(pos.coords.latitude.toFixed(4)),
          lon: Number(pos.coords.longitude.toFixed(4)),
        });
        if (!city) setCity('My Current Location');
        if (!country) setCountry('Local Area');
        setShowGeoExplainer(false);
        setGeoLoading(false);
        addToast('Coordinates detected', 'success', 'You can still edit your city name manually.');
      },
      () => {
        setGeoLoading(false);
        setGeoError('Location access was declined. No problem — search and pick any city manually.');
      },
      { enableHighAccuracy: false, timeout: 10000 }
    );
  };

  const toggleGoal = (goal: string) => {
    setEnvironmentalGoals((prev) =>
      prev.includes(goal) ? prev.filter((g) => g !== goal) : [...prev.slice(0, 7), goal]
    );
  };

  const handleFinish = async (skipOptional = false) => {
    if (!city.trim() || !country.trim()) {
      addToast('Please select or enter your city and country first.', 'error');
      setStep(1);
      return;
    }

    setSubmitting(true);
    try {
      let finalCoords = coordinates;
      if (!finalCoords) {
        // Attempt geocoding lookup for manually typed city
        try {
          const matches = await searchLocationsApi(`${city.trim()} ${country.trim()}`);
          if (matches[0]) {
            finalCoords = { lat: matches[0].lat, lon: matches[0].lon };
          }
        } catch {
          // Optional coordinates can remain null if geocoding fails
        }
      }

      const parsedDistance =
        !skipOptional && dailyTravelDistanceKm.trim() !== ''
          ? Number(dailyTravelDistanceKm)
          : null;

      await createUserProfile({
        uid: user.uid,
        displayName: user.displayName || user.email?.split('@')[0] || 'AirCare Member',
        email: user.email || '',
        country: country.trim(),
        city: city.trim(),
        locationCoordinates: finalCoords,
        lifestyle,
        householdSize,
        commutePreference,
        dailyTravelDistanceKm:
          parsedDistance !== null && Number.isFinite(parsedDistance) ? parsedDistance : null,
        homeType,
        cookingFuel: skipOptional ? null : cookingFuel,
        outdoorActivityPreference: skipOptional
          ? null
          : outdoorActivityPreference.trim() || null,
        environmentalGoals: skipOptional ? [] : environmentalGoals,
        preferences: {
          language: 'English',
          theme: 'light',
          notificationsEnabled: true,
          highAqiAlertThreshold: 100,
          shareRegionInCommunity: true,
          preferredAqiScale: 'us_aqi',
        },
        onboardingCompleted: true,
      });

      if (finalCoords) {
        await selectLocation(
          {
            name: city.trim(),
            country: country.trim(),
            lat: finalCoords.lat,
            lon: finalCoords.lon,
          },
          false
        );
      }

      await refreshProfile();
      addToast('Profile saved', 'success', `AirCare AI is now personalized for ${city.trim()}.`);
    } catch (err) {
      addToast(
        'Could not save profile',
        'error',
        err instanceof Error ? err.message : 'Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8F4] dark:bg-[#0F1714] py-10 px-4 sm:px-6 flex flex-col items-center justify-center">
      <div className="w-full max-w-2xl">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#174C3A] text-[#D7E8A8] flex items-center justify-center">
              <Wind className="w-5 h-5" />
            </div>
            <div>
              <p className="font-display font-semibold text-[#24312B] dark:text-[#EDF2EE]">
                AirCare AI Setup
              </p>
              <p className="text-xs text-[#607169] dark:text-[#90A69B]">
                Step {step} of 3 · Private Household Preferences
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={signOut}
            className="text-xs font-medium text-[#607169] hover:text-[#24312B] dark:hover:text-white"
          >
            Sign out
          </button>
        </div>

        {/* Clean progress bar */}
        <div className="grid grid-cols-3 gap-2 mb-8">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className={`h-1.5 rounded-full transition-colors ${
                n <= step
                  ? 'bg-[#174C3A] dark:bg-[#A7C9AE]'
                  : 'bg-[#DCE3DB] dark:bg-[#23342D]'
              }`}
            />
          ))}
        </div>

        <div className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-6 sm:p-8">
          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold text-[#24312B] dark:text-[#EDF2EE]">
                  Where should AirCare monitor air quality?
                </h1>
                <p className="text-sm text-[#56675F] dark:text-[#99AEA3] mt-1.5">
                  Search any city worldwide or use your current coordinates. Your precise
                  coordinates stay private in your account.
                </p>
              </div>

              <form onSubmit={handleSearchLocations} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#6F8078] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search city (e.g. New Delhi, London, Lahore, Los Angeles)"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm text-[#24312B] dark:text-[#EDF2EE] focus:outline-none focus:border-[#174C3A]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={searching}
                  className="px-4 py-2.5 rounded-xl bg-[#174C3A] hover:bg-[#123D2E] text-white text-sm font-medium whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {searching ? 'Searching...' : 'Find City'}
                </button>
              </form>

              {searchResults.length > 0 && (
                <div className="border border-[#DCE3DB] dark:border-[#263931] rounded-xl divide-y divide-[#E7ECE6] dark:divide-[#203029] overflow-hidden">
                  {searchResults.map((loc) => (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => handleSelectSearchResult(loc)}
                      className="w-full px-4 py-3 text-left hover:bg-[#F3F6F1] dark:hover:bg-[#1B2B25] flex items-center justify-between gap-4 transition-colors"
                    >
                      <div>
                        <p className="text-sm font-medium text-[#24312B] dark:text-[#EDF2EE]">
                          {loc.name}
                          {loc.admin1 ? `, ${loc.admin1}` : ''}
                        </p>
                        <p className="text-xs text-[#607169] dark:text-[#90A69B]">{loc.country}</p>
                      </div>
                      <span className="font-mono text-xs text-[#607169] dark:text-[#90A69B] tabular-nums">
                        {loc.lat.toFixed(2)}, {loc.lon.toFixed(2)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="onb-city"
                    className="block text-xs font-medium text-[#3B4B43] dark:text-[#B4C6BC] mb-1.5"
                  >
                    City / Preferred Location *
                  </label>
                  <input
                    id="onb-city"
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Bengaluru"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm text-[#24312B] dark:text-[#EDF2EE]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="onb-country"
                    className="block text-xs font-medium text-[#3B4B43] dark:text-[#B4C6BC] mb-1.5"
                  >
                    Country *
                  </label>
                  <input
                    id="onb-country"
                    type="text"
                    required
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder="e.g. India"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm text-[#24312B] dark:text-[#EDF2EE]"
                  />
                </div>
              </div>

              {coordinates && (
                <p className="text-xs text-[#174C3A] dark:text-[#A7C9AE] flex items-center gap-1.5 font-mono tabular-nums">
                  <MapPin className="w-3.5 h-3.5" />
                  Coordinates ready: {coordinates.lat.toFixed(4)}, {coordinates.lon.toFixed(4)}
                </p>
              )}

              {/* Explicit permission explanation BEFORE triggering browser geolocation */}
              <div className="pt-4 border-t border-[#E6EBE5] dark:border-[#22332C]">
                {!showGeoExplainer ? (
                  <button
                    type="button"
                    onClick={() => setShowGeoExplainer(true)}
                    className="inline-flex items-center gap-2 text-xs font-medium text-[#174C3A] dark:text-[#A7C9AE] hover:underline"
                  >
                    <Compass className="w-4 h-4" />
                    Use my browser location instead
                  </button>
                ) : (
                  <div className="p-4 rounded-xl bg-[#F4F7F2] dark:bg-[#101A16] border border-[#DCE4DB] dark:border-[#263931] space-y-3">
                    <p className="text-xs font-semibold text-[#24312B] dark:text-[#EDF2EE]">
                      Why AirCare asks for location permission
                    </p>
                    <p className="text-xs text-[#54655D] dark:text-[#98ACA1] leading-relaxed">
                      We use your approximate coordinates strictly to query nearby environmental
                      monitoring stations and local weather. Your coordinates are stored privately
                      in your profile and are never published in Community.
                    </p>
                    {geoError && (
                      <p className="text-xs text-[#B91C1C] dark:text-[#FCA5A5]">{geoError}</p>
                    )}
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        disabled={geoLoading}
                        onClick={handleRequestBrowserLocation}
                        className="px-3.5 py-2 rounded-lg bg-[#174C3A] text-white text-xs font-medium hover:bg-[#123D2E] disabled:opacity-60"
                      >
                        {geoLoading ? 'Detecting...' : 'Allow Browser Location'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowGeoExplainer(false)}
                        className="px-3.5 py-2 rounded-lg text-xs text-[#54655D] dark:text-[#98ACA1] hover:text-[#24312B] dark:hover:text-white"
                      >
                        Keep Manual Selection
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!city.trim() || !country.trim()) {
                      addToast('Enter both city and country to continue.', 'error');
                      return;
                    }
                    setStep(2);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#174C3A] hover:bg-[#123D2E] text-white text-sm font-medium"
                >
                  Continue
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold text-[#24312B] dark:text-[#EDF2EE]">
                  Tailor your routine &amp; commute context
                </h1>
                <p className="text-sm text-[#56675F] dark:text-[#99AEA3] mt-1.5">
                  This helps AirCare recommend realistic transit swaps, safe activity timing, and
                  home-appropriate ventilation guidance.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="onb-lifestyle"
                    className="block text-xs font-medium text-[#3B4B43] dark:text-[#B4C6BC] mb-1.5"
                  >
                    Lifestyle Profile
                  </label>
                  <select
                    id="onb-lifestyle"
                    value={lifestyle}
                    onChange={(e) => setLifestyle(e.target.value as LifestyleType)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm text-[#24312B] dark:text-[#EDF2EE]"
                  >
                    <option value="student">Student</option>
                    <option value="working_professional">Working Professional</option>
                    <option value="family">Family Household</option>
                    <option value="senior_citizen">Senior Citizen</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="onb-household"
                    className="block text-xs font-medium text-[#3B4B43] dark:text-[#B4C6BC] mb-1.5"
                  >
                    Household Size
                  </label>
                  <input
                    id="onb-household"
                    type="number"
                    min={1}
                    max={25}
                    value={householdSize}
                    onChange={(e) =>
                      setHouseholdSize(Math.max(1, Math.min(25, Number(e.target.value) || 1)))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm font-mono tabular-nums text-[#24312B] dark:text-[#EDF2EE]"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="onb-commute"
                    className="block text-xs font-medium text-[#3B4B43] dark:text-[#B4C6BC] mb-1.5"
                  >
                    Typical Commute Method
                  </label>
                  <select
                    id="onb-commute"
                    value={commutePreference}
                    onChange={(e) => setCommutePreference(e.target.value as CommutePreference)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm text-[#24312B] dark:text-[#EDF2EE]"
                  >
                    <option value="public_transit">Public Transit (Bus / Metro / Rail)</option>
                    <option value="walk_cycle">Walking or Cycling</option>
                    <option value="carpool">Shared Car / Carpool</option>
                    <option value="private_car">Private Car / Two-Wheeler</option>
                    <option value="ev_hybrid">Electric / Hybrid Vehicle</option>
                    <option value="remote">Work or Study from Home</option>
                    <option value="mixed">Mixed Commute</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="onb-home"
                    className="block text-xs font-medium text-[#3B4B43] dark:text-[#B4C6BC] mb-1.5"
                  >
                    Home Type
                  </label>
                  <select
                    id="onb-home"
                    value={homeType}
                    onChange={(e) => setHomeType(e.target.value as HomeType)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm text-[#24312B] dark:text-[#EDF2EE]"
                  >
                    <option value="apartment">Apartment / Flat</option>
                    <option value="independent_house">Independent House</option>
                    <option value="shared_housing">Shared Housing</option>
                    <option value="dormitory">Student Dormitory</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="onb-distance"
                  className="block text-xs font-medium text-[#3B4B43] dark:text-[#B4C6BC] mb-1.5"
                >
                  Daily Travel Distance in km (Optional)
                </label>
                <input
                  id="onb-distance"
                  type="number"
                  min={0}
                  max={500}
                  step="0.5"
                  value={dailyTravelDistanceKm}
                  onChange={(e) => setDailyTravelDistanceKm(e.target.value)}
                  placeholder="Leave blank to skip"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm font-mono tabular-nums text-[#24312B] dark:text-[#EDF2EE]"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#D4DDD4] dark:border-[#283B33] text-sm font-medium text-[#24312B] dark:text-[#EDF2EE]"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleFinish(true)}
                    className="text-xs font-medium text-[#56675F] dark:text-[#99AEA3] hover:text-[#174C3A] dark:hover:text-[#A7C9AE]"
                  >
                    Skip optional questions
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#174C3A] hover:bg-[#123D2E] text-white text-sm font-medium"
                  >
                    Next
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold text-[#24312B] dark:text-[#EDF2EE]">
                  Indoor context &amp; environmental goals (Optional)
                </h1>
                <p className="text-sm text-[#56675F] dark:text-[#99AEA3] mt-1.5">
                  All fields below are optional. You can update or clear them anytime in Settings.
                </p>
              </div>

              <div>
                <label
                  htmlFor="onb-cooking"
                  className="block text-xs font-medium text-[#3B4B43] dark:text-[#B4C6BC] mb-1.5"
                >
                  Indoor Cooking Fuel or Method
                </label>
                <select
                  id="onb-cooking"
                  value={cookingFuel}
                  onChange={(e) => setCookingFuel(e.target.value as CookingFuelType)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm text-[#24312B] dark:text-[#EDF2EE]"
                >
                  <option value="electric_induction">Electric / Induction</option>
                  <option value="piped_natural_gas">Piped Natural Gas</option>
                  <option value="lpg_cylinder">LPG Cylinder</option>
                  <option value="biomass_solid">Solid Fuel / Biomass</option>
                  <option value="other">Other</option>
                  <option value="prefer_not_to_say">Prefer not to say</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="onb-outdoor"
                  className="block text-xs font-medium text-[#3B4B43] dark:text-[#B4C6BC] mb-1.5"
                >
                  Outdoor Activity Preferences
                </label>
                <input
                  id="onb-outdoor"
                  type="text"
                  maxLength={160}
                  value={outdoorActivityPreference}
                  onChange={(e) => setOutdoorActivityPreference(e.target.value)}
                  placeholder="e.g. Morning walks, cycling to campus, evening park time with kids"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm text-[#24312B] dark:text-[#EDF2EE]"
                />
              </div>

              <div>
                <p className="text-xs font-medium text-[#3B4B43] dark:text-[#B4C6BC] mb-2.5">
                  Environmental Goals
                </p>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {ENVIRONMENTAL_GOAL_OPTIONS.map((goal) => {
                    const selected = environmentalGoals.includes(goal);
                    return (
                      <button
                        key={goal}
                        type="button"
                        onClick={() => toggleGoal(goal)}
                        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left text-xs font-medium transition-colors ${
                          selected
                            ? 'bg-[#E9F3EC] dark:bg-[#19352A] border-[#174C3A] dark:border-[#A7C9AE] text-[#174C3A] dark:text-[#D7E8A8]'
                            : 'bg-white dark:bg-[#101A16] border-[#DCE3DB] dark:border-[#263931] text-[#45554D] dark:text-[#A3B6AC]'
                        }`}
                      >
                        <span>{goal}</span>
                        {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#D4DDD4] dark:border-[#283B33] text-sm font-medium text-[#24312B] dark:text-[#EDF2EE]"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleFinish(true)}
                    className="text-xs font-medium text-[#56675F] dark:text-[#99AEA3] hover:text-[#174C3A] dark:hover:text-[#A7C9AE]"
                  >
                    Skip &amp; Finish
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleFinish(false)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#174C3A] hover:bg-[#123D2E] text-white text-sm font-medium disabled:opacity-60"
                  >
                    {submitting ? 'Saving Profile...' : 'Launch AirCare AI'}
                    {!submitting && <ArrowRight className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
