import { useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Wind,
} from 'lucide-react';
import { useAirCare } from '../../context/AirCareContext';
import { classifyAqi } from '../../lib/aqiUtils';
import { generateIndoorGuideApi } from '../../services/apiClient';
import { saveRecommendationItem } from '../../services/firestoreService';
import type {
  IndoorCategoryId,
  IndoorGuideAIResponse,
  IndoorRecommendationItem,
} from '../../types/aircare';

const INDOOR_HERO_IMAGE = '/src/assets/images/indoor_air_sanctuary_1795965789751.jpg';

const CATEGORIES: Array<{ id: IndoorCategoryId; label: string }> = [
  { id: 'ventilation', label: 'Ventilation' },
  { id: 'dust_management', label: 'Dust Management' },
  { id: 'cooking_pollution', label: 'Cooking Pollution' },
  { id: 'air_filtration', label: 'Air Filtration' },
  { id: 'household_habits', label: 'Household Habits' },
];

const EVIDENCE_BASED_BASELINE: IndoorRecommendationItem[] = [
  {
    id: 'base_vent',
    category: 'ventilation',
    title: 'Time Cross-Ventilation to Outdoor PM2.5 Windows',
    guidance:
      'Open opposite windows for 10–15 minutes only when outdoor air quality is Good or Fair. During winter smog episodes or evening rush hour, keep exterior windows closed and seal obvious door gaps.',
    whyItMatters:
      'Unfiltered outdoor smog infiltrates rapidly indoors, while controlled ventilation during cleaner afternoon windows flushes stale indoor CO2 and VOCs.',
    budgetTip: 'Use low-cost silicone weather-stripping tape around leaky balcony or entrance doors.',
  },
  {
    id: 'base_dust',
    category: 'dust_management',
    title: 'Replace Dry Sweeping with Damp Mopping & Microfiber Wiping',
    guidance:
      'Clean floors and high-touch horizontal surfaces with a damp mop or damp microfiber cloth. If using a vacuum cleaner, choose a sealed HEPA-filtered canister or upright unit rather than an unsealed bag.',
    whyItMatters:
      'Dry brooms and feather dusters resuspend settled coarse (PM10) and fine (PM2.5) dust directly back into the breathing zone.',
    budgetTip: 'Washable microfiber cloths and a standard water-dampened mop cost very little and capture far more dust than dry brooms.',
  },
  {
    id: 'base_cook',
    category: 'cooking_pollution',
    title: 'Capture Cooking Fumes at the Source',
    guidance:
      'Turn on a vented kitchen exhaust hood or window exhaust fan before lighting the stove, keep lids on simmering pots, and cook on rear burners closer to the hood intake. Minimize high-heat charring and oil smoke.',
    whyItMatters:
      'Gas burners and high-temperature frying generate sharp indoor spikes of NO2 and ultrafine PM2.5 that can exceed severe outdoor smog levels in minutes.',
    budgetTip: 'If you lack a ducted hood, position a simple window fan blowing outward in the kitchen while cooking and close interior doors to bedrooms.',
  },
  {
    id: 'base_filter',
    category: 'air_filtration',
    title: 'Size True HEPA Filtration by Room CADR & Maintain Filters',
    guidance:
      'Choose a mechanical True HEPA (H13) purifier sized to your room area using Clean Air Delivery Rate (CADR) to achieve 4–5 air changes per hour. Vacuum pre-filters monthly and replace HEPA cartridges per manufacturer intervals (typically 6–12 months depending on smog load).',
    whyItMatters:
      'Mechanical HEPA media physically traps over 99.9% of fine airborne particles without generating harmful chemical byproducts.',
    budgetTip:
      'On a tight budget, a DIY Corsi-Rosenthal box built with a box fan and taped MERV-13 HVAC filters delivers high particle CADR at a fraction of commercial purifier prices.',
    cautionNote:
      'Never use ozone generators or uncertified ionizers, and do not rely on ordinary houseplants as a substitute for mechanical air filtration.',
  },
  {
    id: 'base_habits',
    category: 'household_habits',
    title: 'Eliminate Unnecessary Indoor Combustion Sources',
    guidance:
      'Maintain a strictly smoke-free indoor home, avoid burning indoor incense sticks, mosquito coils, or paraffin candles during smoggy days, and inspect AC/HVAC intake filters regularly.',
    whyItMatters:
      'Even a single incense stick or indoor cigarette can raise bedroom PM2.5 well above WHO 24-hour guidelines for hours.',
    budgetTip: 'Switch from mosquito coils to window mesh screens and electric liquid-free bed nets.',
  },
];

export function IndoorAirGuideView() {
  const { user, profile, airQuality, savedRecommendations, addToast } = useAirCare();

  const [selectedCategory, setSelectedCategory] = useState<'all' | IndoorCategoryId>('all');
  const [roomAreaSqm, setRoomAreaSqm] = useState<number>(20);
  const [hasAirPurifier, setHasAirPurifier] = useState<boolean>(false);
  const [hasKitchenExhaust, setHasKitchenExhaust] = useState<boolean>(true);
  const [budgetFocus, setBudgetFocus] = useState<boolean>(true);
  const [loadingAI, setLoadingAI] = useState(false);
  const [aiGuide, setAiGuide] = useState<IndoorGuideAIResponse | null>(null);
  const [heroImgError, setHeroImgError] = useState(false);

  const aqiBand = classifyAqi(airQuality?.aqi.value ?? null, airQuality?.aqi.scale ?? null);

  // Transparent CADR sizing math for 2.6m ceiling height and 4.8 Air Changes Per Hour (ACH)
  const cadrEstimate = useMemo(() => {
    const safeArea = Math.max(5, Math.min(250, roomAreaSqm || 20));
    const roomVolumeM3 = safeArea * 2.6;
    const targetM3h = Math.round(roomVolumeM3 * 4.8);
    const targetCfm = Math.round(targetM3h / 1.699);
    return { roomVolumeM3: Math.round(roomVolumeM3), targetM3h, targetCfm };
  }, [roomAreaSqm]);

  const activeItems = useMemo(() => {
    const list = aiGuide?.recommendations?.length ? aiGuide.recommendations : EVIDENCE_BASED_BASELINE;
    if (selectedCategory === 'all') return list;
    return list.filter((i) => i.category === selectedCategory);
  }, [aiGuide, selectedCategory]);

  const savedTitles = useMemo(
    () => new Set(savedRecommendations.map((r) => r.title.toLowerCase())),
    [savedRecommendations]
  );

  const handleGeneratePersonalized = async () => {
    if (!profile) return;
    setLoadingAI(true);
    try {
      const resp = await generateIndoorGuideApi({
        profile,
        airQuality,
        roomAreaSqm,
        hasAirPurifier,
        hasKitchenExhaust,
        budgetFocus,
      });
      setAiGuide(resp);
      addToast('Indoor Air Guide personalized', 'success');
    } catch (err) {
      addToast(
        'Could not personalize guide',
        'error',
        err instanceof Error ? err.message : 'Please try again.'
      );
    } finally {
      setLoadingAI(false);
    }
  };

  const handleSaveTip = async (item: IndoorRecommendationItem) => {
    if (!user) return;
    try {
      await saveRecommendationItem(user.uid, {
        title: item.title,
        description: `${item.guidance} Budget tip: ${item.budgetTip}`,
        category: `Indoor · ${item.category.replace('_', ' ')}`,
      });
      addToast('Saved to your recommendations', 'success');
    } catch {
      addToast('Could not save item', 'error');
    }
  };

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-[#DCE3DB] dark:border-[#24362E] min-h-[220px]">
        {!heroImgError ? (
          <img
            src={INDOOR_HERO_IMAGE}
            alt="Sunlit modern living room with natural wood and quiet HEPA air filtration"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgError(true)}
            className="w-full h-60 sm:h-64 object-cover"
          />
        ) : (
          <div className="w-full h-60 sm:h-64 bg-gradient-to-r from-[#174C3A] to-[#295E4A]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0D231B]/90 via-[#0D231B]/50 to-transparent" />
        <div className="absolute inset-0 p-6 sm:p-8 flex flex-col justify-end text-white">
          <p className="text-xs font-medium text-[#D7E8A8] mb-1">
            Indoor Air Quality Guide · {profile?.homeType?.replace('_', ' ') || 'Home Sanctuary'}
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight max-w-2xl">
            Build a cleaner, low-particulate indoor refuge
          </h1>
          <p className="text-xs sm:text-sm text-white/85 mt-2 max-w-2xl leading-relaxed">
            {airQuality?.aqi.value !== null && airQuality?.aqi.value !== undefined
              ? aqiBand.outdoorSafe
                ? `Current outdoor air (${airQuality.aqi.scale === 'european_aqi' ? 'EAQI' : 'US AQI'} ${airQuality.aqi.value}) supports brief natural cross-ventilation.`
                : `Current outdoor air (${airQuality.aqi.scale === 'european_aqi' ? 'EAQI' : 'US AQI'} ${airQuality.aqi.value} — ${aqiBand.label}) favors keeping windows closed and filtering indoor air.`
              : 'Evidence-based guidance for ventilation, dust control, cooking exhaust, HEPA filtration, and smoke-free habits.'}
          </p>
        </div>
      </section>

      {/* Household Customizer + Live CADR Sizing Calculator */}
      <section className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold">Personalize for Your Home</h2>
            <p className="text-xs text-[#5D6E66] dark:text-[#94A99E] mt-0.5">
              Combines your cooking fuel ({profile?.cookingFuel?.replace(/_/g, ' ') || 'unspecified'}),
              household size ({profile?.householdSize ?? 1}), and current outdoor PM2.5.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="indoor-area"
                className="block text-xs font-medium text-[#46574F] dark:text-[#A9BCB2] mb-1.5"
              >
                Primary Room Size (m²)
              </label>
              <input
                id="indoor-area"
                type="number"
                min={5}
                max={250}
                value={roomAreaSqm}
                onChange={(e) => setRoomAreaSqm(Math.max(5, Math.min(250, Number(e.target.value) || 5)))}
                className="w-full px-3.5 py-2 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm font-mono tabular-nums"
              />
            </div>

            <div className="space-y-2.5 pt-1 text-xs">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasAirPurifier}
                  onChange={(e) => setHasAirPurifier(e.target.checked)}
                  className="rounded accent-[#174C3A]"
                />
                <span>I already have a HEPA air purifier</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasKitchenExhaust}
                  onChange={(e) => setHasKitchenExhaust(e.target.checked)}
                  className="rounded accent-[#174C3A]"
                />
                <span>Kitchen has vented exhaust hood / fan</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={budgetFocus}
                  onChange={(e) => setBudgetFocus(e.target.checked)}
                  className="rounded accent-[#174C3A]"
                />
                <span>Prioritize budget-conscious &amp; zero-cost steps</span>
              </label>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGeneratePersonalized}
            disabled={loadingAI}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#174C3A] hover:bg-[#123D2E] text-white text-xs font-medium transition-colors disabled:opacity-60"
          >
            {loadingAI ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            {loadingAI ? 'Personalizing Home Plan...' : 'Generate Personalized Indoor Plan'}
          </button>
        </div>

        {/* Transparent CADR Calculator */}
        <div className="lg:col-span-5 bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold">HEPA CADR Sizing Estimate</h2>
              <Wind className="w-4 h-4 text-[#174C3A] dark:text-[#A7C9AE]" />
            </div>
            <p className="text-xs text-[#5D6E66] dark:text-[#94A99E] leading-relaxed mb-4">
              Based on {roomAreaSqm} m² floor area × 2.6 m ceiling ({cadrEstimate.roomVolumeM3} m³
              volume) targeting 4.8 air changes per hour (ACH) per AHAM recommendations:
            </p>
            <div className="grid grid-cols-2 gap-4 py-4 border-y border-[#EAEFEA] dark:border-[#20312A]">
              <div>
                <p className="text-xs text-[#607169] dark:text-[#91A69B]">Target Smoke CADR</p>
                <p className="font-mono text-2xl font-semibold tabular-nums text-[#174C3A] dark:text-[#D7E8A8]">
                  {cadrEstimate.targetM3h}{' '}
                  <span className="text-xs font-normal text-[#607169]">m³/h</span>
                </p>
              </div>
              <div>
                <p className="text-xs text-[#607169] dark:text-[#91A69B]">Equivalent CFM</p>
                <p className="font-mono text-2xl font-semibold tabular-nums">
                  {cadrEstimate.targetCfm}{' '}
                  <span className="text-xs font-normal text-[#607169]">CFM</span>
                </p>
              </div>
            </div>
          </div>
          <p className="text-[11px] text-[#64756D] dark:text-[#8BA095] mt-3 leading-relaxed">
            Running a higher-CADR purifier on medium/low speed cleans air effectively while keeping
            bedroom noise low.
          </p>
        </div>
      </section>

      {/* Evidence-Based Science Guardrail */}
      <section className="p-4 rounded-2xl bg-[#FDF6EB] dark:bg-[#2F2414] border border-[#EBD6B1] dark:border-[#594322] flex items-start gap-3 text-xs text-[#7C4C08] dark:text-[#F4CE88] leading-relaxed">
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold">Indoor Air Science Safeguards:</span> Never use ozone
          generators or ozone-emitting ionizers indoors — ozone irritates lung tissue and reacts
          with household chemicals to form secondary particles. Additionally, while houseplants add
          biophilic comfort, peer-reviewed chamber studies confirm ordinary houseplants cannot
          replace mechanical HEPA filtration for removing PM2.5 smoke or urban smog.
        </div>
      </section>

      {aiGuide && (
        <section className="p-5 rounded-2xl bg-[#EFF5EE] dark:bg-[#16251F] border border-[#D4E2D4] dark:border-[#243B32] space-y-1.5">
          <p className="text-xs font-semibold text-[#174C3A] dark:text-[#A7C9AE]">
            AI-Personalized Assessment
          </p>
          <p className="text-sm text-[#24312B] dark:text-[#E5EEE8] leading-relaxed">
            {aiGuide.summary}
          </p>
          <p className="text-xs text-[#54655D] dark:text-[#9BB0A5]">{aiGuide.outdoorContextNote}</p>
        </section>
      )}

      {/* Category Filter Bar */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#EAEFE9] dark:bg-[#172520] border border-[#DCE3DB] dark:border-[#24362E] w-fit">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              selectedCategory === 'all'
                ? 'bg-white dark:bg-[#22362E] text-[#174C3A] dark:text-[#EDF2EE] shadow-xs'
                : 'text-[#54655D] dark:text-[#94A99E]'
            }`}
          >
            All Categories
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                selectedCategory === cat.id
                  ? 'bg-white dark:bg-[#22362E] text-[#174C3A] dark:text-[#EDF2EE] shadow-xs'
                  : 'text-[#54655D] dark:text-[#94A99E]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Recommendations Grid */}
        <div className="grid md:grid-cols-2 gap-4">
          {activeItems.map((item) => {
            const isSaved = savedTitles.has(item.title.toLowerCase());
            const categoryLabel =
              CATEGORIES.find((c) => c.id === item.category)?.label || item.category;

            return (
              <article
                key={item.id}
                className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#607169] dark:text-[#91A69B]">
                    <span>{categoryLabel}</span>
                    <button
                      type="button"
                      disabled={isSaved}
                      onClick={() => handleSaveTip(item)}
                      className="inline-flex items-center gap-1 font-medium text-[#174C3A] dark:text-[#A7C9AE] hover:underline disabled:opacity-60"
                    >
                      {isSaved ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                      {isSaved ? 'Saved' : 'Save'}
                    </button>
                  </div>
                  <h3 className="text-base font-semibold">{item.title}</h3>
                  <p className="text-xs text-[#46574F] dark:text-[#A7BAB0] leading-relaxed">
                    {item.guidance}
                  </p>
                  <p className="text-xs text-[#5E6F67] dark:text-[#90A69B] leading-relaxed">
                    <span className="font-medium text-[#24312B] dark:text-[#DCE6E0]">Why it matters:</span>{' '}
                    {item.whyItMatters}
                  </p>
                  <p className="text-xs text-[#174C3A] dark:text-[#D7E8A8] leading-relaxed">
                    <span className="font-semibold">Budget-conscious tip:</span> {item.budgetTip}
                  </p>
                  {item.cautionNote && (
                    <p className="text-xs text-[#A63A14] dark:text-[#F5A07D] leading-relaxed">
                      {item.cautionNote}
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
