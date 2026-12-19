import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Calendar,
  KeyRound,
  Loader2,
  PlusCircle,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { SPRING_SNAPPY } from '@engine/themeTokens';
import {
  apiClient,
  type HumanInterviewRoomDetail,
  type HumanRoomSummary,
  type InterviewerProfile,
} from '../services/api';
import { LiveHumanRoomView } from './LiveHumanRoomView';

interface Props {
  myUserId: string;
  reducedMotion: boolean;
  onStrictChange?: (locked: boolean) => void;
}

export const HumanRecruitmentHub: React.FC<Props> = ({
  myUserId,
  reducedMotion,
  onStrictChange,
}) => {
  const [rooms, setRooms] = useState<HumanRoomSummary[]>([]);
  const [profile, setProfile] = useState<InterviewerProfile | null>(null);
  const [activeRoom, setActiveRoom] = useState<HumanInterviewRoomDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Join form
  const [joinCode, setJoinCode] = useState('');
  const [joinRole, setJoinRole] = useState<'candidate' | 'interviewer' | 'hr' | 'moderator' | 'gd_participant'>('candidate');
  const [joining, setJoining] = useState(false);

  // Create form
  const [roomType, setRoomType] = useState<'technical_1on1' | 'hr_1on1' | 'group_discussion' | 'presentation_panel'>('technical_1on1');
  const [title, setTitle] = useState('Live Technical Interview');
  const [role, setRole] = useState('Software Developer');
  const [topic, setTopic] = useState('');
  const [scheduledFor, setScheduledFor] = useState('');
  const [allowedEmailsText, setAllowedEmailsText] = useState('');
  const [strictRoom, setStrictRoom] = useState(false);
  const [openPublicRoom, setOpenPublicRoom] = useState(false);
  const [creating, setCreating] = useState(false);

  // Profile editor toggle
  const [showProfileEdit, setShowProfileEdit] = useState(false);
  const [accountRole, setAccountRole] = useState<'candidate' | 'interviewer' | 'hiring_manager' | 'employer'>('candidate');
  const [orgName, setOrgName] = useState('');
  const [headline, setHeadline] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [rRes, pRes] = await Promise.all([
        apiClient.listHumanRooms(),
        apiClient.getInterviewerProfile(),
      ]);
      setRooms(rRes.rooms || []);
      setProfile(pRes.profile);
      setAccountRole(pRes.profile.accountRole);
      setOrgName(pRes.profile.organizationName);
      setHeadline(pRes.profile.headline);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load human recruitment hub.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setErrorMsg(null);
    try {
      const emails = allowedEmailsText
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      const created = await apiClient.createHumanRoom({
        roomType,
        title: title.trim(),
        role: role.trim(),
        topic: topic.trim(),
        scheduledFor: scheduledFor ? new Date(scheduledFor).toISOString() : undefined,
        strictMode: strictRoom,
        isPublicOpenRoom: openPublicRoom,
        allowedEmails: emails,
        creatorRole:
          roomType === 'hr_1on1'
            ? 'hr'
            : roomType === 'group_discussion'
              ? 'moderator'
              : 'interviewer',
      });
      setActiveRoom(created);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create room.');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setJoining(true);
    setErrorMsg(null);
    try {
      const room = await apiClient.joinHumanRoomByCode(joinCode.trim(), joinRole);
      setActiveRoom(room);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not join room.');
    } finally {
      setJoining(false);
    }
  };

  const handleOpenRoom = async (roomId: string) => {
    setErrorMsg(null);
    try {
      const detail = await apiClient.getHumanRoomDetail(roomId);
      setActiveRoom(detail);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not open room.');
    }
  };

  const handleDeleteRoom = async (room: HumanRoomSummary) => {
    if (!window.confirm(`Permanently delete "${room.title}" (${room.roomCode})? This removes its chat, admissions, and evaluations.`)) {
      return;
    }
    setErrorMsg(null);
    try {
      await apiClient.deleteHumanRoom(room.id);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete room.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiClient.updateInterviewerProfile({
        accountRole,
        organizationName: orgName,
        headline,
        expertise: profile?.expertise || [],
        availabilitySlots: profile?.availabilitySlots || [],
        bio: profile?.bio || '',
      });
      setProfile(res.profile);
      setShowProfileEdit(false);
    } finally {
      setSavingProfile(false);
    }
  };

  if (activeRoom) {
    return (
      <LiveHumanRoomView
        room={activeRoom}
        myUserId={myUserId}
        reducedMotion={reducedMotion}
        onStrictChange={onStrictChange}
        onLeaveRoom={() => {
          onStrictChange?.(false);
          setActiveRoom(null);
          void loadData();
        }}
        onRoomUpdated={setActiveRoom}
      />
    );
  }

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING_SNAPPY}
      className="space-y-5"
    >
      {/* Honest Separation Banner */}
      <div className="rounded-2xl border border-[#1D4ED8]/30 bg-[#EFF6FF] p-4 text-xs text-[#1E3A8A] dark:bg-[#1E3A8A]/25 dark:text-[#DBEAFE]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold">
            <Users className="h-4 w-4" />
            Real Human Interview &amp; Recruitment Rooms (Actual Participants Only)
          </div>
          <button
            type="button"
            onClick={() => setShowProfileEdit((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border border-current/25 px-3 py-1 text-[11px] font-bold hover:bg-black/5"
          >
            <UserCheck className="h-3.5 w-3.5" />
            Role: {profile?.accountRole || 'candidate'}
            {profile?.organizationName ? ` · ${profile.organizationName}` : ''}
          </button>
        </div>
        <p className="mt-1 text-[11px] opacity-90">
          Connects authenticated human candidates, interviewers, HR reviewers, and group discussion peers via live WebRTC video/audio, waiting-room admission, live chat, and interviewer evaluations. Zero AI bots or fake participants are ever added here.
        </p>
      </div>

      {showProfileEdit && (
        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3"
        >
          <div className="text-xs font-bold text-[var(--ink-primary)]">
            Recruitment Role &amp; Organization Profile (Self-Declared unless verified)
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              value={accountRole}
              onChange={(e) => setAccountRole(e.target.value as typeof accountRole)}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            >
              <option value="candidate">Candidate</option>
              <option value="interviewer">Technical Interviewer</option>
              <option value="hiring_manager">Hiring Manager / Moderator</option>
              <option value="employer">HR / Employer Representative</option>
            </select>
            <input
              type="text"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              placeholder="Organization / Company (optional)"
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="Headline (e.g. Senior Backend Interviewer)"
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="rounded-xl bg-[#0F766E] px-4 py-1.5 text-xs font-bold text-white"
          >
            {savingProfile ? 'Saving...' : 'Save Recruitment Profile'}
          </button>
        </form>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2 text-xs text-[#7F1D1D]">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Create / Schedule Real Room */}
        <form
          onSubmit={handleCreateRoom}
          className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 lg:col-span-7"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink-primary)]">
            <Calendar className="h-4 w-4 text-[#0F766E]" />
            Schedule or Start a Live Human Room
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-[var(--ink-secondary)]">Session Type</span>
              <select
                value={roomType}
                onChange={(e) => setRoomType(e.target.value as typeof roomType)}
                className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
              >
                <option value="technical_1on1">Real 1-on-1 Technical Interview</option>
                <option value="hr_1on1">Real 1-on-1 HR Interview</option>
                <option value="group_discussion">Real Multi-Participant Group Discussion</option>
                <option value="presentation_panel">Live Project Presentation Panel</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-[var(--ink-secondary)]">Target Role</span>
              <input
                type="text"
                required
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Room Title"
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            />
            <input
              type="datetime-local"
              value={scheduledFor}
              onChange={(e) => setScheduledFor(e.target.value)}
              aria-label="Schedule date and time"
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            />
          </div>

          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Discussion topic or interview focus (optional)"
            className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
          />

          <input
            type="text"
            value={allowedEmailsText}
            onChange={(e) => setAllowedEmailsText(e.target.value)}
            placeholder="Restrict by invited emails (comma-separated, leave blank for invite code holders)"
            className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
          />

          <div className="flex flex-wrap gap-4 text-xs text-[var(--ink-secondary)]">
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={strictRoom} onChange={(e) => setStrictRoom(e.target.checked)} />
              Strict Mode (tab-switch &amp; focus monitoring for candidates)
            </label>
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={openPublicRoom} onChange={(e) => setOpenPublicRoom(e.target.checked)} />
              List in open community rooms
            </label>
          </div>

          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-bold text-white"
          >
            {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlusCircle className="h-3.5 w-3.5" />}
            Create Room &amp; Get Invite Code
          </button>
        </form>

        {/* Join Existing Room by Invite Code */}
        <form
          onSubmit={handleJoinRoom}
          className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 lg:col-span-5"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink-primary)]">
            <KeyRound className="h-4 w-4 text-[#1D4ED8]" />
            Join Room via Invite Code
          </div>
          <p className="text-[11px] text-[var(--ink-secondary)]">
            Enter a room code (e.g. <span className="font-mono">GC-A1B2C3</span>) to enter the Waiting Room cleanly until admitted by the interviewer/moderator.
          </p>
          <input
            type="text"
            required
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
            placeholder="Room code (GC-...)"
            className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-mono uppercase"
          />
          <select
            value={joinRole}
            onChange={(e) => setJoinRole(e.target.value as typeof joinRole)}
            className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
          >
            <option value="candidate">Joining as Candidate</option>
            <option value="gd_participant">Joining as GD Peer Participant</option>
            <option value="interviewer">Joining as Co-Interviewer</option>
            <option value="hr">Joining as HR Reviewer</option>
            <option value="moderator">Joining as Moderator</option>
          </select>
          <button
            type="submit"
            disabled={joining}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-bold text-white"
          >
            {joining && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Request Entry to Waiting Room
          </button>
        </form>
      </div>

      {/* Scheduled & Open Human Rooms List */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="text-xs font-bold text-[var(--ink-primary)]">Your Invited, Created &amp; Open Human Rooms</div>
        {loading ? (
          <div className="py-4 text-xs text-[var(--ink-secondary)]">Loading rooms...</div>
        ) : rooms.length === 0 ? (
          <div className="py-4 text-xs text-[var(--ink-secondary)]">
            No scheduled or invited rooms yet. Create one above or join using an invite code.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {rooms.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-bold text-[var(--ink-primary)] truncate">
                    <span>{r.title}</span>
                    {r.strictMode && <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#B45309]" />}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
                    Code: <span className="font-mono font-bold">{r.roomCode}</span> · {r.role} · {r.participantCount} joined
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleOpenRoom(r.id)}
                    className="rounded-xl bg-[#0F766E] px-3 py-1.5 text-[11px] font-bold text-white"
                  >
                    Open
                  </button>
                  {r.isCreator && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteRoom(r)}
                      aria-label={`Delete ${r.title}`}
                      title="Delete room permanently"
                      className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-1.5 text-[#991B1B]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
};
