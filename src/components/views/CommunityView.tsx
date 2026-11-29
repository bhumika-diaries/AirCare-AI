import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  MessageSquarePlus,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useAirCare } from '../../context/AirCareContext';
import {
  checkUserJoinedChallenges,
  createCommunityChallenge,
  createCommunityTip,
  deleteCommunityTip,
  subscribeToCommunityChallenges,
  subscribeToCommunityTips,
  toggleChallengeParticipation,
} from '../../services/firestoreService';
import type { CommunityChallenge, CommunityTip } from '../../types/aircare';

const CHALLENGE_TEMPLATES: Array<{
  title: string;
  category: CommunityChallenge['category'];
  description: string;
}> = [
  {
    title: 'Walk or Public Transit Commute Week',
    category: 'commute',
    description:
      'Replace at least three solo car or motorbike trips this week with walking, cycling (on safe AQI days), metro, or shared buses.',
  },
  {
    title: 'Peak-Hour Electricity Trim Challenge',
    category: 'energy',
    description:
      'Turn off standby plugs overnight, raise AC setpoints by 2°C, and unplug idle chargers during evening peak demand hours.',
  },
  {
    title: 'Neighborhood Clean-Up & Zero Leaf Burning',
    category: 'cleanup',
    description:
      'Organize a 60-minute block clean-up and share composting reminders to prevent open dry-leaf burning in your neighborhood.',
  },
];

export function CommunityView() {
  const { user, profile, addToast } = useAirCare();

  const [challenges, setChallenges] = useState<CommunityChallenge[]>([]);
  const [tips, setTips] = useState<CommunityTip[]>([]);
  const [joinedIds, setJoinedIds] = useState<Set<string>>(new Set());
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'challenges' | 'tips'>('challenges');

  // Create Challenge Modal/Inline form
  const [showChallengeForm, setShowChallengeForm] = useState(false);
  const [challengeTitle, setChallengeTitle] = useState('');
  const [challengeDesc, setChallengeDesc] = useState('');
  const [challengeCategory, setChallengeCategory] =
    useState<CommunityChallenge['category']>('commute');
  const [weekLabel, setWeekLabel] = useState('This Week');
  const [creatingChallenge, setCreatingChallenge] = useState(false);

  // Share Tip Form
  const [showTipForm, setShowTipForm] = useState(false);
  const [tipTitle, setTipTitle] = useState('');
  const [tipBody, setTipBody] = useState('');
  const [tipCategory, setTipCategory] = useState<CommunityTip['category']>('indoor_air');
  const [creatingTip, setCreatingTip] = useState(false);

  useEffect(() => {
    if (!user) return;
    const unsubChallenges = subscribeToCommunityChallenges(setChallenges);
    const unsubTips = subscribeToCommunityTips(setTips);
    return () => {
      unsubChallenges();
      unsubTips();
    };
  }, [user]);

  useEffect(() => {
    if (!user || challenges.length === 0) {
      setJoinedIds(new Set());
      return;
    }
    void checkUserJoinedChallenges(
      user.uid,
      challenges.map((c) => c.id)
    ).then(setJoinedIds);
  }, [user, challenges]);

  // Privacy-safe broad region label ONLY if user opted in; never coordinates or address
  const safeRegionLabel = useMemo(() => {
    if (!profile?.preferences?.shareRegionInCommunity) return 'Global Community';
    if (profile.city && profile.country) return `${profile.city}, ${profile.country}`;
    if (profile.country) return profile.country;
    return 'Global Community';
  }, [profile]);

  const publicDisplayName = profile?.displayName || user?.displayName || 'Community Member';

  const handleToggleJoin = async (challenge: CommunityChallenge) => {
    if (!user) return;
    const currentlyJoined = joinedIds.has(challenge.id);
    setTogglingId(challenge.id);
    try {
      await toggleChallengeParticipation({
        challenge,
        uid: user.uid,
        displayName: publicDisplayName,
        currentlyJoined,
      });
      setJoinedIds((prev) => {
        const next = new Set(prev);
        if (currentlyJoined) next.delete(challenge.id);
        else next.add(challenge.id);
        return next;
      });
      addToast(
        currentlyJoined ? 'Left community challenge' : 'Joined community challenge',
        'success'
      );
    } catch (err) {
      addToast(
        'Could not update challenge participation',
        'error',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setTogglingId(null);
    }
  };

  const handleCreateChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (challengeTitle.trim().length < 3 || challengeDesc.trim().length < 10) {
      addToast('Please provide a clear title (3+ chars) and description (10+ chars).', 'error');
      return;
    }
    setCreatingChallenge(true);
    try {
      const id = await createCommunityChallenge({
        uid: user.uid,
        displayName: publicDisplayName,
        title: challengeTitle.trim(),
        description: challengeDesc.trim(),
        category: challengeCategory,
        regionLabel: safeRegionLabel,
        weekLabel: weekLabel.trim() || 'This Week',
      });
      setJoinedIds((prev) => new Set(prev).add(id));
      setChallengeTitle('');
      setChallengeDesc('');
      setShowChallengeForm(false);
      addToast('Community challenge published', 'success');
    } catch {
      addToast('Could not create challenge', 'error');
    } finally {
      setCreatingChallenge(false);
    }
  };

  const handleCreateTip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (tipTitle.trim().length < 3 || tipBody.trim().length < 10) {
      addToast('Enter a title (3+ chars) and helpful tip details (10+ chars).', 'error');
      return;
    }
    setCreatingTip(true);
    try {
      await createCommunityTip({
        uid: user.uid,
        displayName: publicDisplayName,
        category: tipCategory,
        regionLabel: safeRegionLabel,
        title: tipTitle.trim(),
        body: tipBody.trim(),
      });
      setTipTitle('');
      setTipBody('');
      setShowTipForm(false);
      addToast('Environmental tip shared', 'success');
    } catch {
      addToast('Could not share tip', 'error');
    } finally {
      setCreatingTip(false);
    }
  };

  const handleDeleteTip = async (tipId: string) => {
    try {
      await deleteCommunityTip(tipId);
      addToast('Tip removed', 'info');
    } catch {
      addToast('Could not delete tip', 'error');
    }
  };

  const totalParticipants = useMemo(
    () => challenges.reduce((s, c) => s + (c.participantCount ?? 0), 0),
    [challenges]
  );

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E1E7E0] dark:border-[#20312A]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
            Clean Air Community
          </h1>
          <p className="text-sm text-[#5A6B63] dark:text-[#96ABA0] mt-1">
            Join weekly sustainability challenges, track collective participation, and exchange
            practical local awareness tips.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto">
          <button
            type="button"
            onClick={() => {
              setActiveTab('challenges');
              setShowChallengeForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#174C3A] hover:bg-[#123D2E] text-white text-xs font-medium whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Start Challenge
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('tips');
              setShowTipForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#D4DDD4] dark:border-[#283B33] bg-white dark:bg-[#15201C] text-xs font-medium hover:bg-[#F2F5F0] dark:hover:bg-[#1C2C26] whitespace-nowrap"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            Share Tip
          </button>
        </div>
      </section>

      {/* Privacy Notice */}
      <section className="p-4 rounded-2xl bg-[#EFF5EE] dark:bg-[#15241E] border border-[#D4E2D4] dark:border-[#243B32] flex items-start gap-3 text-xs text-[#3C5047] dark:text-[#A7C0B3]">
        <ShieldCheck className="w-4 h-4 text-[#174C3A] dark:text-[#A7C9AE] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <span className="font-semibold text-[#24312B] dark:text-[#EDF2EE]">
            Privacy-Protected Public Model:
          </span>{' '}
          Community posts never expose your email, household size, or GPS coordinates. Your posts
          display only your name ({publicDisplayName}) and broad region label ({safeRegionLabel}),
          which you can change anytime in Settings.
        </p>
      </section>

      {/* Collective Summary + View Tabs */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EAEFE9] dark:bg-[#172520] border border-[#DCE3DB] dark:border-[#24362E] w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('challenges')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
              activeTab === 'challenges'
                ? 'bg-white dark:bg-[#22362E] text-[#174C3A] dark:text-[#EDF2EE] shadow-xs'
                : 'text-[#54655D] dark:text-[#94A99E]'
            }`}
          >
            Weekly Challenges ({challenges.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tips')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
              activeTab === 'tips'
                ? 'bg-white dark:bg-[#22362E] text-[#174C3A] dark:text-[#EDF2EE] shadow-xs'
                : 'text-[#54655D] dark:text-[#94A99E]'
            }`}
          >
            Shared Tips ({tips.length})
          </button>
        </div>

        <p className="text-xs text-[#5E6F67] dark:text-[#94A99E] font-mono tabular-nums">
          Collective enrollments: {totalParticipants} · Joined by you: {joinedIds.size}
        </p>
      </section>

      {/* Create Challenge Form */}
      {showChallengeForm && activeTab === 'challenges' && (
        <form
          onSubmit={handleCreateChallenge}
          className="bg-white dark:bg-[#15201C] border border-[#174C3A]/35 dark:border-[#A7C9AE]/35 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Launch a Weekly Community Challenge</h2>
            <button
              type="button"
              onClick={() => setShowChallengeForm(false)}
              className="p-1 text-[#64756D]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {CHALLENGE_TEMPLATES.map((tpl) => (
              <button
                key={tpl.title}
                type="button"
                onClick={() => {
                  setChallengeTitle(tpl.title);
                  setChallengeCategory(tpl.category);
                  setChallengeDesc(tpl.description);
                }}
                className="text-xs px-3 py-1.5 rounded-lg bg-[#F3F6F1] dark:bg-[#101A16] border border-[#DCE3DB] dark:border-[#263931] hover:border-[#174C3A] text-left"
              >
                Use template: {tpl.title}
              </button>
            ))}
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              minLength={3}
              maxLength={120}
              value={challengeTitle}
              onChange={(e) => setChallengeTitle(e.target.value)}
              placeholder="Challenge title"
              className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
            />
            <select
              value={challengeCategory}
              onChange={(e) =>
                setChallengeCategory(e.target.value as CommunityChallenge['category'])
              }
              className="px-3.5 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
            >
              <option value="commute">Clean Commute</option>
              <option value="energy">Electricity Reduction</option>
              <option value="cleanup">Neighborhood Clean-Up</option>
              <option value="awareness">Pollution Awareness</option>
              <option value="waste">Waste Reduction</option>
            </select>
          </div>

          <textarea
            rows={3}
            required
            minLength={10}
            maxLength={600}
            value={challengeDesc}
            onChange={(e) => setChallengeDesc(e.target.value)}
            placeholder="Describe the collective goal and practical steps neighbors can take..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={weekLabel}
              onChange={(e) => setWeekLabel(e.target.value)}
              maxLength={40}
              placeholder="Timeframe (e.g. Week of Nov 30)"
              className="px-3.5 py-2 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-xs"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowChallengeForm(false)}
                className="px-3.5 py-2 rounded-lg text-xs text-[#5E6F67]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingChallenge}
                className="px-4 py-2 rounded-xl bg-[#174C3A] text-white text-xs font-medium hover:bg-[#123D2E] disabled:opacity-60"
              >
                {creatingChallenge ? 'Publishing...' : 'Publish Challenge'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Share Tip Form */}
      {showTipForm && activeTab === 'tips' && (
        <form
          onSubmit={handleCreateTip}
          className="bg-white dark:bg-[#15201C] border border-[#174C3A]/35 dark:border-[#A7C9AE]/35 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Share an Environmental Tip</h2>
            <button
              type="button"
              onClick={() => setShowTipForm(false)}
              className="p-1 text-[#64756D]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              minLength={3}
              maxLength={120}
              value={tipTitle}
              onChange={(e) => setTipTitle(e.target.value)}
              placeholder="Tip headline"
              className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
            />
            <select
              value={tipCategory}
              onChange={(e) => setTipCategory(e.target.value as CommunityTip['category'])}
              className="px-3.5 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
            >
              <option value="indoor_air">Indoor Air</option>
              <option value="commute">Clean Commute</option>
              <option value="energy">Home Energy</option>
              <option value="waste">Waste Reduction</option>
              <option value="awareness">Local Awareness</option>
            </select>
          </div>

          <textarea
            rows={3}
            required
            minLength={10}
            maxLength={800}
            value={tipBody}
            onChange={(e) => setTipBody(e.target.value)}
            placeholder="Share a practical action that worked for your household (avoid posting street addresses or private contact info)..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F8F4] dark:bg-[#101A16] border border-[#D4DDD4] dark:border-[#283B33] text-sm"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowTipForm(false)}
              className="px-3.5 py-2 rounded-lg text-xs text-[#5E6F67]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingTip}
              className="px-4 py-2 rounded-xl bg-[#174C3A] text-white text-xs font-medium hover:bg-[#123D2E] disabled:opacity-60"
            >
              {creatingTip ? 'Posting...' : 'Post Tip'}
            </button>
          </div>
        </form>
      )}

      {/* Content List */}
      {activeTab === 'challenges' ? (
        challenges.length === 0 ? (
          <div className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-10 text-center space-y-3">
            <Users className="w-8 h-8 text-[#64756D] mx-auto" />
            <p className="text-sm font-semibold">Start the first community challenge</p>
            <p className="text-xs text-[#607169] dark:text-[#90A69B] max-w-md mx-auto">
              Create a weekly challenge for walking/transit, electricity savings, or a neighborhood
              clean-up and invite community members to join.
            </p>
            <button
              type="button"
              onClick={() => setShowChallengeForm(true)}
              className="px-4 py-2 rounded-xl bg-[#174C3A] text-white text-xs font-medium"
            >
              Start First Challenge
            </button>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {challenges.map((ch) => {
              const joined = joinedIds.has(ch.id);
              const busy = togglingId === ch.id;
              return (
                <article
                  key={ch.id}
                  className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-6 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <p className="text-xs text-[#607169] dark:text-[#91A69B]">
                      {ch.category.replace('_', ' ')} · {ch.weekLabel} · {ch.regionLabel}
                    </p>
                    <h3 className="text-base font-semibold">{ch.title}</h3>
                    <p className="text-xs text-[#4C5D55] dark:text-[#A4B7AD] leading-relaxed">
                      {ch.description}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-[#EAEFEA] dark:border-[#20312A] flex items-center justify-between gap-3">
                    <div className="text-xs text-[#607169] dark:text-[#91A69B]">
                      <span className="font-mono font-semibold text-[#24312B] dark:text-[#EDF2EE] tabular-nums">
                        {ch.participantCount}
                      </span>{' '}
                      participant{ch.participantCount === 1 ? '' : 's'} · Host: {ch.creatorDisplayName}
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleJoin(ch)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-60 ${
                        joined
                          ? 'bg-[#E9F3EC] dark:bg-[#19352A] text-[#174C3A] dark:text-[#D7E8A8] border border-[#B9D8C2] dark:border-[#2A5342]'
                          : 'bg-[#174C3A] hover:bg-[#123D2E] text-white'
                      }`}
                    >
                      {joined && <Check className="w-3.5 h-3.5" />}
                      {busy ? 'Updating...' : joined ? 'Joined (Leave)' : 'Join Challenge'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : tips.length === 0 ? (
        <div className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm font-semibold">No community tips shared yet</p>
          <p className="text-xs text-[#607169] dark:text-[#90A69B]">
            Be the first to share a practical clean-air or energy-saving habit with the community.
          </p>
          <button
            type="button"
            onClick={() => setShowTipForm(true)}
            className="px-4 py-2 rounded-xl bg-[#174C3A] text-white text-xs font-medium"
          >
            Share First Tip
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {tips.map((tip) => {
            const isAuthor = tip.authorUid === user?.uid;
            return (
              <article
                key={tip.id}
                className="bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#24362E] rounded-2xl p-6 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-[#607169] dark:text-[#91A69B]">
                  <span>
                    {tip.category.replace('_', ' ')} · {tip.regionLabel}
                  </span>
                  {isAuthor && (
                    <button
                      type="button"
                      onClick={() => handleDeleteTip(tip.id)}
                      className="inline-flex items-center gap-1 text-[#991B1B] dark:text-[#FCA5A5] hover:underline"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  )}
                </div>
                <h3 className="text-base font-semibold">{tip.title}</h3>
                <p className="text-xs text-[#4C5D55] dark:text-[#A4B7AD] leading-relaxed">
                  {tip.body}
                </p>
                <p className="text-[11px] text-[#6B7C73] dark:text-[#869B90] pt-1">
                  Shared by {tip.authorDisplayName}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
