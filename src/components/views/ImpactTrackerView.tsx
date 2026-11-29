import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calculator,
  CheckCircle2,
  Info,
  Plus,
  Trash2,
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
import { EMISSION_FACTORS } from '../../lib/emissionFactors';
import { calculateEnvironmentalImpactApi } from '../../services/apiClient';
import {
  deleteSustainableActivity,
  logSustainableActivity,
} from '../../services/firestoreService';
import type {
  ActivityType,
  ImpactCalculationResult,
  SustainableActivityRecord,
} from '../../types/aircare';
import { ConfirmDialog } from '../ui/ConfirmDialog';

const ACTIVITY_TYPES: ActivityType[] = [
  'public_transport',
  'shared_journey',
  'combined_errands',
  'reusable_products',
  'energy_saving',
  'waste_reduction',
];

export function ImpactTrackerView() {
  const { user, activities, impactRecords, addToast } = useAirCare();

  const todayIso = new Date().toISOString().slice(0, 10);
  const [activityType, setActivityType] = useState<ActivityType>('public_transport');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(todayIso);
  const [quantity, setQuantity] = useState<string>(
    String(EMISSION_FACTORS.public_transport.defaultQuantity)
  );
  const [preview, setPreview] = useState<ImpactCalculationResult | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [range, setRange] = useState<'weekly' | 'monthly'>('weekly');
  const [activityToDelete, setActivityToDelete] = useState<SustainableActivityRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const activeFactor = EMISSION_FACTORS[activityType];

  // Query server calculation function live whenever type or quantity changes
  useEffect(() => {
    const qtyNum = quantity.trim() === '' ? 0 : Number(quantity);
    let cancelled = false;
    setPreviewLoading(true);
    const timer = window.setTimeout(() => {
      calculateEnvironmentalImpactApi({
        activityType,
        quantity: Number.isFinite(qtyNum) ? qtyNum : 0,
        description: description.trim() || activeFactor.label,
      })
        .then((res) => {
          if (!cancelled) setPreview(res);
        })
        .catch(() => {
          if (!cancelled) setPreview(null);
        })
        .finally(() => {
          if (!cancelled) setPreviewLoading(false);
        });
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activityType, quantity, description, activeFactor.label]);

  const handleTypeChange = (nextType: ActivityType) => {
    setActivityType(nextType);
    setQuantity(String(EMISSION_FACTORS[nextType].defaultQuantity));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (description.trim().length < 3) {
      addToast('Please describe the sustainable action (at least 3 characters).', 'error');
      return;
    }

    const qtyNum = quantity.trim() === '' ? 0 : Number(quantity);
    if (!Number.isFinite(qtyNum) || qtyNum < 0) {
      addToast('Enter a valid non-negative numeric quantity.', 'error');
      return;
    }

    setSaving(true);
    try {
      const calc = await calculateEnvironmentalImpactApi({
        activityType,
        quantity: qtyNum,
        description: description.trim(),
      });

      await logSustainableActivity(user.uid, {
        activityType,
        description: description.trim(),
        date,
        quantity: calc.quantity,
        unit: calc.unit,
        impactEstimate: calc.estimatedCO2eKg,
        verified: calc.verified,
        calculationAssumptions: `${calc.formula}. ${calc.assumptions}`,
        sourceReference: calc.sourceReference,
      });

      setDescription('');
      addToast(
        calc.verified ? 'Action logged & impact recorded' : 'Action logged (unverified estimate)',
        calc.verified ? 'success' : 'info',
        calc.verified
          ? `Estimated ${calc.estimatedCO2eKg} kg CO₂e avoided.`
          : calc.verificationNote
      );
    } catch (err) {
      addToast(
        'Could not log activity',
        'error',
        err instanceof Error ? err.message : 'Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!user || !activityToDelete) return;
    setDeleting(true);
    try {
      await deleteSustainableActivity(user.uid, activityToDelete);
      setActivityToDelete(null);
      addToast('Activity removed', 'info');
    } catch {
      addToast('Failed to remove activity', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const stats = useMemo(() => {
    const verifiedCount = activities.filter((a) => a.verified).length;
    const totalCo2e = impactRecords.reduce((s, r) => s + (r.totalEstimatedCO2eAvoided ?? 0), 0);
    const transportCo2e = impactRecords.reduce((s, r) => s + (r.transportEmissionsEstimate ?? 0), 0);
    const energyCo2e = impactRecords.reduce((s, r) => s + (r.energySavingsEstimate ?? 0), 0);
    const wasteCo2e = impactRecords.reduce((s, r) => s + (r.wasteSavingsEstimate ?? 0), 0);

    const transportActions = activities.filter(
      (a) =>
        a.activityType === 'public_transport' ||
        a.activityType === 'shared_journey' ||
        a.activityType === 'combined_errands'
    ).length;

    const uniqueCategories = new Set(activities.map((a) => a.activityType)).size;

    // Weekly (7 days) or Monthly (30 days) series strictly from saved impactRecords
    const daysBack = range === 'weekly' ? 7 : 30;
    const series: Array<{ label: string; co2e: number; actions: number }> = [];
    for (let i = daysBack - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const rec = impactRecords.find((r) => r.date === iso);
      series.push({
        label:
          range === 'weekly'
            ? d.toLocaleDateString('en-US', { weekday: 'short' })
            : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        co2e: Number((rec?.totalEstimatedCO2eAvoided ?? 0).toFixed(2)),
        actions: rec?.actionsCount ?? 0,
      });
    }

    const badges = [
      {
        id: 'green_starter',
        title: 'Green Starter',
        requirement: 'Log at least 1 sustainable action',
        earned: activities.length >= 1,
        progress: `${Math.min(activities.length, 1)}/1 action`,
      },
      {
        id: 'eco_explorer',
        title: 'Eco Explorer',
        requirement: 'Log actions across 3 different categories',
        earned: uniqueCategories >= 3,
        progress: `${Math.min(uniqueCategories, 3)}/3 categories`,
      },
      {
        id: 'cleaner_commute',
        title: 'Cleaner Commute',
        requirement: 'Log 3 low-emission transport actions',
        earned: transportActions >= 3,
        progress: `${Math.min(transportActions, 3)}/3 trips`,
      },
      {
        id: 'community_champion',
        title: 'Community Champion',
        requirement: 'Avoid at least 15 kg verified est. CO₂e',
        earned: totalCo2e >= 15,
        progress: `${Math.min(Number(totalCo2e.toFixed(1)), 15)}/15 kg`,
      },
    ];

    return {
      verifiedCount,
      totalCo2e: Number(totalCo2e.toFixed(2)),
      transportCo2e: Number(transportCo2e.toFixed(2)),
      energyCo2e: Number(energyCo2e.toFixed(2)),
      wasteCo2e: Number(wasteCo2e.toFixed(2)),
      series,
      badges,
    };
  }, [activities, impactRecords, range]);

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="pb-6 border-b border-[#E1E7E0] dark:border-[#20312A]">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
          Environmental Impact Tracker
        </h1>
        <p className="text-sm text-[#5A6B63] dark:text-[#96ABA0] mt-1">
          Log sustainable actions with transparent, cited emission factors. Unverified entries without
          quantitative input are never inflated into CO₂e totals.
        </p>
      </section>

      {/* Top KPI Row */}
      <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-5">
          <p className="text-xs text-[#607169] dark:text-[#91A69B]">Est. Total CO₂e Avoided</p>
          <p className="font-mono text-3xl font-semibold tabular-nums mt-1 text-[#174C3A] dark:text-[#D7E8A8]">
            {stats.totalCo2e}{' '}
            <span className="text-xs font-normal text-[#607169]">kg</span>
          </p>
          <p className="text-[11px] text-[#64756D] dark:text-[#8BA095] mt-1">
            From {stats.verifiedCount} verified calculation{stats.verifiedCount === 1 ? '' : 's'}
          </p>
        </div>

        <div className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-5">
          <p className="text-xs text-[#607169] dark:text-[#91A69B]">Transport Savings</p>
          <p className="font-mono text-2xl font-semibold tabular-nums mt-1">
            {stats.transportCo2e} <span className="text-xs font-normal text-[#607169]">kg</span>
          </p>
          <p className="text-[11px] text-[#64756D] dark:text-[#8BA095] mt-1">
            Transit, carpool &amp; chained errands
          </p>
        </div>

        <div className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-5">
          <p className="text-xs text-[#607169] dark:text-[#91A69B]">Household Energy</p>
          <p className="font-mono text-2xl font-semibold tabular-nums mt-1">
            {stats.energyCo2e} <span className="text-xs font-normal text-[#607169]">kg</span>
          </p>
          <p className="text-[11px] text-[#64756D] dark:text-[#8BA095] mt-1">
            IEA global grid average factor
          </p>
        </div>

        <div className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-5">
          <p className="text-xs text-[#607169] dark:text-[#91A69B]">Waste &amp; Reusables</p>
          <p className="font-mono text-2xl font-semibold tabular-nums mt-1">
            {stats.wasteCo2e} <span className="text-xs font-normal text-[#607169]">kg</span>
          </p>
          <p className="text-[11px] text-[#64756D] dark:text-[#8BA095] mt-1">
            US EPA WARM v16 conservative factors
          </p>
        </div>
      </section>

      {/* Log New Action + Live Transparent Formula Preview */}
      <section className="grid lg:grid-cols-12 gap-6 items-stretch">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Log a Sustainable Action</h2>
            <Calculator className="w-4 h-4 text-[#174C3A] dark:text-[#A7C9AE]" />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="imp-type"
                className="block text-xs font-medium text-[#46574F] dark:text-[#A9BCB2] mb-1.5"
              >
                Action Category
              </label>
              <select
                id="imp-type"
                value={activityType}
                onChange={(e) => handleTypeChange(e.target.value as ActivityType)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
              >
                {ACTIVITY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {EMISSION_FACTORS[t].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="imp-date"
                className="block text-xs font-medium text-[#46574F] dark:text-[#A9BCB2] mb-1.5"
              >
                Date
              </label>
              <input
                id="imp-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="imp-desc"
                className="block text-xs font-medium text-[#46574F] dark:text-[#A9BCB2] mb-1.5"
              >
                Action Description *
              </label>
              <input
                id="imp-desc"
                type="text"
                required
                minLength={3}
                maxLength={300}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Took metro to office instead of driving solo"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="imp-qty"
                className="block text-xs font-medium text-[#46574F] dark:text-[#A9BCB2] mb-1.5"
              >
                {activeFactor.unitLabel}
              </label>
              <input
                id="imp-qty"
                type="number"
                min={0}
                max={activeFactor.maxQuantity}
                step="0.1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#174C3A] hover:bg-[#123D2E] text-white text-sm font-medium transition-colors disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'Recording...' : 'Record Action'}
          </button>
        </form>

        {/* Transparent Calculation Methodology Box */}
        <div className="lg:col-span-5 bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Calculation Transparency</h2>
              <Info className="w-4 h-4 text-[#174C3A] dark:text-[#A7C9AE]" />
            </div>

            {previewLoading ? (
              <p className="text-xs text-[#64756D]">Calculating estimate...</p>
            ) : preview ? (
              <div className="space-y-3 text-xs">
                <div className="p-4 rounded-xl bg-[#F3F7F2] dark:bg-[#101A16] border border-[#DCE4DB] dark:border-[#263931]">
                  <p className="text-[#5E6F67] dark:text-[#94A99E] mb-1">Estimated Avoidance</p>
                  <p className="font-mono text-2xl font-semibold tabular-nums text-[#174C3A] dark:text-[#D7E8A8]">
                    {preview.estimatedCO2eKg} kg CO₂e
                  </p>
                  <p className="font-mono text-[11px] text-[#4C5D55] dark:text-[#A4B7AD] mt-1">
                    {preview.formula}
                  </p>
                </div>

                <p
                  className={
                    preview.verified
                      ? 'text-[#174C3A] dark:text-[#A7C9AE] font-medium'
                      : 'text-[#A63A14] dark:text-[#F5A07D] font-medium'
                  }
                >
                  {preview.verificationNote}
                </p>

                <p className="text-[#54655D] dark:text-[#9BB0A5] leading-relaxed">
                  <span className="font-semibold text-[#24312B] dark:text-[#E0EAE4]">
                    Assumptions:
                  </span>{' '}
                  {preview.assumptions}
                </p>
                <p className="text-[#607169] dark:text-[#8CA196]">
                  <span className="font-semibold">Source:</span> {preview.sourceReference}
                </p>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* Weekly / Monthly Progress Chart */}
      <section className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-base font-semibold">Activity &amp; CO₂e Progress</h2>
            <p className="text-xs text-[#5E6F67] dark:text-[#94A99E]">
              Derived strictly from your saved Firestore impact records.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EAEFE9] dark:bg-[#172520] border border-[#DCE3DB] dark:border-[#24362E] self-start">
            <button
              type="button"
              onClick={() => setRange('weekly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                range === 'weekly'
                  ? 'bg-white dark:bg-[#22362E] text-[#174C3A] dark:text-[#EDF2EE] shadow-xs'
                  : 'text-[#54655D] dark:text-[#94A99E]'
              }`}
            >
              Weekly (7d)
            </button>
            <button
              type="button"
              onClick={() => setRange('monthly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                range === 'monthly'
                  ? 'bg-white dark:bg-[#22362E] text-[#174C3A] dark:text-[#EDF2EE] shadow-xs'
                  : 'text-[#54655D] dark:text-[#94A99E]'
              }`}
            >
              Monthly (30d)
            </button>
          </div>
        </div>

        {activities.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#64756D]">
            Log your first sustainable action above to visualize your weekly and monthly trend.
          </div>
        ) : (
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.series} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4EAE3" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64756D' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64756D' }} axisLine={false} tickLine={false} unit=" kg" />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #D6DFD6',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="co2e" name="Est. CO₂e Avoided (kg)" fill="#174C3A" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Personal Achievements / Badges */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4 text-[#174C3A] dark:text-[#A7C9AE]" />
          <h2 className="text-base font-semibold">Sustainability Milestones</h2>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {stats.badges.map((badge) => (
            <div
              key={badge.id}
              className={`rounded-2xl border p-5 space-y-2 ${
                badge.earned
                  ? 'bg-[#EEF6EF] dark:bg-[#162C23] border-[#B6D6BF] dark:border-[#28503F]'
                  : 'bg-white dark:bg-[#15201C] border-[#DCE3DB] dark:border-[#24362E]'
              }`}
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold">{badge.title}</p>
                {badge.earned && (
                  <CheckCircle2 className="w-4 h-4 text-[#174C3A] dark:text-[#D7E8A8]" />
                )}
              </div>
              <p className="text-xs text-[#55665E] dark:text-[#9BB0A5]">{badge.requirement}</p>
              <p className="font-mono text-xs tabular-nums text-[#174C3A] dark:text-[#A7C9AE] pt-1">
                {badge.earned ? 'Earned' : `Progress: ${badge.progress}`}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Logged Actions Ledger */}
      <section className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EAEFEA] dark:border-[#20312A]">
          <h2 className="text-base font-semibold">Logged Actions ({activities.length})</h2>
        </div>

        {activities.length === 0 ? (
          <p className="p-8 text-center text-xs text-[#64756D]">
            No actions logged yet. Recorded activities and their calculation assumptions will appear
            here.
          </p>
        ) : (
          <div className="divide-y divide-[#EAEFEA] dark:divide-[#20312A]">
            {activities.map((act) => (
              <div key={act.id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#607169] dark:text-[#91A69B]">
                    <span className="font-mono tabular-nums">{act.date}</span>
                    <span aria-hidden="true">·</span>
                    <span>{EMISSION_FACTORS[act.activityType]?.label || act.activityType}</span>
                    <span aria-hidden="true">·</span>
                    <span>{act.verified ? 'Verified Estimate' : 'Logged Only (Insufficient Input)'}</span>
                  </div>
                  <p className="text-sm font-medium">{act.description}</p>
                  <p className="text-xs text-[#5A6B63] dark:text-[#94A99E] leading-relaxed">
                    {act.calculationAssumptions}
                  </p>
                  <p className="text-[11px] text-[#6B7C73] dark:text-[#869B90]">
                    Source: {act.sourceReference}
                  </p>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                  <p className="font-mono text-sm font-semibold tabular-nums text-[#174C3A] dark:text-[#D7E8A8]">
                    {act.verified ? `${act.impactEstimate} kg CO₂e` : '0 kg (Unverified)'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setActivityToDelete(act)}
                    className="inline-flex items-center gap-1 text-xs text-[#991B1B] dark:text-[#FCA5A5] hover:underline"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(activityToDelete)}
        title="Delete logged activity?"
        description="This removes the entry from your activity ledger and adjusts that day's aggregated CO₂e estimate accordingly."
        confirmLabel="Delete Action"
        destructive
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setActivityToDelete(null)}
      />
    </div>
  );
}
