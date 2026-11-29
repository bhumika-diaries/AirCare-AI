import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Check,
  Scale,
  Search,
  Trash2,
} from 'lucide-react';
import { useAirCare } from '../../context/AirCareContext';
import {
  removeSavedRecommendation,
  saveRecommendationItem,
} from '../../services/firestoreService';

type AltCategory =
  | 'All'
  | 'Transportation'
  | 'Household Energy'
  | 'Shopping'
  | 'Waste Reduction'
  | 'Food Habits'
  | 'Community Activities';

interface AlternativeEntry {
  id: string;
  category: Exclude<AltCategory, 'All'>;
  currentHabit: string;
  suggestedAlternative: string;
  whyBetter: string;
  estimatedBenefit: string;
  difficulty: 'Easy' | 'Moderate' | 'Committed';
  costCategory: 'Saves Money' | 'Zero Cost' | 'Low Cost' | 'Moderate Upfront';
}

const COMPARISON_CARDS = [
  {
    id: 'cmp_transit',
    title: 'Private Petrol Vehicle vs. Public Transport',
    current: 'Solo petrol car commute (~171 g CO₂e/km average; tailpipe NO₂ and brake/tire particulate emissions).',
    alternative: 'Metro, urban bus, or commuter rail (~68 g CO₂e/km blended urban average per passenger).',
    note: 'Modeled range from UK DESNZ/DEFRA 2024 factors. Actual savings depend on vehicle efficiency, local transit occupancy, and electric vs. diesel fleet share.',
  },
  {
    id: 'cmp_reusable',
    title: 'Single-Use Disposables vs. Reusable Essentials',
    current: 'Daily disposable plastic bottles, lined coffee cups, and single-use carry bags.',
    alternative: 'Refillable steel flask, insulated mug, and foldable cloth shopping tote reused 30+ times.',
    note: 'Typical lifecycle estimate of ~40–85 g CO₂e avoided per item once reused past break-even (US EPA WARM v16 / UNEP meta-analyses). Exact savings depend on washing temperature.',
  },
  {
    id: 'cmp_errands',
    title: 'Separate Short Drives vs. Combined Errands',
    current: 'Three separate 4 km local car errands with cold engine starts.',
    alternative: 'Chaining stops into one planned 7 km loop or walking/cycling for nearby stops on clean-air days.',
    note: 'Avoids extra kilometers (~171 g CO₂e/km avoided baseline) and reduces cold-start tailpipe VOC and PM emissions, which are highest during the first few minutes of engine warm-up.',
  },
];

const ALTERNATIVES_LIBRARY: AlternativeEntry[] = [
  {
    id: 'alt_1',
    category: 'Transportation',
    currentHabit: 'Solo daily car or motorbike commute along congested arterial roads',
    suggestedAlternative: 'Shift 2–3 days/week to metro, bus rapid transit, or a verified carpool',
    whyBetter:
      'Cuts tailpipe NO₂ and fine particulate output per passenger-kilometer and eases peak-hour street congestion.',
    estimatedBenefit:
      'Modeled estimate: ~0.085–0.103 kg CO₂e avoided per km shifted (UK DEFRA 2024 passenger-km averages).',
    difficulty: 'Moderate',
    costCategory: 'Saves Money',
  },
  {
    id: 'alt_2',
    category: 'Transportation',
    currentHabit: 'Leaving the engine idling while waiting at school gates or traffic stops > 60 seconds',
    suggestedAlternative: 'Turn off the engine during stationary waits longer than 30–60 seconds',
    whyBetter:
      'Eliminates concentrated exhaust plumes directly beside pedestrians, children, and residential windows.',
    estimatedBenefit:
      'Qualitative local air protection plus modest fuel savings (~0.5–1.0 L/hour of idling avoided depending on engine size).',
    difficulty: 'Easy',
    costCategory: 'Saves Money',
  },
  {
    id: 'alt_3',
    category: 'Household Energy',
    currentHabit: 'Running air conditioners at 20°C or space heaters continuously in empty rooms',
    suggestedAlternative: 'Set cooling to 24–26°C with ceiling fans, seal window drafts, and heat only occupied rooms',
    whyBetter:
      'Lowers peak grid electricity demand, which in many cities reduces coal or gas power plant SO₂, NOₓ, and PM emissions.',
    estimatedBenefit:
      'Modeled estimate: ~0.445 kg CO₂e avoided per kWh saved (IEA 2024 global grid average; varies substantially by local grid mix).',
    difficulty: 'Easy',
    costCategory: 'Saves Money',
  },
  {
    id: 'alt_4',
    category: 'Household Energy',
    currentHabit: 'Leaving desktop monitors, chargers, and entertainment boxes powered on overnight',
    suggestedAlternative: 'Group electronics on switched power strips and enable aggressive sleep timers',
    whyBetter: 'Reduces continuous baseload standby electricity waste every night with zero comfort loss.',
    estimatedBenefit: 'Typically trims 3–8% of household plug-load electricity depending on device count.',
    difficulty: 'Easy',
    costCategory: 'Zero Cost',
  },
  {
    id: 'alt_5',
    category: 'Shopping',
    currentHabit: 'Multiple next-day single-item online deliveries each week',
    suggestedAlternative: 'Consolidate orders into one weekly shipment or choose local neighborhood pickup points',
    whyBetter:
      'Reduces urban diesel delivery van mileage and stop-start curbside idling in residential streets.',
    estimatedBenefit: 'Qualitative urban freight emission reduction; exact CO₂e varies by carrier route density.',
    difficulty: 'Easy',
    costCategory: 'Zero Cost',
  },
  {
    id: 'alt_6',
    category: 'Shopping',
    currentHabit: 'Purchasing heavily wrapped single-serve snacks and bottled beverages',
    suggestedAlternative: 'Buy family-size dry staples in bulk and carry a refillable bottle',
    whyBetter: 'Prevents unnecessary plastic manufacturing and lowers municipal waste collection volumes.',
    estimatedBenefit: 'Modeled estimate: ~0.065 kg CO₂e per single-use container avoided (conservative LCA blend).',
    difficulty: 'Easy',
    costCategory: 'Saves Money',
  },
  {
    id: 'alt_7',
    category: 'Waste Reduction',
    currentHabit: 'Disposing food scraps in mixed landfill trash or burning dry garden leaves',
    suggestedAlternative: 'Compost kitchen peels and mulch fallen leaves rather than ever burning yard waste',
    whyBetter:
      'Open leaf/waste burning is a severe local PM2.5 hazard, and landfilling organics generates methane.',
    estimatedBenefit:
      'Modeled estimate: ~0.58 kg CO₂e avoided per kg organic waste diverted from standard landfill (US EPA WARM v16).',
    difficulty: 'Moderate',
    costCategory: 'Low Cost',
  },
  {
    id: 'alt_8',
    category: 'Waste Reduction',
    currentHabit: 'Discarding slightly worn clothes or small household appliances immediately',
    suggestedAlternative: 'Repair, mend, or donate usable goods through neighborhood repair cafes or swaps',
    whyBetter: 'Extends product lifespan and avoids upstream industrial manufacturing pollution.',
    estimatedBenefit: 'Substantial qualitative embodied-emissions avoidance; varies widely by material type.',
    difficulty: 'Moderate',
    costCategory: 'Saves Money',
  },
  {
    id: 'alt_9',
    category: 'Food Habits',
    currentHabit: 'Frequent high-emission meals and discarding unconsumed leftovers at week end',
    suggestedAlternative: 'Plan 2–3 plant-forward meals per week and cook with lids/pressure cookers to cut stove run-time',
    whyBetter:
      'Reduces agricultural methane/land-use footprints while also lowering indoor kitchen NO₂ and PM2.5 from shorter stove combustion.',
    estimatedBenefit:
      'Qualitative food-footprint & indoor combustion reduction (exact savings depend on substituted ingredients and stove fuel).',
    difficulty: 'Easy',
    costCategory: 'Saves Money',
  },
  {
    id: 'alt_10',
    category: 'Community Activities',
    currentHabit: 'Tackling winter smog or urban waste solely as an isolated household',
    suggestedAlternative: 'Join or organize a car-free school drop-off zone, neighborhood tree-care walk, or no-burning pledge',
    whyBetter:
      'Community coordination multiplies local emission reductions around schools, transit stops, and residential blocks.',
    estimatedBenefit: 'Collective local air-quality awareness and neighborhood exposure reduction.',
    difficulty: 'Committed',
    costCategory: 'Zero Cost',
  },
];

const CATEGORY_TABS: AltCategory[] = [
  'All',
  'Transportation',
  'Household Energy',
  'Shopping',
  'Waste Reduction',
  'Food Habits',
  'Community Activities',
];

export function SustainableAlternativesView() {
  const { user, savedRecommendations, setActiveSection, addToast } = useAirCare();
  const [category, setCategory] = useState<AltCategory>('All');
  const [search, setSearch] = useState('');
  const [showSavedOnly, setShowSavedOnly] = useState(false);

  const savedTitles = useMemo(
    () => new Set(savedRecommendations.map((r) => r.title.toLowerCase())),
    [savedRecommendations]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ALTERNATIVES_LIBRARY.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.currentHabit.toLowerCase().includes(q) ||
        item.suggestedAlternative.toLowerCase().includes(q) ||
        item.whyBetter.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [category, search]);

  const handleSave = async (item: AlternativeEntry) => {
    if (!user) return;
    try {
      await saveRecommendationItem(user.uid, {
        title: item.suggestedAlternative,
        description: `${item.whyBetter} ${item.estimatedBenefit}`,
        category: item.category,
      });
      addToast('Saved to your library', 'success');
    } catch {
      addToast('Could not save alternative', 'error');
    }
  };

  const handleRemoveSaved = async (recId: string) => {
    if (!user) return;
    try {
      await removeSavedRecommendation(user.uid, recId);
      addToast('Removed from saved recommendations', 'info');
    } catch {
      addToast('Could not remove item', 'error');
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E1E7E0] dark:border-[#20312A]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
            Sustainable Alternatives
          </h1>
          <p className="text-sm text-[#5A6B63] dark:text-[#96ABA0] mt-1">
            Practical everyday habit swaps with transparent, non-exaggerated environmental benefits.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EAEFE9] dark:bg-[#172520] border border-[#DCE3DB] dark:border-[#24362E] self-start">
          <button
            type="button"
            onClick={() => setShowSavedOnly(false)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
              !showSavedOnly
                ? 'bg-white dark:bg-[#22362E] text-[#174C3A] dark:text-[#EDF2EE] shadow-xs'
                : 'text-[#54655D] dark:text-[#94A99E]'
            }`}
          >
            Library ({ALTERNATIVES_LIBRARY.length})
          </button>
          <button
            type="button"
            onClick={() => setShowSavedOnly(true)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
              showSavedOnly
                ? 'bg-white dark:bg-[#22362E] text-[#174C3A] dark:text-[#EDF2EE] shadow-xs'
                : 'text-[#54655D] dark:text-[#94A99E]'
            }`}
          >
            Saved ({savedRecommendations.length})
          </button>
        </div>
      </section>

      {showSavedOnly ? (
        <section className="space-y-4">
          {savedRecommendations.length === 0 ? (
            <div className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-10 text-center">
              <p className="text-sm font-medium">No saved recommendations yet</p>
              <p className="text-xs text-[#607169] dark:text-[#90A69B] mt-1 mb-4">
                Bookmark items from Overview, Indoor Air Guide, or Sustainable Alternatives to keep
                your personal checklist here.
              </p>
              <button
                type="button"
                onClick={() => setShowSavedOnly(false)}
                className="px-4 py-2 rounded-xl bg-[#174C3A] text-white text-xs font-medium"
              >
                Browse Alternatives
              </button>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {savedRecommendations.map((rec) => (
                <article
                  key={rec.id}
                  className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-5 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-[#607169] dark:text-[#91A69B] mb-2">
                      <span>{rec.category}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveSaved(rec.id)}
                        className="inline-flex items-center gap-1 text-[#991B1B] dark:text-[#FCA5A5] hover:underline"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    </div>
                    <h3 className="text-base font-semibold mb-1.5">{rec.title}</h3>
                    <p className="text-xs text-[#4C5D55] dark:text-[#A4B7AD] leading-relaxed">
                      {rec.description}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : (
        <>
          {/* Side-by-Side Comparison Cards */}
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <Scale className="w-4 h-4 text-[#174C3A] dark:text-[#A7C9AE]" />
              <h2 className="text-base font-semibold">Everyday Habit Comparisons</h2>
            </div>
            <div className="grid lg:grid-cols-3 gap-4">
              {COMPARISON_CARDS.map((card) => (
                <article
                  key={card.id}
                  className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold">{card.title}</h3>
                    <div className="space-y-2.5 text-xs">
                      <div className="p-3 rounded-xl bg-[#F8F6F2] dark:bg-[#1A1F1D] border border-[#E7E3DC] dark:border-[#2A3330]">
                        <p className="font-semibold text-[#7C4C08] dark:text-[#E8BC72] mb-0.5">
                          Conventional Habit
                        </p>
                        <p className="text-[#4F5F57] dark:text-[#A3B6AC] leading-relaxed">
                          {card.current}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-[#EDF5EE] dark:bg-[#152A21] border border-[#CBE0CE] dark:border-[#24493A]">
                        <p className="font-semibold text-[#174C3A] dark:text-[#D7E8A8] mb-0.5">
                          Cleaner Alternative
                        </p>
                        <p className="text-[#35463E] dark:text-[#CFE0D6] leading-relaxed">
                          {card.alternative}
                        </p>
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#607169] dark:text-[#8CA196] leading-relaxed">
                    {card.note}
                  </p>
                </article>
              ))}
            </div>
          </section>

          {/* Filter & Search Bar */}
          <section className="space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EAEFE9] dark:bg-[#172520] border border-[#DCE3DB] dark:border-[#24362E]">
                {CATEGORY_TABS.map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setCategory(tab)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                      category === tab
                        ? 'bg-white dark:bg-[#22362E] text-[#174C3A] dark:text-[#EDF2EE] shadow-xs'
                        : 'text-[#54655D] dark:text-[#94A99E]'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <div className="relative w-full lg:w-72">
                <Search className="w-4 h-4 text-[#6F8078] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter alternatives..."
                  className="w-full pl-9 pr-4 py-2 rounded-xl bg-white dark:bg-[#15201C] border border-[#D4DDD4] dark:border-[#283B33] text-xs"
                />
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-8 text-center text-xs text-[#607169]">
                No alternatives matched &ldquo;{search}&rdquo;. Try clearing your filter.
              </div>
            ) : (
              <div className="grid md:grid-cols-2 gap-4">
                {filtered.map((item) => {
                  const isSaved = savedTitles.has(item.suggestedAlternative.toLowerCase());
                  return (
                    <article
                      key={item.id}
                      className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-6 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#607169] dark:text-[#91A69B]">
                          <span>
                            {item.category} · {item.difficulty} · {item.costCategory}
                          </span>
                          <button
                            type="button"
                            disabled={isSaved}
                            onClick={() => handleSave(item)}
                            className="inline-flex items-center gap-1 font-medium text-[#174C3A] dark:text-[#A7C9AE] hover:underline disabled:opacity-60"
                          >
                            {isSaved ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                            {isSaved ? 'Saved' : 'Save'}
                          </button>
                        </div>

                        <p className="text-xs text-[#6D7E76] dark:text-[#8DA297]">
                          Instead of: {item.currentHabit}
                        </p>
                        <h3 className="text-base font-semibold text-[#24312B] dark:text-[#EDF2EE]">
                          {item.suggestedAlternative}
                        </h3>
                        <p className="text-xs text-[#4A5B53] dark:text-[#A5B8AE] leading-relaxed">
                          {item.whyBetter}
                        </p>
                        <p className="text-xs text-[#174C3A] dark:text-[#D7E8A8] leading-relaxed">
                          <span className="font-semibold">Environmental benefit:</span>{' '}
                          {item.estimatedBenefit}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-[#EAEFEA] dark:border-[#20312A] flex justify-end">
                        <button
                          type="button"
                          onClick={() => setActiveSection('impact')}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#174C3A] dark:text-[#A7C9AE] hover:underline"
                        >
                          Log in Impact Tracker
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
