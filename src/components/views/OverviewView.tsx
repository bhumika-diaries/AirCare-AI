import { useMemo } from 'react';
import {
  ArrowRight,
  Bookmark,
  Check,
  CloudSun,
  Droplets,
  Flame,
  RefreshCw,
  Sparkles,
  Thermometer,
  Wind,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAirCare } from '../../context/AirCareContext';
import { classifyAqi, formatRelativeTimestamp, getGreetingByLocalHour } from '../../lib/aqiUtils';
import { saveRecommendationItem } from '../../services/firestoreService';

export function OverviewView() {
  const {
    user,
    profile,
    activeLocation,
    airQuality,
    airQualityLoading,
    airQualityError,
    refreshAirQuality,
    overviewRecommendations,
    overviewRecsLoading,
    overviewRecsError,
    refreshOverviewRecommendations,
    routines,
    activities,
    impactRecords,
    savedRecommendations,
    setActiveSection,
    addToast,
  } = useAirCare();

  const aqiBand = classifyAqi(airQuality?.aqi.value ?? null, airQuality?.aqi.scale ?? null);
  const greeting = getGreetingByLocalHour();
  const todayIso = new Date().toISOString().slice(0, 10);

  const todayRoutine = useMemo(
    () => routines.find((r) => r.date === todayIso),
    [routines, todayIso]
  );

  // Compute genuine progress metrics strictly from saved Firestore data
  const progressStats = useMemo(() => {
    const completedRoutineCount = routines.reduce(
      (sum, r) => sum + (r.completedActivities?.length ?? 0),
      0
    );
    const totalActions = activities.length + completedRoutineCount;
    const totalCo2e = impactRecords.reduce((sum, r) => sum + (r.totalEstimatedCO2eAvoided ?? 0), 0);

    // Current consecutive-day streak from real activity & completed routine dates
    const activeDates = new Set<string>();
    activities.forEach((a) => activeDates.add(a.date));
    routines.forEach((r) => {
      if ((r.completedActivities?.length ?? 0) > 0) activeDates.add(r.date);
    });

    let streak = 0;
    const cursor = new Date();
    for (let i = 0; i < 60; i++) {
      const iso = cursor.toISOString().slice(0, 10);
      if (activeDates.has(iso)) {
        streak += 1;
        cursor.setDate(cursor.getDate() - 1);
      } else if (i === 0) {
        // Allow checking yesterday if nothing logged yet today
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }

    // Build real 7-day series
    const last7: Array<{ date: string; label: string; co2e: number; actions: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const rec = impactRecords.find((r) => r.date === iso);
      const dayRoutine = routines.find((r) => r.date === iso);
      const dayActs = (rec?.actionsCount ?? 0) + (dayRoutine?.completedActivities?.length ?? 0);
      last7.push({
        date: iso,
        label: d.toLocaleDateString('en-US', { weekday: 'short' }),
        co2e: Number((rec?.totalEstimatedCO2eAvoided ?? 0).toFixed(2)),
        actions: dayActs,
      });
    }

    return {
      totalActions,
      totalCo2e: Number(totalCo2e.toFixed(2)),
      streak,
      last7,
      todayCompleted: todayRoutine?.completedActivities?.length ?? 0,
      todayScheduled: todayRoutine?.schedule?.length ?? 0,
    };
  }, [activities, impactRecords, routines, todayRoutine]);

  const savedTitles = useMemo(
    () => new Set(savedRecommendations.map((r) => r.title.toLowerCase())),
    [savedRecommendations]
  );

  const handleSaveRec = async (title: string, description: string, category: string) => {
    if (!user) return;
    try {
      await saveRecommendationItem(user.uid, { title, description, category });
      addToast('Saved to your recommendations', 'success');
    } catch {
      addToast('Could not save recommendation', 'error');
    }
  };

  const pollutantList = airQuality
    ? [
        airQuality.pollutants.pm25,
        airQuality.pollutants.pm10,
        airQuality.pollutants.no2,
        airQuality.pollutants.o3,
        airQuality.pollutants.co,
        airQuality.pollutants.so2,
      ]
    : [];

  return (
    <div className="space-y-8">
      {/* A. Welcome Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E1E7E0] dark:border-[#20312A]">
        <div>
          <p className="text-xs font-medium text-[#5C6E65] dark:text-[#93A89D] mb-1.5">
            {profile?.displayName ? `Welcome back, ${profile.displayName}` : 'AirCare Overview'}
            {activeLocation ? ` · ${activeLocation.name}` : ''}
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#24312B] dark:text-[#EDF2EE]">
            {greeting}
          </h1>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => refreshAirQuality()}
            disabled={airQualityLoading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#D4DDD4] dark:border-[#283B33] bg-white dark:bg-[#15201C] text-xs font-medium hover:bg-[#F2F5F0] dark:hover:bg-[#1C2C26] transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${airQualityLoading ? 'animate-spin' : ''}`} />
            Refresh Data
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('planner')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#174C3A] hover:bg-[#123D2E] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
          >
            {todayRoutine ? "View Today's Routine" : "Build Today's Routine"}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* B & C. Current Air Quality & Weather Split */}
      <section className="grid lg:grid-cols-12 gap-6 items-stretch">
        {/* Primary AQI Reading Card */}
        <div className="lg:col-span-8 bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-6 flex flex-col justify-between">
          {airQualityLoading && !airQuality ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-4 w-48 bg-[#E6ECE5] dark:bg-[#20312A] rounded" />
              <div className="h-14 w-32 bg-[#E6ECE5] dark:bg-[#20312A] rounded" />
              <div className="h-4 w-full bg-[#E6ECE5] dark:bg-[#20312A] rounded" />
              <div className="grid grid-cols-3 gap-3 pt-4">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="h-16 bg-[#EFF3EE] dark:bg-[#1B2A24] rounded-xl" />
                ))}
              </div>
            </div>
          ) : airQualityError ? (
            <div className="py-6 space-y-3">
              <p className="text-sm font-semibold text-[#991B1B] dark:text-[#FCA5A5]">
                Environmental readings could not be loaded
              </p>
              <p className="text-xs text-[#55665E] dark:text-[#9BB0A5]">{airQualityError}</p>
              <button
                type="button"
                onClick={() => refreshAirQuality()}
                className="px-4 py-2 rounded-lg bg-[#174C3A] text-white text-xs font-medium"
              >
                Retry Connection
              </button>
            </div>
          ) : !activeLocation ? (
            <div className="py-6 space-y-3">
              <p className="text-base font-semibold">No monitoring location selected</p>
              <p className="text-sm text-[#55665E] dark:text-[#9BB0A5]">
                Choose your city in Air Quality to load real local pollutant readings and weather.
              </p>
              <button
                type="button"
                onClick={() => setActiveSection('air-quality')}
                className="px-4 py-2 rounded-lg bg-[#174C3A] text-white text-xs font-medium"
              >
                Select Location
              </button>
            </div>
          ) : (
            <>
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5D6E66] dark:text-[#94A99E] mb-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-[#24312B] dark:text-[#E1EAE4]">
                      {airQuality?.stationName || airQuality?.location.name}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{airQuality?.providerName}</span>
                  </div>
                  <div className="flex items-center gap-2 font-mono tabular-nums">
                    <span className="capitalize">{airQuality?.dataFreshness ?? 'unavailable'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeTimestamp(airQuality?.lastUpdated ?? null)}</span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#EAEFEA] dark:border-[#20312A]">
                  <div>
                    <p className="text-xs text-[#5D6E66] dark:text-[#94A99E] mb-1">
                      {airQuality?.aqi.scaleLabel || 'Pollutant Concentrations'}
                    </p>
                    <div className="flex items-baseline gap-3">
                      <span
                        className={`font-mono text-5xl font-semibold tracking-tight tabular-nums ${aqiBand.textColorClass}`}
                      >
                        {airQuality?.aqi.value !== null && airQuality?.aqi.value !== undefined
                          ? airQuality.aqi.value
                          : 'N/A'}
                      </span>
                      <span className={`text-base font-semibold ${aqiBand.textColorClass}`}>
                        {airQuality?.aqi.value !== null ? aqiBand.label : 'Index Not Reported'}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm text-[#495A52] dark:text-[#A5B8AE] max-w-md leading-relaxed">
                    {airQuality?.aqi.value !== null ? aqiBand.guidance : airQuality?.aqi.note}
                  </p>
                </div>
              </div>

              {/* Pollutant Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-5 pt-5">
                {pollutantList.map((p) => {
                  const exceedsWho =
                    p.value !== null && p.who24hGuideline !== undefined && p.value > p.who24hGuideline;
                  return (
                    <div key={p.parameter} className="space-y-1">
                      <div className="flex items-center justify-between text-xs text-[#607169] dark:text-[#91A69B]">
                        <span className="font-medium">{p.label}</span>
                        <span>{p.status === 'unavailable' ? 'Unavailable' : p.status}</span>
                      </div>
                      <p className="font-mono text-xl font-semibold tabular-nums text-[#24312B] dark:text-[#EDF2EE]">
                        {p.value !== null ? (
                          <>
                            {p.value}{' '}
                            <span className="text-xs font-normal text-[#607169] dark:text-[#91A69B]">
                              {p.unit}
                            </span>
                          </>
                        ) : (
                          <span className="text-sm font-sans font-normal text-[#7B8B83]">
                            Unavailable
                          </span>
                        )}
                      </p>
                      {p.who24hGuideline !== undefined && (
                        <p
                          className={`text-[11px] ${
                            exceedsWho
                              ? 'text-[#A63A14] dark:text-[#F5A07D]'
                              : 'text-[#64756D] dark:text-[#8BA095]'
                          }`}
                        >
                          WHO 24h guide: {p.who24hGuideline} {p.unit}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* F. Weather & Daily Progress Sidebar Card */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          {/* Weather Panel (Only rendered with real provider values) */}
          <div className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold">Local Weather</h2>
              <CloudSun className="w-4 h-4 text-[#174C3A] dark:text-[#A7C9AE]" />
            </div>

            {airQuality?.weather.available ? (
              <>
                <div className="grid grid-cols-3 gap-3 pb-4 border-b border-[#EAEFEA] dark:border-[#20312A]">
                  <div>
                    <div className="flex items-center gap-1 text-[11px] text-[#607169] dark:text-[#91A69B] mb-1">
                      <Thermometer className="w-3 h-3" />
                      Temp
                    </div>
                    <p className="font-mono text-lg font-semibold tabular-nums">
                      {airQuality.weather.temperatureC !== null
                        ? `${airQuality.weather.temperatureC}°C`
                        : 'N/A'}
                    </p>
                  </div>
                  <div>
                    <div className="flex items-center gap-1 text-[11px] text-[#607169] dark:text-[#91A69B] mb-1">
                      <Droplets className="w-3 h-3" />
                      Humidity
                    </div>
                    <p className="font-mono text-lg font-semibold tabular-nums">
                      {airQuality.weather.humidityPercent !== null
                        ? `${airQuality.weather.humidityPercent}%`
                        : 'N/A'}
                    </p>
                  </div>
                  <div>
                    <div className="flex items-center gap-1 text-[11px] text-[#607169] dark:text-[#91A69B] mb-1">
                      <Wind className="w-3 h-3" />
                      Wind
                    </div>
                    <p className="font-mono text-lg font-semibold tabular-nums">
                      {airQuality.weather.windSpeedKmh !== null
                        ? `${airQuality.weather.windSpeedKmh} km/h`
                        : 'N/A'}
                    </p>
                  </div>
                </div>
                <p className="text-[11px] text-[#64756D] dark:text-[#8BA095] mt-3">
                  Source: {airQuality.weather.provider} · Updated{' '}
                  {formatRelativeTimestamp(airQuality.weather.lastUpdated)}
                </p>
              </>
            ) : (
              <p className="text-xs text-[#64756D] dark:text-[#8FA499] leading-relaxed">
                Weather telemetry is currently unavailable from the connected meteorological
                provider. Readings are never estimated or fabricated.
              </p>
            )}
          </div>

          {/* E. Daily Progress Snapshot */}
          <div className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-6 flex-1 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold">Your Progress</h2>
                <button
                  type="button"
                  onClick={() => setActiveSection('impact')}
                  className="text-xs font-medium text-[#174C3A] dark:text-[#A7C9AE] hover:underline"
                >
                  Impact log
                </button>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-[#607169] dark:text-[#91A69B]">Actions Completed</p>
                  <p className="font-mono text-2xl font-semibold tabular-nums mt-0.5">
                    {progressStats.totalActions}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#607169] dark:text-[#91A69B]">Est. CO₂e Avoided</p>
                  <p className="font-mono text-2xl font-semibold tabular-nums mt-0.5 text-[#174C3A] dark:text-[#D7E8A8]">
                    {progressStats.totalCo2e}{' '}
                    <span className="text-xs font-normal text-[#607169] dark:text-[#91A69B]">kg</span>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#607169] dark:text-[#91A69B]">Current Streak</p>
                  <p className="font-mono text-xl font-semibold tabular-nums mt-0.5 flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-[#B76E10] dark:text-[#F4C97A]" />
                    {progressStats.streak}d
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#607169] dark:text-[#91A69B]">Today&apos;s Routine</p>
                  <p className="font-mono text-xl font-semibold tabular-nums mt-0.5">
                    {progressStats.todayCompleted}/{progressStats.todayScheduled}
                  </p>
                </div>
              </div>
            </div>
            <p className="text-[11px] text-[#64756D] dark:text-[#8BA095] mt-4 pt-3 border-t border-[#EAEFEA] dark:border-[#20312A]">
              Calculated strictly from your logged activities and completed daily routines.
            </p>
          </div>
        </div>
      </section>

      {/* D. Today's Personalized AI Recommendations */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Today&apos;s Personalized Recommendations</h2>
            <p className="text-xs text-[#5D6E66] dark:text-[#94A99E] mt-0.5">
              Generated with Gemini using your local air quality snapshot and household profile.
            </p>
          </div>
          <button
            type="button"
            onClick={refreshOverviewRecommendations}
            disabled={overviewRecsLoading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#174C3A] hover:bg-[#123D2E] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {overviewRecsLoading
              ? 'Generating...'
              : overviewRecommendations.length > 0
                ? 'Refresh Suggestions'
                : 'Generate Recommendations'}
          </button>
        </div>

        {overviewRecsError && (
          <div className="p-4 rounded-xl bg-[#FCECEC] dark:bg-[#38181A] border border-[#E8BABA] dark:border-[#66262A] text-xs text-[#991B1B] dark:text-[#FCA5A5]">
            {overviewRecsError}
          </div>
        )}

        {overviewRecsLoading ? (
          <div className="grid md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-44 rounded-2xl bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] p-5 animate-pulse space-y-3"
              >
                <div className="h-3 w-32 bg-[#E6ECE5] dark:bg-[#20312A] rounded" />
                <div className="h-5 w-3/4 bg-[#E6ECE5] dark:bg-[#20312A] rounded" />
                <div className="h-12 w-full bg-[#EFF3EE] dark:bg-[#1B2A24] rounded" />
              </div>
            ))}
          </div>
        ) : overviewRecommendations.length === 0 ? (
          <div className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-8 text-center">
            <p className="text-sm font-medium text-[#24312B] dark:text-[#EDF2EE]">
              Ready to personalize today&apos;s guidance for{' '}
              {activeLocation?.name || profile?.city || 'your area'}
            </p>
            <p className="text-xs text-[#5E6F67] dark:text-[#94A99E] mt-1.5 max-w-lg mx-auto leading-relaxed">
              Click &ldquo;Generate Recommendations&rdquo; to receive 3–5 tailored actions calibrated
              to your live pollutant readings, commute preference, and home setup.
            </p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {overviewRecommendations.map((rec) => {
              const isSaved = savedTitles.has(rec.title.toLowerCase());
              return (
                <article
                  key={rec.id}
                  className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-[#5E6F67] dark:text-[#94A99E] mb-2">
                      <span>
                        {rec.category} · {rec.priority} priority · {rec.basis}
                      </span>
                      <button
                        type="button"
                        disabled={isSaved}
                        onClick={() => handleSaveRec(rec.title, `${rec.actionStep} ${rec.benefit}`, rec.category)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#174C3A] dark:text-[#A7C9AE] hover:underline disabled:opacity-60"
                      >
                        {isSaved ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                        {isSaved ? 'Saved' : 'Save'}
                      </button>
                    </div>
                    <h3 className="text-base font-semibold text-[#24312B] dark:text-[#EDF2EE] mb-2">
                      {rec.title}
                    </h3>
                    <p className="text-xs text-[#4A5B53] dark:text-[#A7BAB0] leading-relaxed mb-2.5">
                      {rec.actionStep}
                    </p>
                    <p className="text-xs text-[#62736B] dark:text-[#8EA398] leading-relaxed">
                      <span className="font-medium text-[#24312B] dark:text-[#D5E1DA]">Why it matters:</span>{' '}
                      {rec.rationale} {rec.benefit}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Weekly Sustainability Chart (Strictly Real Saved Data) */}
      <section className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
          <div>
            <h2 className="text-base font-semibold">7-Day Saved Impact Activity</h2>
            <p className="text-xs text-[#5E6F67] dark:text-[#94A99E]">
              Estimated kg CO₂e avoided from verified sustainable actions logged over the last 7 days.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveSection('impact')}
            className="text-xs font-medium text-[#174C3A] dark:text-[#A7C9AE] hover:underline whitespace-nowrap"
          >
            Log an Action
          </button>
        </div>

        {progressStats.totalActions === 0 ? (
          <div className="py-10 text-center border border-dashed border-[#D6DFD6] dark:border-[#283B33] rounded-xl">
            <p className="text-sm font-medium">No sustainable actions logged in the past 7 days</p>
            <p className="text-xs text-[#607169] dark:text-[#90A69B] mt-1 mb-4">
              Record a transit trip, energy-saving step, or reusable swap in Impact Tracker to see
              your verified weekly chart.
            </p>
            <button
              type="button"
              onClick={() => setActiveSection('impact')}
              className="px-4 py-2 rounded-xl bg-[#174C3A] text-white text-xs font-medium hover:bg-[#123D2E]"
            >
              Log First Action
            </button>
          </div>
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={progressStats.last7} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4EAE3" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64756D' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64756D' }} axisLine={false} tickLine={false} unit=" kg" />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #D6DFD6',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="co2e" name="Est. CO₂e Avoided (kg)" fill="#174C3A" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
}
