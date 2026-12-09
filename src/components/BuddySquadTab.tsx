import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BellRing,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Flame,
  LogOut,
  Plus,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  PRESET_NUDGE_MESSAGES,
  buildInviteShareText,
  canSendNudgeNow,
  createBuddySquad,
  generateSquadInviteCode,
  joinBuddySquadByCode,
  leaveBuddySquad,
  markBuddyNudgeRead,
  normalizeInviteCode,
  readLocalDemoSquad,
  readNudgeCooldownMap,
  recordNudgeSentTimestamp,
  sendBuddyNudge,
  writeLocalDemoSquad,
  type BuddySquadMemberRecord,
  type BuddySquadNudgeRecord,
  type BuddySquadRecord,
  type MemberProgressSnapshot,
  type UserSquadMembershipRecord,
} from '../lib/buddySquadStore.ts';
import { getTodayDateKey } from '../lib/dailyGoal.ts';
import { AlertBanner, BottomSheet, Button, SurfaceCard } from './ui/DesignSystem.tsx';

interface BuddySquadTabProps {
  firebaseUser: User | null;
  isLocalOnlyMode: boolean;
  memberProgress: MemberProgressSnapshot;
  memberships: UserSquadMembershipRecord[];
  activeSquadId: string | null;
  activeSquad: BuddySquadRecord | null;
  members: BuddySquadMemberRecord[];
  nudges: BuddySquadNudgeRecord[];
  pendingJoinCode?: string | null;
  onSelectSquad: (squadId: string) => void;
  onClearPendingJoinCode?: () => void;
  onConnectGoogle?: () => Promise<void>;
  onStartWorkoutToday?: () => void;
}

export function BuddySquadTab({
  firebaseUser,
  isLocalOnlyMode,
  memberProgress,
  memberships,
  activeSquadId,
  activeSquad,
  members,
  nudges,
  pendingJoinCode,
  onSelectSquad,
  onClearPendingJoinCode,
  onConnectGoogle,
  onStartWorkoutToday,
}: BuddySquadTabProps) {
  const todayKey = getTodayDateKey();
  const isLiveCloud = Boolean(firebaseUser && !isLocalOnlyMode);

  // Local demo state when in local-only mode
  const [localDemo, setLocalDemo] = useState(() => (isLiveCloud ? null : readLocalDemoSquad()));

  const [newSquadName, setNewSquadName] = useState('Nhóm Kỷ Luật 6h Sáng');
  const [newSquadGoal, setNewSquadGoal] = useState('Mỗi người ít nhất 3 buổi tập/tuần');
  const [joinCodeInput, setJoinCodeInput] = useState(pendingJoinCode ?? '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const [nudgeTarget, setNudgeTarget] = useState<BuddySquadMemberRecord | null>(null);
  const [selectedPresetMsg, setSelectedPresetMsg] = useState<string>(PRESET_NUDGE_MESSAGES[0]);
  const [isSendingNudge, setIsSendingNudge] = useState(false);
  const [cooldownMap, setCooldownMap] = useState<Record<string, number>>(() =>
    readNudgeCooldownMap()
  );

  useEffect(() => {
    if (pendingJoinCode) {
      setJoinCodeInput(normalizeInviteCode(pendingJoinCode));
    }
  }, [pendingJoinCode]);

  // Keep local demo user's own progress synced when in local mode
  useEffect(() => {
    if (isLiveCloud || !localDemo) return;
    const updatedMembers = localDemo.members.map((m) =>
      m.uid === 'local-me'
        ? {
            ...m,
            nickname: memberProgress.nickname,
            streakDays: memberProgress.streakDays,
            weeklyCheckIns: memberProgress.weeklyCheckIns,
            lastCheckInDateKey: memberProgress.lastCheckInDateKey,
            primarySportLabel: memberProgress.primarySportLabel,
          }
        : m
    );
    const next = { ...localDemo, members: updatedMembers };
    setLocalDemo(next);
    writeLocalDemoSquad(next);
  }, [
    isLiveCloud,
    memberProgress.nickname,
    memberProgress.streakDays,
    memberProgress.weeklyCheckIns,
    memberProgress.lastCheckInDateKey,
    memberProgress.primarySportLabel,
  ]);

  const effectiveSquad = isLiveCloud ? activeSquad : localDemo?.squad ?? null;
  const effectiveMembers = useMemo(
    () => (isLiveCloud ? members : localDemo?.members ?? []),
    [isLiveCloud, members, localDemo?.members]
  );
  const effectiveNudges = useMemo(
    () => (isLiveCloud ? nudges : localDemo?.nudges ?? []),
    [isLiveCloud, nudges, localDemo?.nudges]
  );
  const myUid = isLiveCloud ? firebaseUser?.uid ?? '' : 'local-me';

  const incomingNudges = useMemo(
    () => effectiveNudges.filter((n) => n.toUid === myUid),
    [effectiveNudges, myUid]
  );

  const checkedInTodayCount = effectiveMembers.filter(
    (m) => m.lastCheckInDateKey === todayKey
  ).length;

  const handleCreateSquad = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    setIsSubmitting(true);
    try {
      if (isLiveCloud && firebaseUser) {
        const created = await createBuddySquad(firebaseUser, {
          squadName: newSquadName,
          weeklyGoalLabel: newSquadGoal,
          memberProgress,
        });
        onSelectSquad(created.squadId);
        setStatusMessage({
          type: 'success',
          text: `Đã tạo phòng "${created.name}" thành công! Mã mời của nhóm là ${created.inviteCode}.`,
        });
      } else {
        const code = generateSquadInviteCode();
        const nowIso = new Date().toISOString();
        const demoSquad: BuddySquadRecord = {
          squadId: code,
          inviteCode: code,
          name: newSquadName.trim() || 'Nhóm Kỷ Luật Sáng',
          weeklyGoalLabel: newSquadGoal.trim() || 'Ít nhất 3 buổi tập/tuần',
          creatorUid: 'local-me',
          memberCount: 2,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        const demoMembers: BuddySquadMemberRecord[] = [
          {
            uid: 'local-me',
            squadId: code,
            nickname: memberProgress.nickname || 'Bạn',
            role: 'creator',
            streakDays: memberProgress.streakDays,
            weeklyCheckIns: memberProgress.weeklyCheckIns,
            lastCheckInDateKey: memberProgress.lastCheckInDateKey,
            primarySportLabel: memberProgress.primarySportLabel,
            joinedAt: nowIso,
            updatedAt: nowIso,
          },
          {
            uid: 'demo-buddy-1',
            squadId: code,
            nickname: 'Minh Khôi (Bạn tập mẫu)',
            role: 'member',
            streakDays: 5,
            weeklyCheckIns: 3,
            lastCheckInDateKey: '',
            primarySportLabel: 'Chạy bộ',
            joinedAt: nowIso,
            updatedAt: nowIso,
          },
        ];
        const nextLocal = { squad: demoSquad, members: demoMembers, nudges: [] };
        setLocalDemo(nextLocal);
        writeLocalDemoSquad(nextLocal);
        setStatusMessage({
          type: 'success',
          text: `Đã tạo phòng trải nghiệm cục bộ (${code}). Đăng nhập Google để mời bạn bè thật và nhắc tập thời gian thực!`,
        });
      }
    } catch (error) {
      setStatusMessage({
        type: 'error',
        text: error instanceof Error ? error.message : 'Không thể tạo nhóm bạn tập lúc này.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleJoinSquad = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    const code = normalizeInviteCode(joinCodeInput);
    if (code.length !== 6) {
      setStatusMessage({
        type: 'error',
        text: 'Mã phòng cần đủ 6 ký tự (ví dụ: K7M9P2).',
      });
      return;
    }

    if (!isLiveCloud || !firebaseUser) {
      setStatusMessage({
        type: 'error',
        text: 'Để tham gia phòng thật của bạn bè qua mã mời, vui lòng bấm "Đăng nhập Google" bên trên.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const joined = await joinBuddySquadByCode(firebaseUser, code, memberProgress);
      onSelectSquad(joined.squadId);
      setJoinCodeInput('');
      onClearPendingJoinCode?.();
      setStatusMessage({
        type: 'success',
        text: `Đã tham gia nhóm "${joined.name}" (${joined.inviteCode})! Chuỗi kỷ luật của bạn đã tự động đồng bộ.`,
      });
    } catch (error) {
      setStatusMessage({
        type: 'error',
        text: error instanceof Error ? error.message : 'Không thể tham gia phòng với mã này.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLeaveSquad = async () => {
    if (!effectiveSquad) return;
    setStatusMessage(null);
    setIsSubmitting(true);
    try {
      if (isLiveCloud && firebaseUser) {
        await leaveBuddySquad(firebaseUser, effectiveSquad.squadId);
        setStatusMessage({
          type: 'success',
          text: `Bạn đã rời khỏi nhóm "${effectiveSquad.name}".`,
        });
      } else {
        setLocalDemo(null);
        writeLocalDemoSquad(null);
      }
    } catch (error) {
      setStatusMessage({
        type: 'error',
        text: error instanceof Error ? error.message : 'Không thể rời khỏi nhóm lúc này.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyInvite = async () => {
    if (!effectiveSquad) return;
    const shareText = buildInviteShareText(effectiveSquad.name, effectiveSquad.inviteCode);
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: `Mời vào nhóm tập ${effectiveSquad.name}`,
          text: shareText,
        });
        return;
      }
      await navigator.clipboard.writeText(shareText);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2500);
    } catch {
      try {
        await navigator.clipboard.writeText(shareText);
        setCopiedInvite(true);
        window.setTimeout(() => setCopiedInvite(false), 2500);
      } catch {
        setStatusMessage({
          type: 'error',
          text: `Không thể sao chép tự động. Bạn hãy gửi mã phòng: ${effectiveSquad.inviteCode}`,
        });
      }
    }
  };

  const handleSendNudge = async () => {
    if (!effectiveSquad || !nudgeTarget) return;
    const check = canSendNudgeNow(nudgeTarget.uid, cooldownMap);
    if (!check.allowed) {
      setStatusMessage({
        type: 'error',
        text: `Bạn vừa nhắc ${nudgeTarget.nickname} gần đây. Vui lòng đợi ${check.remainingMinutes} phút nữa để tránh làm phiền nhé.`,
      });
      setNudgeTarget(null);
      return;
    }

    setIsSendingNudge(true);
    setStatusMessage(null);
    try {
      if (isLiveCloud && firebaseUser) {
        await sendBuddyNudge(firebaseUser, {
          squadId: effectiveSquad.squadId,
          fromNickname: memberProgress.nickname || 'Đồng đội',
          toUid: nudgeTarget.uid,
          message: selectedPresetMsg,
        });
      } else if (localDemo) {
        const newNudge: BuddySquadNudgeRecord = {
          id: `local_${Date.now()}`,
          squadId: effectiveSquad.squadId,
          fromUid: 'local-me',
          fromNickname: memberProgress.nickname || 'Bạn',
          toUid: nudgeTarget.uid,
          message: selectedPresetMsg,
          read: false,
          createdAt: new Date().toISOString(),
        };
        const nextLocal = {
          ...localDemo,
          nudges: [newNudge, ...localDemo.nudges].slice(0, 15),
        };
        setLocalDemo(nextLocal);
        writeLocalDemoSquad(nextLocal);
      }

      const nextMap = recordNudgeSentTimestamp(nudgeTarget.uid);
      setCooldownMap(nextMap);
      setStatusMessage({
        type: 'success',
        text: `Đã gửi lời nhắc tập tới ${nudgeTarget.nickname}!`,
      });
      setNudgeTarget(null);
    } catch (error) {
      setStatusMessage({
        type: 'error',
        text: error instanceof Error ? error.message : 'Không thể gửi lời nhắc lúc này.',
      });
    } finally {
      setIsSendingNudge(false);
    }
  };

  const handleMarkRead = async (nudge: BuddySquadNudgeRecord) => {
    if (isLiveCloud) {
      try {
        await markBuddyNudgeRead(nudge.squadId, nudge.id);
      } catch {
        // Ignore transient read mark error
      }
    } else if (localDemo) {
      const next = {
        ...localDemo,
        nudges: localDemo.nudges.map((item) =>
          item.id === nudge.id ? { ...item, read: true } : item
        ),
      };
      setLocalDemo(next);
      writeLocalDemoSquad(next);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Privacy & Cloud Status Card */}
      <SurfaceCard ariaLabel="Giới thiệu Nhóm bạn cùng tập" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                <span>Bạn bè đồng hành kỷ luật</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-teal-700 dark:text-teal-400">
                  {isLiveCloud ? 'Đồng bộ thời gian thực' : 'Chế độ xem thử cục bộ'}
                </span>
              </div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight mt-0.5">
                Cùng nhau tập luyện & Nhắc bạn giữ chuỗi
              </h1>
            </div>
          </div>

          {!isLiveCloud && onConnectGoogle && (
            <Button variant="primary" size="md" onClick={onConnectGoogle}>
              <Sparkles className="w-4 h-4" />
              <span>Đăng nhập Google để tập cùng bạn thật</span>
            </Button>
          )}
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-[#16202B] border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-400 flex items-start gap-2 leading-relaxed">
          <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
          <span>
            <strong className="text-slate-900 dark:text-slate-100">Quyền riêng tư tách biệt: </strong>
            Nhóm bạn chỉ hiển thị <strong>biệt danh, chuỗi ngày và trạng thái check-in hôm nay</strong>. Cân nặng, bệnh lý, giáo án và ảnh tiến độ vẫn nằm riêng 100% trên Google Drive của mỗi người.
          </span>
        </div>
      </SurfaceCard>

      {statusMessage && (
        <AlertBanner
          tone={statusMessage.type === 'error' ? 'danger' : 'success'}
          onDismiss={() => setStatusMessage(null)}
        >
          {statusMessage.text}
        </AlertBanner>
      )}

      {/* Incoming Nudges Alert Box */}
      {incomingNudges.filter((n) => !n.read).length > 0 && (
        <SurfaceCard ariaLabel="Lời nhắc tập từ bạn bè" className="space-y-3 border-amber-300 dark:border-amber-700 bg-amber-50/60 dark:bg-amber-950/30">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
            <BellRing className="w-4 h-4 text-amber-700 dark:text-amber-400" />
            <span>Bạn bè đang nhắc bạn tập hôm nay!</span>
          </div>
          <div className="space-y-2.5">
            {incomingNudges
              .filter((n) => !n.read)
              .slice(0, 3)
              .map((nudge) => (
                <div
                  key={nudge.id}
                  className="rounded-xl bg-white dark:bg-[#121A23] border border-amber-200/80 dark:border-amber-800/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {nudge.fromNickname} nhắn bạn:
                    </p>
                    <p className="text-sm text-slate-700 dark:text-slate-300 mt-0.5 leading-snug">
                      “{nudge.message}”
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {onStartWorkoutToday && (
                      <Button
                        variant="primary"
                        size="md"
                        onClick={() => {
                          void handleMarkRead(nudge);
                          onStartWorkoutToday();
                        }}
                      >
                        <span>Vào tập ngay</span>
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() => void handleMarkRead(nudge)}
                    >
                      <span>Đã nhận</span>
                    </Button>
                  </div>
                </div>
              ))}
          </div>
        </SurfaceCard>
      )}

      {/* Multi-squad switcher if user joined more than 1 squad */}
      {isLiveCloud && memberships.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          {memberships.map((m) => (
            <button
              key={m.squadId}
              type="button"
              onClick={() => onSelectSquad(m.squadId)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                activeSquadId === m.squadId
                  ? 'bg-teal-700 dark:bg-teal-600 text-white border-teal-700 dark:border-teal-500'
                  : 'bg-white dark:bg-[#16202B] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
              }`}
            >
              {m.squadName} · <span className="font-mono-num">{m.squadId}</span>
            </button>
          ))}
        </div>
      )}

      {/* Active Squad Board */}
      {effectiveSquad ? (
        <SurfaceCard ariaLabel="Bảng kỷ luật nhóm bạn" className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                <span>Mã phòng</span>
                <span className="font-mono-num font-bold text-teal-700 dark:text-teal-400 tracking-wider">
                  {effectiveSquad.inviteCode}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">
                  {checkedInTodayCount}/{effectiveMembers.length} người đã check-in hôm nay
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                {effectiveSquad.name}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Cam kết chung: {effectiveSquad.weeklyGoalLabel}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button variant="primary" size="md" onClick={handleCopyInvite}>
                {copiedInvite ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Đã sao chép lời mời!</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-4 h-4" />
                    <span>Mời bạn qua Zalo / Link</span>
                  </>
                )}
              </Button>
              <Button
                variant="secondary"
                size="md"
                disabled={isSubmitting}
                onClick={handleLeaveSquad}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Rời nhóm</span>
              </Button>
            </div>
          </div>

          {/* Squad Members Leaderboard */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Thành viên nhóm ({effectiveMembers.length})
              </span>
              <span>Sắp xếp theo chuỗi kỷ luật</span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden">
              {effectiveMembers.map((member, index) => {
                const isMe = member.uid === myUid;
                const checkedInToday = member.lastCheckInDateKey === todayKey;
                const cooldown = canSendNudgeNow(member.uid, cooldownMap);

                return (
                  <div
                    key={member.uid}
                    className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isMe ? 'bg-teal-50/40 dark:bg-teal-950/25' : 'bg-white dark:bg-[#16202B]'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#1E2936] text-slate-800 dark:text-slate-100 font-mono-num font-bold text-sm flex items-center justify-center shrink-0">
                        #{index + 1}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                            {member.nickname}
                            {isMe && ' (Bạn)'}
                          </p>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            · {member.primarySportLabel}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs">
                          <span className="inline-flex items-center gap-1 font-mono-num font-semibold text-teal-700 dark:text-teal-400">
                            <Flame className="w-3.5 h-3.5" />
                            Chuỗi {member.streakDays} ngày
                          </span>
                          <span className="font-mono-num text-slate-500 dark:text-slate-400">
                            Tuần này: {member.weeklyCheckIns} buổi
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              checkedInToday
                                ? 'text-teal-700 dark:text-teal-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {checkedInToday ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Đã tập hôm nay</span>
                              </>
                            ) : (
                              <>
                                <Circle className="w-3.5 h-3.5" />
                                <span>Chưa check-in hôm nay</span>
                              </>
                            )}
                          </span>
                        </div>
                      </div>
                    </div>

                    {!isMe && (
                      <Button
                        variant={checkedInToday ? 'secondary' : 'primary'}
                        size="md"
                        disabled={!cooldown.allowed}
                        onClick={() => {
                          setSelectedPresetMsg(PRESET_NUDGE_MESSAGES[0]);
                          setNudgeTarget(member);
                        }}
                        className="shrink-0"
                      >
                        <BellRing className="w-3.5 h-3.5" />
                        <span>
                          {!cooldown.allowed
                            ? `Đã nhắc (${cooldown.remainingMinutes}p)`
                            : checkedInToday
                              ? 'Cổ vũ bạn'
                              : 'Nhắc bạn tập'}
                        </span>
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent Squad Activity Feed */}
          {effectiveNudges.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Nhịp cổ vũ & nhắc tập gần đây
              </p>
              <div className="space-y-1.5">
                {effectiveNudges.slice(0, 5).map((nudge) => (
                  <p
                    key={nudge.id}
                    className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed"
                  >
                    <strong className="text-slate-800 dark:text-slate-200">
                      {nudge.fromNickname}
                    </strong>{' '}
                    gửi lời nhắc: “{nudge.message}”
                  </p>
                ))}
              </div>
            </div>
          )}
        </SurfaceCard>
      ) : null}

      {/* Create or Join Squad Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SurfaceCard ariaLabel="Tạo nhóm bạn tập mới" className="space-y-4">
          <div className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Tạo phòng tập mới
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Tạo nhóm 2–10 người bạn thân, đồng nghiệp hoặc người thân. Hệ thống cấp ngay mã mời 6 ký tự để chia sẻ qua Zalo / Messenger.
          </p>

          <form onSubmit={handleCreateSquad} className="space-y-3">
            <div>
              <label
                htmlFor="new-squad-name"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Tên nhóm tập
              </label>
              <input
                id="new-squad-name"
                type="text"
                maxLength={60}
                required
                value={newSquadName}
                onChange={(e) => setNewSquadName(e.target.value)}
                placeholder="Ví dụ: Hội Chạy Bộ 6h Sáng"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#16202B] text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="new-squad-goal"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Cam kết chung của nhóm
              </label>
              <input
                id="new-squad-goal"
                type="text"
                maxLength={100}
                required
                value={newSquadGoal}
                onChange={(e) => setNewSquadGoal(e.target.value)}
                placeholder="Ví dụ: Ít nhất 3 buổi/tuần, không bỏ cuộc"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#16202B] text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <Button type="submit" variant="primary" size="md" fullWidth disabled={isSubmitting}>
              <Plus className="w-4 h-4" />
              <span>{isSubmitting ? 'Đang tạo phòng...' : 'Tạo phòng & Lấy mã mời'}</span>
            </Button>
          </form>
        </SurfaceCard>

        <SurfaceCard ariaLabel="Tham gia phòng bằng mã mời" className="space-y-4">
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Tham gia phòng bằng mã 6 ký tự
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Nhập mã phòng bạn bè vừa gửi để vào cùng bảng xếp hạng chuỗi kỷ luật và nhắc nhau tập mỗi ngày.
          </p>

          <form onSubmit={handleJoinSquad} className="space-y-3">
            <div>
              <label
                htmlFor="join-squad-code"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Mã mời phòng (6 ký tự in hoa)
              </label>
              <input
                id="join-squad-code"
                type="text"
                maxLength={6}
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(normalizeInviteCode(e.target.value))}
                placeholder="Ví dụ: K7M9P2"
                className="w-full min-h-[48px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#16202B] text-lg font-mono-num font-bold tracking-widest uppercase text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </div>

            <Button type="submit" variant="secondary" size="md" fullWidth disabled={isSubmitting}>
              <UserPlus className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>{isSubmitting ? 'Đang kết nối phòng...' : 'Vào phòng ngay'}</span>
            </Button>
          </form>

          {effectiveSquad && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>
                Mã phòng hiện tại:{' '}
                <strong className="font-mono-num text-slate-900 dark:text-slate-100">
                  {effectiveSquad.inviteCode}
                </strong>
              </span>
              <button
                type="button"
                onClick={handleCopyInvite}
                className="font-semibold text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Chép mã</span>
              </button>
            </div>
          )}
        </SurfaceCard>
      </div>

      {/* Send Nudge Bottom Sheet */}
      <BottomSheet
        open={Boolean(nudgeTarget)}
        onClose={() => setNudgeTarget(null)}
        title={nudgeTarget ? `Nhắc bạn tập: ${nudgeTarget.nickname}` : 'Nhắc bạn tập'}
        subtitle="Chọn một lời cổ vũ thân thiện (giới hạn 1 lần / 60 phút để tránh làm phiền)"
        footer={
          <Button
            variant="primary"
            size="lg"
            fullWidth
            disabled={isSendingNudge}
            onClick={handleSendNudge}
          >
            <Send className="w-4 h-4" />
            <span>{isSendingNudge ? 'Đang gửi lời nhắc...' : 'Gửi lời nhắc ngay'}</span>
          </Button>
        }
      >
        <div className="space-y-2.5">
          {PRESET_NUDGE_MESSAGES.map((msg) => {
            const selected = selectedPresetMsg === msg;
            return (
              <button
                key={msg}
                type="button"
                aria-pressed={selected}
                onClick={() => setSelectedPresetMsg(msg)}
                className={`w-full text-left p-3.5 rounded-xl border text-xs sm:text-sm leading-relaxed transition-colors cursor-pointer ${
                  selected
                    ? 'border-teal-600 dark:border-teal-400 bg-teal-50/70 dark:bg-teal-950/40 text-slate-900 dark:text-slate-100 font-semibold'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#16202B] text-slate-700 dark:text-slate-300'
                }`}
              >
                “{msg}”
              </button>
            );
          })}
        </div>
      </BottomSheet>
    </div>
  );
}
