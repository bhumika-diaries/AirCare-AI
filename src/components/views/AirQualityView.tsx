import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Compass,
  Info,
  MapPin,
  Radio,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAirCare } from '../../context/AirCareContext';
import { classifyAqi, formatRelativeTimestamp } from '../../lib/aqiUtils';
import { searchLocationsApi } from '../../services/apiClient';
import type { LocationSearchResult } from '../../types/aircare';

type TrendMetric = 'pm25' | 'pm10' | 'no2' | 'o3';

export function AirQualityView() {
  const {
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
    addToast,
  } = useAirCare();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<LocationSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [showGeoPrompt, setShowGeoPrompt] = useState(false);
  const [geoBusy, setGeoBusy] = useState(false);
  const [trendMetric, setTrendMetric] = useState<TrendMetric>('pm25');

  const aqiBand = classifyAqi(airQuality?.aqi.value ?? null, airQuality?.aqi.scale ?? null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim().length < 2) {
      addToast('Enter at least 2 characters to search a city.', 'info');
      return;
    }
    setSearching(true);
    try {
      const matches = await searchLocationsApi(query.trim());
      setResults(matches);
      if (matches.length === 0) {
        addToast('No matching locations found', 'info');
      }
    } catch (err) {
      addToast(
        'Location search failed',
        'error',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setSearching(false);
    }
  };

  const handleChooseLocation = async (loc: LocationSearchResult, saveAsDefault = true) => {
    setResults([]);
    setQuery('');
    await selectLocation(
      {
        name: loc.name,
        country: loc.country,
        lat: loc.lat,
        lon: loc.lon,
      },
      saveAsDefault
    );
  };

  const handleUseBrowserLocation = () => {
    if (!navigator.geolocation) {
      addToast('Geolocation is not supported by this browser.', 'error');
      return;
    }
    setGeoBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        setGeoBusy(false);
        setShowGeoPrompt(false);
        await selectLocation(
          {
            name: 'Current Coordinates',
            lat: Number(pos.coords.latitude.toFixed(4)),
            lon: Number(pos.coords.longitude.toFixed(4)),
          },
          true
        );
      },
      () => {
        setGeoBusy(false);
        addToast('Browser location permission declined.', 'info', 'Search any city manually instead.');
      },
      { enableHighAccuracy: false, timeout: 10000 }
    );
  };

  const pollutantComparisonData = useMemo(() => {
    if (!airQuality) return [];
    const list = [
      airQuality.pollutants.pm25,
      airQuality.pollutants.pm10,
      airQuality.pollutants.no2,
      airQuality.pollutants.o3,
      airQuality.pollutants.so2,
    ];
    return list
      .filter((p) => p.value !== null)
      .map((p) => ({
        name: p.label,
        Measured: p.value,
        'WHO 24h Guide': p.who24hGuideline ?? 0,
      }));
  }, [airQuality]);

  const trendLabels: Record<TrendMetric, { label: string; color: string }> = {
    pm25: { label: 'PM2.5 (µg/m³)', color: '#174C3A' },
    pm10: { label: 'PM10 (µg/m³)', color: '#2D6A4F' },
    no2: { label: 'NO₂ (µg/m³)', color: '#B07612' },
    o3: { label: 'O₃ (µg/m³)', color: '#3B6E8C' },
  };

  return (
    <div className="space-y-8">
      {/* Header & Scale Switcher */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E1E7E0] dark:border-[#20312A]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
            Global Air Quality Monitor
          </h1>
          <p className="text-sm text-[#5A6B63] dark:text-[#96ABA0] mt-1">
            Real environmental readings via provider-adapter architecture (OpenAQ API v3 &amp;
            Copernicus CAMS). Incompatible AQI scales are never combined.
          </p>
        </div>

        {/* Scale Selector */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EAEFE9] dark:bg-[#172520] border border-[#DCE3DB] dark:border-[#24362E] self-start md:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setPreferredScale('us_aqi')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              preferredScale === 'us_aqi'
                ? 'bg-white dark:bg-[#22362E] text-[#174C3A] dark:text-[#EDF2EE] shadow-xs'
                : 'text-[#54655D] dark:text-[#94A99E]'
            }`}
          >
            US EPA AQI
          </button>
          <button
            type="button"
            onClick={() => setPreferredScale('european_aqi')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              preferredScale === 'european_aqi'
                ? 'bg-white dark:bg-[#22362E] text-[#174C3A] dark:text-[#EDF2EE] shadow-xs'
                : 'text-[#54655D] dark:text-[#94A99E]'
            }`}
          >
            European AQI
          </button>
        </div>
      </section>

      {/* Search Bar & Use My Location */}
      <section className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <form onSubmit={handleSearch} className="flex-1 flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#6F8078] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search any city worldwide (e.g. Delhi, Beijing, London, Mexico City, Tokyo)..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm text-[#24312B] dark:text-[#EDF2EE] focus:outline-none focus:border-[#174C3A]"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="px-4 py-2.5 rounded-xl bg-[#174C3A] hover:bg-[#123D2E] text-white text-sm font-medium whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {searching ? 'Searching...' : 'Search'}
            </button>
          </form>

          <button
            type="button"
            onClick={() => setShowGeoPrompt((v) => !v)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#D4DDD4] dark:border-[#283B33] text-sm font-medium hover:bg-[#F2F5F0] dark:hover:bg-[#1C2C26] transition-colors whitespace-nowrap shrink-0"
          >
            <Compass className="w-4 h-4 text-[#174C3A] dark:text-[#A7C9AE]" />
            Use My Location
          </button>
        </div>

        {showGeoPrompt && (
          <div className="p-4 rounded-xl bg-[#F4F7F2] dark:bg-[#101A16] border border-[#DCE4DB] dark:border-[#263931] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs text-[#4C5D55] dark:text-[#A3B6AC] leading-relaxed">
              <p className="font-semibold text-[#24312B] dark:text-[#EDF2EE] mb-0.5">
                Location permission explanation
              </p>
              AirCare sends your coordinates exclusively to retrieve nearby air monitoring stations
              and weather. Your exact coordinates remain private.
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={geoBusy}
                onClick={handleUseBrowserLocation}
                className="px-3.5 py-2 rounded-lg bg-[#174C3A] text-white text-xs font-medium hover:bg-[#123D2E]"
              >
                {geoBusy ? 'Locating...' : 'Allow Once'}
              </button>
              <button
                type="button"
                onClick={() => setShowGeoPrompt(false)}
                className="px-3 py-2 rounded-lg text-xs text-[#5E6F67] hover:text-[#24312B] dark:hover:text-white"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {results.length > 0 && (
          <div className="border border-[#DCE3DB] dark:border-[#263931] rounded-xl divide-y divide-[#EAEFEA] dark:divide-[#20312A] overflow-hidden">
            {results.map((loc) => (
              <div
                key={loc.id}
                className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-[#F5F8F4] dark:hover:bg-[#1B2A24]"
              >
                <div>
                  <p className="text-sm font-medium">
                    {loc.name}
                    {loc.admin1 ? `, ${loc.admin1}` : ''}
                  </p>
                  <p className="text-xs text-[#607169] dark:text-[#90A69B] font-mono tabular-nums">
                    {loc.country} · {loc.lat.toFixed(3)}, {loc.lon.toFixed(3)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleChooseLocation(loc, true)}
                  className="px-3 py-1.5 rounded-lg bg-[#174C3A] text-white text-xs font-medium hover:bg-[#123D2E] whitespace-nowrap"
                >
                  Monitor City
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* OpenAQ Provider Status & Data Freshness Banner */}
      {airQuality && (
        <section className="p-4 rounded-2xl bg-[#F1F5EF] dark:bg-[#15221D] border border-[#D8E2D7] dark:border-[#243830] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Info className="w-4 h-4 text-[#174C3A] dark:text-[#A7C9AE] shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <p className="font-semibold text-[#24312B] dark:text-[#EDF2EE]">
                Active Provider: {airQuality.providerName} · Freshness:{' '}
                <span className="capitalize">{airQuality.dataFreshness}</span>
              </p>
              <p className="text-[#51625A] dark:text-[#9BB0A5] mt-0.5">
                {airQuality.openAqStatus.message}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => refreshAirQuality()}
            disabled={airQualityLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-[#1B2D26] border border-[#D4DDD4] dark:border-[#2A4037] text-xs font-medium whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${airQualityLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </section>
      )}

      {airQualityError && (
        <div className="p-4 rounded-xl bg-[#FCECEC] dark:bg-[#38181A] border border-[#E8BABA] dark:border-[#66262A] text-xs text-[#991B1B] dark:text-[#FCA5A5] flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{airQualityError}</span>
        </div>
      )}

      {/* Main Summary + Pollutant Cards */}
      {airQuality && (
        <section className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs text-[#607169] dark:text-[#91A69B] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  {airQuality.location.name}
                  {airQuality.location.country ? `, ${airQuality.location.country}` : ''}
                </p>
                <p className="font-mono text-xs text-[#6B7C73] dark:text-[#89A094] mt-1 tabular-nums">
                  {airQuality.location.lat.toFixed(4)}, {airQuality.location.lon.toFixed(4)}
                </p>
              </div>
              <span className="text-xs font-mono text-[#607169] dark:text-[#91A69B] tabular-nums">
                {formatRelativeTimestamp(airQuality.lastUpdated)}
              </span>
            </div>

            <div className={`p-5 rounded-xl border ${aqiBand.accentBgClass} ${aqiBand.borderClass}`}>
              <p className="text-xs font-medium text-[#4A5B53] dark:text-[#B4C6BC] mb-1">
                {airQuality.aqi.scaleLabel || 'No Official Index Reported'}
              </p>
              <div className="flex items-baseline gap-3 mb-2">
                <span className={`font-mono text-4xl font-semibold tabular-nums ${aqiBand.textColorClass}`}>
                  {airQuality.aqi.value !== null ? airQuality.aqi.value : '—'}
                </span>
                <span className={`text-sm font-semibold ${aqiBand.textColorClass}`}>
                  {airQuality.aqi.value !== null ? aqiBand.label : 'Raw Concentrations Only'}
                </span>
              </div>
              <p className="text-xs text-[#44554D] dark:text-[#B4C6BC] leading-relaxed">
                {airQuality.aqi.value !== null ? aqiBand.guidance : airQuality.aqi.note}
              </p>
            </div>

            <div className="space-y-2 text-xs text-[#54655D] dark:text-[#9BB0A5]">
              <div className="flex justify-between py-1.5 border-b border-[#EDF1EC] dark:border-[#1E2E27]">
                <span>Monitoring Station / Grid</span>
                <span className="font-medium text-[#24312B] dark:text-[#EDF2EE] text-right">
                  {airQuality.stationName || 'Unavailable'}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#EDF1EC] dark:border-[#1E2E27]">
                <span>AQI Scale Source</span>
                <span className="font-medium text-[#24312B] dark:text-[#EDF2EE]">
                  {airQuality.aqi.source || 'Not applicable'}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span>Attribution</span>
                <span className="text-right max-w-[220px]">{airQuality.providerAttribution}</span>
              </div>
            </div>
          </div>

          {/* Pollutant Comparison Bar Chart */}
          <div className="lg:col-span-7 bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-6">
            <div className="mb-4">
              <h2 className="text-base font-semibold">Measured Pollutants vs. WHO 2021 24h Guidelines</h2>
              <p className="text-xs text-[#5E6F67] dark:text-[#94A99E]">
                All concentrations shown in µg/m³. Unavailable sensors are excluded rather than zero-filled.
              </p>
            </div>

            {pollutantComparisonData.length === 0 ? (
              <div className="h-60 flex items-center justify-center text-xs text-[#64756D]">
                No pollutant concentrations are currently reported for this station.
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={pollutantComparisonData}
                    margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4EAE3" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64756D' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 12, fill: '#64756D' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #D6DFD6',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="Measured" fill="#174C3A" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="WHO 24h Guide" fill="#A7C9AE" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 7-Day Historical Trends */}
      <section className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-base font-semibold">7-Day Historical Concentration Trend</h2>
            <p className="text-xs text-[#5E6F67] dark:text-[#94A99E]">
              {historicalAirQuality?.providerName || 'Copernicus CAMS Daily Mean'} ·{' '}
              {historicalAirQuality?.note || 'Past 7 days daily mean'}
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F1F5EF] dark:bg-[#101A16] border border-[#DCE3DB] dark:border-[#24362E] self-start">
            {(['pm25', 'pm10', 'no2', 'o3'] as TrendMetric[]).map((metric) => (
              <button
                key={metric}
                type="button"
                onClick={() => setTrendMetric(metric)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  trendMetric === metric
                    ? 'bg-white dark:bg-[#22362E] text-[#174C3A] dark:text-[#EDF2EE] shadow-xs'
                    : 'text-[#54655D] dark:text-[#94A99E]'
                }`}
              >
                {metric.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {historicalLoading ? (
          <div className="h-64 rounded-xl bg-[#F3F6F1] dark:bg-[#1B2A24] animate-pulse" />
        ) : !historicalAirQuality?.available || historicalAirQuality.points.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#64756D]">
            Historical air quality series is unavailable for {activeLocation?.name || 'this location'}.
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={historicalAirQuality.points}
                margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="aqGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={trendLabels[trendMetric].color} stopOpacity={0.28} />
                    <stop offset="95%" stopColor={trendLabels[trendMetric].color} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4EAE3" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64756D' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64756D' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #D6DFD6',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey={trendMetric}
                  name={trendLabels[trendMetric].label}
                  stroke={trendLabels[trendMetric].color}
                  strokeWidth={2}
                  fill="url(#aqGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Nearby Ground Monitoring Stations & Provider Adapter Registry */}
      <section className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold">Nearby Monitoring Stations</h2>
            <Radio className="w-4 h-4 text-[#174C3A] dark:text-[#A7C9AE]" />
          </div>

          {airQuality && airQuality.nearbyStations.length > 0 ? (
            <div className="divide-y divide-[#EAEFEA] dark:divide-[#20312A]">
              {airQuality.nearbyStations.map((st) => (
                <div key={st.id} className="py-3.5 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium">{st.name}</p>
                    <p className="text-xs text-[#607169] dark:text-[#91A69B] mt-0.5">
                      {st.provider} · {st.parameters.join(', ').toUpperCase() || 'Sensors listed'}
                    </p>
                  </div>
                  <div className="text-right font-mono text-xs tabular-nums shrink-0">
                    <p className="font-medium">
                      {st.distanceKm !== null ? `${st.distanceKm} km` : '—'}
                    </p>
                    <p className={st.isStale ? 'text-[#A63A14] dark:text-[#F5A07D]' : 'text-[#607169]'}>
                      {st.isStale ? 'Stale' : formatRelativeTimestamp(st.lastUpdated)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-[#F6F8F4] dark:bg-[#101A16] border border-[#E2E9E1] dark:border-[#22342C] text-xs text-[#54655D] dark:text-[#9BB0A5] space-y-2 leading-relaxed">
              <p className="font-semibold text-[#24312B] dark:text-[#EDF2EE]">
                {airQuality?.openAqStatus.configured
                  ? 'No OpenAQ v3 ground monitors found within 25 km'
                  : 'OpenAQ API v3 Ground Stations (Optional Server Secret)'}
              </p>
              <p>
                {airQuality?.openAqStatus.configured
                  ? 'OpenAQ coverage varies by region. AirCare automatically displays live Copernicus CAMS atmospheric measurements until a ground monitor comes online nearby.'
                  : 'To pull direct reference-station sensors from OpenAQ API v3, register a free key at explore.openaq.org and configure OPENAQ_API_KEY in your server environment / Secrets panel. Meanwhile, real atmospheric data is live via Open-Meteo CAMS.'}
              </p>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-6">
          <h2 className="text-base font-semibold mb-1">Provider-Adapter Registry</h2>
          <p className="text-xs text-[#5E6F67] dark:text-[#94A99E] mb-4">
            Modular server-side architecture ready for country-specific official government feeds.
          </p>
          <div className="divide-y divide-[#EAEFEA] dark:divide-[#20312A] text-xs">
            {(airQuality?.availableProviders ?? []).map((prov) => (
              <div key={prov.id} className="py-3 flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-[#24312B] dark:text-[#EDF2EE]">{prov.name}</p>
                  <p className="text-[#607169] dark:text-[#91A69B] mt-0.5">{prov.note}</p>
                </div>
                <span className="font-mono capitalize text-[#174C3A] dark:text-[#A7C9AE] shrink-0">
                  {prov.status.replace('_', ' ')}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
