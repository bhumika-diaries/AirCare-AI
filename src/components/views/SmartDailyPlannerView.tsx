import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Circle,
  Edit3,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { useAirCare } from '../../context/AirCareContext';
import { classifyAqi } from '../../lib/aqiUtils';
import { generateDailyRoutineApi } from '../../services/apiClient';
import {
  saveDailyRoutine,
  updateCompletedRoutineActivities,
} from '../../services/firestoreService';
import type { DayPeriod, PriorityLevel, RoutineActivityItem } from '../../types/aircare';

const PERIODS: DayPeriod[] = ['Morning', 'Afternoon', 'Evening', 'Night'];

export function SmartDailyPlannerView() {
  const {
    user,
    profile,
    activeLocation,
    airQuality,
    routines,
    addToast,
  } = useAirCare();

  const todayIso = new Date().toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [viewMode, setViewMode] = useState<'day' | 'week'>('day');
  const [workOrStudyHours, setWorkOrStudyHours] = useState('09:00 - 17:30');
  const [householdNeeds, setHouseholdNeeds] = useState(
    'Commute, grocery errands, meal prep, and evening relaxation'
  );
  const [generating, setGenerating] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    activity: string;
    timeWindow: string;
    reason: string;
  }>({ activity: '', timeWindow: '', reason: '' });

  // Add custom activity state
  const [addingCustom, setAddingCustom] = useState(false);
  const [customForm, setCustomForm] = useState<{
    period: DayPeriod;
    timeWindow: string;
    activity: string;
    reason: string;
    priority: PriorityLevel;
  }>({
    period: 'Morning',
    timeWindow: '08:00 - 08:30',
    activity: '',
    reason: '',
    priority: 'Medium',
  });

  const activeRoutine = useMemo(
    () => routines.find((r) => r.date === selectedDate) ?? null,
    [routines, selectedDate]
  );

  const aqiBand = classifyAqi(airQuality?.aqi.value ?? null, airQuality?.aqi.scale ?? null);

  const aqiSnapshotText = airQuality
    ? airQuality.aqi.value !== null
      ? `${airQuality.aqi.scale === 'european_aqi' ? 'EAQI' : 'US AQI'} ${airQuality.aqi.value} (${aqiBand.label})`
      : airQuality.pollutants.pm25.value !== null
        ? `PM2.5 ${airQuality.pollutants.pm25.value} ${airQuality.pollutants.pm25.unit}`
        : 'Data unavailable'
    : 'Data unavailable';

  const handleGenerate = async () => {
    if (!user || !profile) return;
    setGenerating(true);
    try {
      const generated = await generateDailyRoutineApi({
        profile,
        airQuality,
        workOrStudyHours,
        householdNeeds,
        date: selectedDate,
      });

      await saveDailyRoutine(user.uid, {
        date: selectedDate,
        locationName: activeLocation?.name || profile.city || 'Selected City',
        aqiSnapshot: aqiSnapshotText,
        schedule: generated.schedule,
        completedActivities: [],
        summary: generated.summary,
      });

      addToast('Daily routine generated & saved', 'success', `Tailored for ${selectedDate}.`);
    } catch (err) {
      addToast(
        'Could not generate routine',
        'error',
        err instanceof Error ? err.message : 'Please try again.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleCompleted = async (activityId: string) => {
    if (!user || !activeRoutine) return;
    const current = activeRoutine.completedActivities ?? [];
    const next = current.includes(activityId)
      ? current.filter((id) => id !== activityId)
      : [...current, activityId];
    try {
      await updateCompletedRoutineActivities(user.uid, activeRoutine.date, next);
    } catch {
      addToast('Failed to update completion state', 'error');
    }
  };

  const startEdit = (item: RoutineActivityItem) => {
    setEditingId(item.id);
    setEditDraft({
      activity: item.activity,
      timeWindow: item.timeWindow,
      reason: item.reason,
    });
  };

  const handleSaveEdit = async () => {
    if (!user || !activeRoutine || !editingId) return;
    if (editDraft.activity.trim().length < 3) {
      addToast('Activity title must be at least 3 characters.', 'error');
      return;
    }
    const updatedSchedule = activeRoutine.schedule.map((item) =>
      item.id === editingId
        ? {
            ...item,
            activity: editDraft.activity.trim(),
            timeWindow: editDraft.timeWindow.trim() || item.timeWindow,
            reason: editDraft.reason.trim(),
          }
        : item
    );
    try {
      await saveDailyRoutine(user.uid, {
        date: activeRoutine.date,
        locationName: activeRoutine.locationName,
        aqiSnapshot: activeRoutine.aqiSnapshot,
        schedule: updatedSchedule,
        completedActivities: activeRoutine.completedActivities,
        summary: activeRoutine.summary,
      });
      setEditingId(null);
      addToast('Routine updated', 'success');
    } catch {
      addToast('Could not save changes', 'error');
    }
  };

  const handleAddCustomActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    if (customForm.activity.trim().length < 3) {
      addToast('Enter an activity description (at least 3 characters).', 'error');
      return;
    }

    const newItem: RoutineActivityItem = {
      id: `custom_${Date.now().toString(36)}`,
      period: customForm.period,
      timeWindow: customForm.timeWindow.trim() || 'Flexible',
      activity: customForm.activity.trim(),
      reason: customForm.reason.trim() || 'User-scheduled low-emission action.',
      airPollutionConsideration: aqiBand.outdoorSafe
        ? 'Outdoor conditions currently appear suitable based on available data.'
        : 'Elevated local pollution — prefer indoor execution or protective transit choices.',
      environmentalBenefit: 'Supports consistent household low-emission habits.',
      estimatedImpact: 'Qualitative routine habit (log quantitative metrics in Impact Tracker for CO₂e).',
      priority: customForm.priority,
    };

    const existingSchedule = activeRoutine?.schedule ?? [];
    if (existingSchedule.length >= 16) {
      addToast('Maximum of 16 activities per daily routine reached.', 'info');
      return;
    }

    try {
      await saveDailyRoutine(user.uid, {
        date: selectedDate,
        locationName: activeRoutine?.locationName || activeLocation?.name || profile.city || 'My City',
        aqiSnapshot: activeRoutine?.aqiSnapshot || aqiSnapshotText,
        schedule: [...existingSchedule, newItem],
        completedActivities: activeRoutine?.completedActivities ?? [],
        summary:
          activeRoutine?.summary || 'Custom low-emission daily schedule saved in AirCare AI.',
      });
      setAddingCustom(false);
      setCustomForm({
        period: 'Morning',
        timeWindow: '08:00 - 08:30',
        activity: '',
        reason: '',
        priority: 'Medium',
      });
      addToast('Custom activity added', 'success');
    } catch {
      addToast('Could not save activity', 'error');
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E1E7E0] dark:border-[#20312A]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
            Smart Daily Planner
          </h1>
          <p className="text-sm text-[#5A6B63] dark:text-[#96ABA0] mt-1">
            AI-powered, pollution-aware schedules covering Morning, Afternoon, Evening, and Night.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EAEFE9] dark:bg-[#172520] border border-[#DCE3DB] dark:border-[#24362E]">
            <button
              type="button"
              onClick={() => setViewMode('day')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                viewMode === 'day'
                  ? 'bg-white dark:bg-[#22362E] text-[#174C3A] dark:text-[#EDF2EE] shadow-xs'
                  : 'text-[#54655D] dark:text-[#94A99E]'
              }`}
            >
              Daily Plan
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                viewMode === 'week'
                  ? 'bg-white dark:bg-[#22362E] text-[#174C3A] dark:text-[#EDF2EE] shadow-xs'
                  : 'text-[#54655D] dark:text-[#94A99E]'
              }`}
            >
              Saved Schedule ({routines.length})
            </button>
          </div>
        </div>
      </section>

      {viewMode === 'week' ? (
        <section className="space-y-4">
          {routines.length === 0 ? (
            <div className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-10 text-center">
              <Calendar className="w-8 h-8 text-[#64756D] mx-auto mb-3" />
              <p className="text-sm font-medium">No weekly schedules saved yet</p>
              <p className="text-xs text-[#607169] dark:text-[#90A69B] mt-1 mb-4">
                Generate your first daily routine and it will appear in your weekly history.
              </p>
              <button
                type="button"
                onClick={() => setViewMode('day')}
                className="px-4 py-2 rounded-xl bg-[#174C3A] text-white text-xs font-medium"
              >
                Create Daily Plan
              </button>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {routines.slice(0, 7).map((r) => {
                const done = r.completedActivities?.length ?? 0;
                const total = r.schedule?.length ?? 0;
                return (
                  <button
                    key={r.date}
                    type="button"
                    onClick={() => {
                      setSelectedDate(r.date);
                      setViewMode('day');
                    }}
                    className="text-left bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] hover:border-[#174C3A] dark:hover:border-[#A7C9AE] rounded-2xl p-5 transition-colors space-y-2.5"
                  >
                    <div className="flex items-center justify-between text-xs text-[#607169] dark:text-[#91A69B] font-mono tabular-nums">
                      <span>{r.date}</span>
                      <span>
                        {done}/{total} done
                      </span>
                    </div>
                    <p className="text-sm font-semibold">{r.locationName}</p>
                    <p className="text-xs text-[#54655D] dark:text-[#9BB0A5]">{r.aqiSnapshot}</p>
                    <p className="text-xs text-[#607169] dark:text-[#8DA297] line-clamp-2 leading-relaxed">
                      {r.summary}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <>
          {/* Planner Input Controls */}
          <section className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-6 space-y-5">
            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="plan-date"
                  className="block text-xs font-medium text-[#46574F] dark:text-[#A9BCB2] mb-1.5"
                >
                  Schedule Date
                </label>
                <input
                  id="plan-date"
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm font-mono tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="plan-hours"
                  className="block text-xs font-medium text-[#46574F] dark:text-[#A9BCB2] mb-1.5"
                >
                  Work or Study Hours
                </label>
                <input
                  id="plan-hours"
                  type="text"
                  value={workOrStudyHours}
                  onChange={(e) => setWorkOrStudyHours(e.target.value)}
                  placeholder="e.g. 09:00 - 17:30"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="plan-needs"
                  className="block text-xs font-medium text-[#46574F] dark:text-[#A9BCB2] mb-1.5"
                >
                  Household &amp; Errand Needs
                </label>
                <input
                  id="plan-needs"
                  type="text"
                  value={householdNeeds}
                  onChange={(e) => setHouseholdNeeds(e.target.value)}
                  placeholder="e.g. School drop-off, grocery run, indoor workout"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#EAEFEA] dark:border-[#20312A]">
              <p className="text-xs text-[#5A6B63] dark:text-[#96ABA0]">
                Context: <strong className="text-[#24312B] dark:text-[#EDF2EE]">{activeLocation?.name || profile?.city}</strong> ·{' '}
                {aqiSnapshotText} · {profile?.commutePreference?.replace('_', ' ')}
              </p>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setAddingCustom((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D4DDD4] dark:border-[#283B33] text-xs font-medium hover:bg-[#F2F5F0] dark:hover:bg-[#1C2C26] whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Activity
                </button>
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={generating}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#174C3A] hover:bg-[#123D2E] text-white text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  {generating ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  {generating
                    ? 'Generating Routine...'
                    : activeRoutine
                      ? 'Regenerate Plan'
                      : 'Generate AI Plan'}
                </button>
              </div>
            </div>

            {!aqiBand.outdoorSafe && airQuality?.aqi.value !== null && (
              <div className="p-3.5 rounded-xl bg-[#FDF0EA] dark:bg-[#361D15] border border-[#EBC3B2] dark:border-[#633223] text-xs text-[#A63A14] dark:text-[#F5A07D] flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Pollution safety guardrail active: AirCare will avoid recommending strenuous
                  outdoor exercise today and provide practical indoor alternatives instead.
                </span>
              </div>
            )}
          </section>

          {/* Optional Add Custom Activity Form */}
          {addingCustom && (
            <form
              onSubmit={handleAddCustomActivity}
              className="bg-white dark:bg-[#15201C] border border-[#174C3A]/35 dark:border-[#A7C9AE]/35 rounded-2xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Add Custom Activity to {selectedDate}</h2>
                <button
                  type="button"
                  onClick={() => setAddingCustom(false)}
                  className="p-1 text-[#64756D] hover:text-[#24312B] dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <select
                  value={customForm.period}
                  onChange={(e) =>
                    setCustomForm((f) => ({ ...f, period: e.target.value as DayPeriod }))
                  }
                  className="px-3 py-2 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
                >
                  {PERIODS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={customForm.timeWindow}
                  onChange={(e) => setCustomForm((f) => ({ ...f, timeWindow: e.target.value }))}
                  placeholder="Time (e.g. 18:00 - 18:45)"
                  className="px-3 py-2 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
                />
                <select
                  value={customForm.priority}
                  onChange={(e) =>
                    setCustomForm((f) => ({ ...f, priority: e.target.value as PriorityLevel }))
                  }
                  className="px-3 py-2 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
                >
                  <option value="High">High Priority</option>
                  <option value="Medium">Medium Priority</option>
                  <option value="Low">Low Priority</option>
                </select>
              </div>
              <input
                type="text"
                required
                value={customForm.activity}
                onChange={(e) => setCustomForm((f) => ({ ...f, activity: e.target.value }))}
                placeholder="Activity (e.g. Combine pharmacy and grocery stop into one bus trip)"
                className="w-full px-3.5 py-2 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
              />
              <input
                type="text"
                value={customForm.reason}
                onChange={(e) => setCustomForm((f) => ({ ...f, reason: e.target.value }))}
                placeholder="Why this helps (optional)"
                className="w-full px-3.5 py-2 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddingCustom(false)}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium text-[#5E6F67]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#174C3A] text-white text-xs font-medium hover:bg-[#123D2E]"
                >
                  Save to Routine
                </button>
              </div>
            </form>
          )}

          {/* Routine Display */}
          {generating ? (
            <div className="space-y-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-32 rounded-2xl bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] p-5 animate-pulse"
                />
              ))}
            </div>
          ) : !activeRoutine ? (
            <div className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-10 text-center">
              <p className="text-base font-semibold">No plan saved for {selectedDate}</p>
              <p className="text-xs text-[#607169] dark:text-[#90A69B] mt-1.5 max-w-md mx-auto leading-relaxed">
                Generate a personalized Morning-to-Night schedule calibrated to live air quality
                readings, your commute, and household needs.
              </p>
              <button
                type="button"
                onClick={handleGenerate}
                className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#174C3A] hover:bg-[#123D2E] text-white text-xs font-medium"
              >
                <Sparkles className="w-4 h-4" />
                Generate Routine for {selectedDate}
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="p-5 rounded-2xl bg-[#EFF5EE] dark:bg-[#16251F] border border-[#D4E2D4] dark:border-[#243B32] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#174C3A] dark:text-[#A7C9AE] mb-1">
                    {activeRoutine.date} · {activeRoutine.locationName} · {activeRoutine.aqiSnapshot}
                  </p>
                  <p className="text-sm text-[#24312B] dark:text-[#E5EEE8] leading-relaxed">
                    {activeRoutine.summary}
                  </p>
                </div>
                <div className="font-mono text-xs tabular-nums shrink-0 text-[#174C3A] dark:text-[#D7E8A8] font-semibold">
                  {activeRoutine.completedActivities.length} / {activeRoutine.schedule.length} completed
                </div>
              </div>

              {PERIODS.map((period) => {
                const items = activeRoutine.schedule.filter((item) => item.period === period);
                if (items.length === 0) return null;

                return (
                  <div key={period} className="space-y-3">
                    <h2 className="text-sm font-semibold text-[#3C4D45] dark:text-[#B4C6BC] tracking-tight">
                      {period}
                    </h2>
                    <div className="space-y-3">
                      {items.map((item) => {
                        const completed = activeRoutine.completedActivities.includes(item.id);
                        const isEditing = editingId === item.id;

                        return (
                          <article
                            key={item.id}
                            className={`bg-white dark:bg-[#15201C] border rounded-2xl p-5 transition-colors ${
                              completed
                                ? 'border-[#B9D8C2] dark:border-[#294D3E] opacity-85'
                                : 'border-[#DCE3DB] dark:border-[#24362E]'
                            }`}
                          >
                            {isEditing ? (
                              <div className="space-y-3">
                                <div className="grid sm:grid-cols-3 gap-3">
                                  <input
                                    type="text"
                                    value={editDraft.timeWindow}
                                    onChange={(e) =>
                                      setEditDraft((d) => ({ ...d, timeWindow: e.target.value }))
                                    }
                                    className="px-3 py-2 rounded-lg bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-xs font-mono"
                                  />
                                  <input
                                    type="text"
                                    value={editDraft.activity}
                                    onChange={(e) =>
                                      setEditDraft((d) => ({ ...d, activity: e.target.value }))
                                    }
                                    className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
                                  />
                                </div>
                                <textarea
                                  rows={2}
                                  value={editDraft.reason}
                                  onChange={(e) =>
                                    setEditDraft((d) => ({ ...d, reason: e.target.value }))
                                  }
                                  className="w-full px-3 py-2 rounded-lg bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-xs"
                                />
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditingId(null)}
                                    className="px-3 py-1.5 rounded-lg text-xs text-[#5E6F67]"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleSaveEdit}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#174C3A] text-white text-xs font-medium"
                                  >
                                    <Save className="w-3.5 h-3.5" />
                                    Save Changes
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-start gap-3.5">
                                <button
                                  type="button"
                                  onClick={() => handleToggleCompleted(item.id)}
                                  aria-label={
                                    completed ? 'Mark activity incomplete' : 'Mark activity complete'
                                  }
                                  className="mt-0.5 text-[#174C3A] dark:text-[#A7C9AE] hover:opacity-80 shrink-0"
                                >
                                  {completed ? (
                                    <CheckCircle2 className="w-5 h-5" />
                                  ) : (
                                    <Circle className="w-5 h-5 text-[#98A89F]" />
                                  )}
                                </button>

                                <div className="flex-1 min-w-0 space-y-2">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#607169] dark:text-[#91A69B]">
                                      <span className="font-mono tabular-nums font-medium text-[#24312B] dark:text-[#DDE7E1]">
                                        {item.timeWindow}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span>{item.priority} priority</span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => startEdit(item)}
                                      className="inline-flex items-center gap-1 text-xs text-[#607169] hover:text-[#174C3A] dark:hover:text-[#A7C9AE]"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                      Edit
                                    </button>
                                  </div>

                                  <h3
                                    className={`text-base font-semibold ${
                                      completed ? 'line-through text-[#6E7F77]' : ''
                                    }`}
                                  >
                                    {item.activity}
                                  </h3>

                                  <div className="grid md:grid-cols-2 gap-x-6 gap-y-2 text-xs text-[#4C5D55] dark:text-[#A4B7AD] leading-relaxed pt-1">
                                    <p>
                                      <span className="font-medium text-[#24312B] dark:text-[#DCE6E0]">
                                        Why now:
                                      </span>{' '}
                                      {item.reason}
                                    </p>
                                    <p>
                                      <span className="font-medium text-[#24312B] dark:text-[#DCE6E0]">
                                        Air pollution note:
                                      </span>{' '}
                                      {item.airPollutionConsideration}
                                    </p>
                                    <p>
                                      <span className="font-medium text-[#24312B] dark:text-[#DCE6E0]">
                                        Environmental benefit:
                                      </span>{' '}
                                      {item.environmentalBenefit}
                                    </p>
                                    <p>
                                      <span className="font-medium text-[#24312B] dark:text-[#DCE6E0]">
                                        Impact estimate:
                                      </span>{' '}
                                      {item.estimatedImpact}
                                    </p>
                                  </div>

                                  {item.indoorAlternative && (
                                    <p className="text-xs text-[#174C3A] dark:text-[#D7E8A8] pt-1">
                                      <span className="font-semibold">Indoor alternative:</span>{' '}
                                      {item.indoorAlternative}
                                    </p>
                                  )}
                                </div>
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
