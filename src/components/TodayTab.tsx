import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  Compass,
  Dumbbell,
  ExternalLink,
  Flame,
  FolderOpen,
  HardDrive,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  PlayCircle,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Timer,
  Users,
  X,
  Youtube,
} from 'lucide-react';
import {
  calculateDisciplineStreak,
  formatDailyGoalDateLabel,
  getTodayDateKey,
  type DailyGoalData,
} from '../lib/dailyGoal.ts';
import { calculateOverallDisciplineProgress } from '../lib/overallProgress.ts';
import { GEMINI_WEB_APP_URL } from '../lib/personalGeminiBridge.ts';
import type { BrowserNotificationPermission } from '../lib/browserReminder.ts';
import {
  DEFAULT_WRIST_REMINDER_PREFS,
  sendSmartwatchWristReminder,
  type WristReminderPreferences,
} from '../lib/focusWorkoutTools.ts';
import type { DriveWorkspaceFolders } from '../lib/googleDriveStorage.ts';
import type { SmartwatchConnectionData } from '../lib/smartwatch.ts';
import {
  getRecoveryGuideExercises,
  resolveExerciseGuide,
} from '../lib/exerciseGuideCatalog.ts';
import { resolveTodayScheduledDay } from '../services/strategyEngineV2.ts';
import {
  GOAL_LABELS,
  SPORT_LABELS,
  TIME_SLOT_LABELS,
  type ConsentRecord,
  type GoalData,
  type ProfileData,
  type SportOption,
  type WorkoutExercise,
  type WorkoutPlanData,
} from '../shared/types.ts';
import { ExerciseGuideSheet } from './ExerciseGuideSheet.tsx';
import { FocusModeToolkit } from './FocusModeToolkit.tsx';
import { GuidedWorkoutPlayer } from './GuidedWorkoutPlayer.tsx';
import { DailyGoalTracker } from './PlanTab.tsx';
import { QuickOnboardingWizard } from './QuickOnboardingWizard.tsx';
import { AlertBanner, Button, SegmentedControl, SurfaceCard } from './ui/DesignSystem.tsx';

const SPORT_HERO_IMAGES: Record<SportOption, string> = {
  running: '/src/assets/images/hero_running_dawn_1796129436442.jpg',
  gym: '/src/assets/images/hero_gym_strength_1796129437382.jpg',
  home_workout: '/src/assets/images/hero_home_discipline_1796129437286.jpg',
};

interface TodayTabProps {
  uid: string;
  plan: WorkoutPlanData | null;
  planHistory: WorkoutPlanData[];
  profile: ProfileData | null;
  goal: GoalData | null;
  initialProfileForm?: ProfileData;
  initialGoalForm?: GoalData;
  consent?: ConsentRecord;
  aiConsent: boolean;
  isGenerating: boolean;
  generationStageText?: string;
  togglingDayIndex: number | null;
  dailyGoal: DailyGoalData | null;
  monthlyDailyGoals: DailyGoalData[];
  allDailyGoals: DailyGoalData[];
  isSavingDailyGoal: boolean;
  isTogglingDailyGoal: boolean;
  onSaveDailyGoal: (title: string) => Promise<boolean>;
  onToggleDailyGoal: () => Promise<void>;
  onGeneratePlan: () => Promise<void>;
  onCompleteQuickOnboarding?: (payload: {
    profile: ProfileData;
    goal: GoalData;
    consent: ConsentRecord;
  }) => Promise<void>;
  onToggleDayComplete: (planId: number, dayIndex: number) => Promise<void>;
  onGoToPlan: () => void;
  onGoToGoal: () => void;
  onGoToProfile: () => void;
  onGoToGuides?: () => void;
  onGoToBuddies?: () => void;
  buddySummary?: {
    squadName: string | null;
    checkedInToday: number;
    totalMembers: number;
    unreadNudges: number;
  };
  isFocusMode?: boolean;
  onToggleFocusMode?: () => void;
  driveFolders?: DriveWorkspaceFolders | null;
  isDriveConnected?: boolean;
  driveImagesCount?: number;
  onOpenDriveVault?: () => void;
  smartwatchConnection?: SmartwatchConnectionData | null;
  isSavingSmartwatch?: boolean;
  reminderTime?: string;
  onSaveSmartwatchConnection?: (input: Partial<SmartwatchConnectionData>) => Promise<boolean>;
  notificationPermission?: BrowserNotificationPermission;
  onRequestNotificationPermission?: () => Promise<void>;
}

const CATEGORY_LABELS: Record<string, string> = {
  training: 'Tập luyện',
  recovery: 'Phục hồi',
  discipline: 'Kỷ luật',
  measurement: 'Đo lường',
};

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function DisciplineProgressRing({
  percent,
  label,
}: {
  percent: number;
  label: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex items-center gap-3 shrink-0 bg-white/10 backdrop-blur-sm border border-white/15 rounded-2xl px-3.5 py-2.5">
      <div className="relative w-[68px] h-[68px] flex items-center justify-center">
        <svg className="w-[68px] h-[68px] -rotate-90" viewBox="0 0 72 72" aria-hidden="true">
          <circle
            cx="36"
            cy="36"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.18)"
            strokeWidth="5"
          />
          <circle
            cx="36"
            cy="36"
            r={radius}
            fill="none"
            stroke="#2dd4bf"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className="transition-all duration-300"
          />
        </svg>
        <span className="absolute text-sm font-mono-num font-bold text-white">{clamped}%</span>
      </div>
      <div className="pr-1">
        <p className="text-[11px] text-teal-200 font-medium">{label}</p>
        <p className="text-xs text-slate-200 mt-0.5">Nhịp kỷ luật tuần</p>
      </div>
    </div>
  );
}

export function TodayTab({
  uid,
  plan,
  planHistory,
  profile,
  goal,
  initialProfileForm,
  initialGoalForm,
  consent,
  aiConsent,
  isGenerating,
  generationStageText,
  togglingDayIndex,
  dailyGoal,
  monthlyDailyGoals,
  allDailyGoals,
  isSavingDailyGoal,
  isTogglingDailyGoal,
  onSaveDailyGoal,
  onToggleDailyGoal,
  onGeneratePlan,
  onCompleteQuickOnboarding,
  onToggleDayComplete,
  onGoToPlan,
  onGoToGoal,
  onGoToProfile,
  onGoToGuides,
  onGoToBuddies,
  buddySummary,
  isFocusMode = false,
  onToggleFocusMode,
  driveFolders = null,
  isDriveConnected = false,
  driveImagesCount = 0,
  onOpenDriveVault,
  smartwatchConnection = null,
  isSavingSmartwatch = false,
  reminderTime = '07:00',
  onSaveSmartwatchConnection,
  notificationPermission = 'default',
  onRequestNotificationPermission,
}: TodayTabProps) {
  const todayDateKey = getTodayDateKey();
  const todayLabel = formatDailyGoalDateLabel(todayDateKey);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [focusViewMode, setFocusViewMode] = useState<'guided' | 'checklist'>('guided');
  const [guidedExercise, setGuidedExercise] = useState<WorkoutExercise | null>(null);
  const [guidedInitialTab, setGuidedInitialTab] = useState<'visual' | 'video'>('visual');
  const [failedThumbKeys, setFailedThumbKeys] = useState<Record<string, boolean>>({});
  const recoveryGuides = useMemo(() => getRecoveryGuideExercises(), []);

  const openExerciseGuide = (exercise: WorkoutExercise, tab: 'visual' | 'video' = 'visual') => {
    setGuidedInitialTab(tab);
    setGuidedExercise(exercise);
  };

  const streak = useMemo(() => calculateDisciplineStreak(monthlyDailyGoals), [monthlyDailyGoals]);
  const overallMetrics = useMemo(
    () =>
      calculateOverallDisciplineProgress({
        plans: planHistory,
        allDailyGoals,
        goalDurationWeeks: goal?.durationWeeks ?? plan?.durationWeeks ?? 8,
      }),
    [planHistory, allDailyGoals, goal?.durationWeeks, plan?.durationWeeks]
  );

  const commitmentStorageKey = `adc_daily_commitments_${uid}_${plan?.id ?? 'none'}_${todayDateKey}`;
  const sessionExercisesStorageKey = `adc_focus_exercises_${uid}_${plan?.id ?? 'none'}_${todayDateKey}`;

  const [checkedTaskIds, setCheckedTaskIds] = useState<string[]>([]);
  const [checkedExerciseIndices, setCheckedExerciseIndices] = useState<number[]>([]);
  const [restTimer, setRestTimer] = useState<{
    exerciseName: string;
    totalSeconds: number;
    remainingSeconds: number;
    running: boolean;
  } | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(commitmentStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          setCheckedTaskIds(parsed.filter((id): id is string => typeof id === 'string'));
          return;
        }
      }
    } catch {
      // Ignore storage errors
    }
    setCheckedTaskIds([]);
  }, [commitmentStorageKey]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(sessionExercisesStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          setCheckedExerciseIndices(
            parsed.filter((idx): idx is number => typeof idx === 'number' && Number.isInteger(idx))
          );
          return;
        }
      }
    } catch {
      // Ignore storage errors
    }
    setCheckedExerciseIndices([]);
  }, [sessionExercisesStorageKey]);

  const [wristReminderPrefs, setWristReminderPrefs] = useState<WristReminderPreferences>(() => {
    try {
      const raw = window.localStorage.getItem('adc_wrist_reminder_prefs_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<WristReminderPreferences>;
        return { ...DEFAULT_WRIST_REMINDER_PREFS, ...parsed };
      }
    } catch {
      // Ignore storage error
    }
    return DEFAULT_WRIST_REMINDER_PREFS;
  });

  const [focusLiveSummary, setFocusLiveSummary] = useState<{
    metronomeRunning: boolean;
    metronomeBpm: number;
    liveHeartRate: number | null;
    watchConnectedName: string | null;
  }>({
    metronomeRunning: false,
    metronomeBpm: 60,
    liveHeartRate: null,
    watchConnectedName: null,
  });

  const handleUpdateWristReminderPrefs = (next: WristReminderPreferences) => {
    setWristReminderPrefs(next);
    try {
      window.localStorage.setItem('adc_wrist_reminder_prefs_v1', JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  };

  useEffect(() => {
    if (!restTimer || !restTimer.running || restTimer.remainingSeconds <= 0) {
      return;
    }
    const timerId = window.setInterval(() => {
      setRestTimer((prev) => {
        if (!prev || !prev.running) return prev;
        if (prev.remainingSeconds <= 1) {
          if (wristReminderPrefs.enabled && wristReminderPrefs.notifyOnRestComplete) {
            sendSmartwatchWristReminder({
              title: 'Hết giờ nghỉ · Vào hiệp tiếp theo!',
              body: `Đã hết thời gian nghỉ cho bài "${prev.exerciseName}". Sẵn sàng tiếp tục đúng nhịp kỷ luật.`,
              tag: `adc-rest-complete-${Date.now()}`,
              vibrate: wristReminderPrefs.vibrateDevice,
            });
          }
          return { ...prev, remainingSeconds: 0, running: false };
        }
        return { ...prev, remainingSeconds: prev.remainingSeconds - 1 };
      });
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [
    restTimer?.running,
    restTimer?.remainingSeconds,
    wristReminderPrefs.enabled,
    wristReminderPrefs.notifyOnRestComplete,
    wristReminderPrefs.vibrateDevice,
  ]);

  useEffect(() => {
    if (!isFocusMode) {
      setRestTimer(null);
    }
  }, [isFocusMode]);

  const activePrimarySport: SportOption = plan?.sport ?? goal?.sport ?? 'home_workout';
  const heroImageUrl = SPORT_HERO_IMAGES[activePrimarySport] ?? SPORT_HERO_IMAGES.home_workout;

  useEffect(() => {
    setHeroImgFailed(false);
  }, [heroImageUrl]);

  const toggleCommitmentTask = (taskId: string) => {
    setCheckedTaskIds((prev) => {
      const next = prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId];
      try {
        window.localStorage.setItem(commitmentStorageKey, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const toggleSessionExercise = (idx: number) => {
    setCheckedExerciseIndices((prev) => {
      const next = prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx];
      try {
        window.localStorage.setItem(sessionExercisesStorageKey, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const startRestTimer = (exerciseName: string, restSeconds: number) => {
    const safeSeconds = Math.max(15, Math.min(600, Math.round(restSeconds || 60)));
    setRestTimer({
      exerciseName,
      totalSeconds: safeSeconds,
      remainingSeconds: safeSeconds,
      running: true,
    });
  };

  if (!plan) {
    const canGenerate = Boolean(profile && goal && aiConsent);
    return (
      <div className="space-y-5">
        {onCompleteQuickOnboarding && initialProfileForm && initialGoalForm && consent ? (
          <QuickOnboardingWizard
            initialProfile={profile ?? initialProfileForm}
            initialGoal={goal ?? initialGoalForm}
            initialConsent={consent}
            isGenerating={isGenerating}
            generationStageText={generationStageText}
            onCompleteOnboarding={onCompleteQuickOnboarding}
            onOpenDetailedSetup={onGoToProfile}
          />
        ) : (
          <section
            aria-label="Khởi động hệ thống kỷ luật"
            className="relative rounded-3xl overflow-hidden bg-slate-900 border border-slate-200/90 dark:border-slate-800 min-h-[260px] sm:min-h-[300px]"
          >
            {!heroImgFailed ? (
              <img
                src={heroImageUrl}
                alt="Không gian tập luyện kỷ luật buổi sáng"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="absolute inset-0 w-full h-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900" />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/78 to-slate-950/45" />

            <div className="relative p-6 sm:p-8 flex flex-col justify-between gap-6 text-white min-h-[260px] sm:min-h-[300px]">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-teal-200 font-medium">
                <span>Bảng điều khiển trung tâm</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">Hôm nay {todayLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{isDriveConnected ? 'Đã liên kết Google Drive' : 'Chế độ Cục bộ'}</span>
              </div>

              <div className="max-w-2xl">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance">
                  Khởi động hệ thống kỷ luật cá nhân của bạn
                </h1>
                <p className="text-sm text-slate-200 mt-2.5 leading-relaxed">
                  {canGenerate
                    ? 'Hồ sơ và mục tiêu của bạn đã sẵn sàng. Bấm 1 chạm để Gemini AI tạo chiến lược và lưu thẳng vào Google Drive của bạn.'
                    : 'Hoàn tất hồ sơ thể chất và mục tiêu cá nhân để Gemini AI xây dựng chiến lược nhiều giai đoạn, đồng bộ thẳng lên Google Drive riêng của bạn.'}
                </p>

                <div className="mt-5 flex flex-wrap gap-2.5">
                  {canGenerate ? (
                    <Button variant="primary" size="lg" onClick={onGeneratePlan} disabled={isGenerating}>
                      <Sparkles className="w-4 h-4" />
                      <span>
                        {isGenerating
                          ? generationStageText || 'Đang xây dựng chiến lược AI...'
                          : 'Tạo chiến lược AI ngay'}
                      </span>
                    </Button>
                  ) : (
                    <>
                      {!profile && (
                        <Button variant="primary" size="lg" onClick={onGoToProfile}>
                          1. Điền Hồ sơ thể chất
                        </Button>
                      )}
                      <Button variant="secondary" size="lg" onClick={onGoToGoal}>
                        {profile ? 'Thiết lập Mục tiêu & Tạo chiến lược' : '2. Thiết lập Mục tiêu'}
                      </Button>
                    </>
                  )}
                  {onGoToGuides && (
                    <button
                      type="button"
                      onClick={onGoToGuides}
                      className="min-h-[48px] px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-xs border border-white/25 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
                    >
                      <Dumbbell className="w-4 h-4 text-teal-300" />
                      <span>Xem kho hướng dẫn &amp; Video</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7">
            <DailyGoalTracker
              dailyGoal={dailyGoal}
              isSaving={isSavingDailyGoal}
              isToggling={isTogglingDailyGoal}
              onSave={onSaveDailyGoal}
              onToggle={onToggleDailyGoal}
            />
          </div>

          <div className="lg:col-span-5">
            <SurfaceCard ariaLabel="Lối tắt Nhóm bạn tập & Google Drive" className="space-y-3.5">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Bạn bè cùng tập & Kho riêng Google Drive
                </h2>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Tạo phòng 2–10 người bạn để theo dõi chuỗi ngày và nhắc nhau tập mỗi ngày. Mọi dữ liệu sức khỏe cá nhân vẫn lưu riêng trên Google Drive của bạn.
              </p>
              <div className="flex flex-wrap gap-2">
                {onGoToBuddies && (
                  <Button variant="primary" size="md" onClick={onGoToBuddies}>
                    <Users className="w-3.5 h-3.5" />
                    <span>Mở phòng Bạn bè</span>
                  </Button>
                )}
                {onOpenDriveVault && (
                  <Button variant="secondary" size="md" onClick={onOpenDriveVault}>
                    <FolderOpen className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                    <span>Kho Google Drive</span>
                  </Button>
                )}
              </div>
            </SurfaceCard>
          </div>
        </div>
      </div>
    );
  }

  const resolvedToday = resolveTodayScheduledDay(plan.scheduleJson, plan.strategyV2);
  const todayWorkout = resolvedToday.day;
  const scheduledMeta = resolvedToday.scheduledDay;
  const completedDays = Array.isArray(plan.completedDays) ? plan.completedDays : [];
  const isTodayCheckedIn = todayWorkout ? completedDays.includes(todayWorkout.dayIndex) : false;

  const workoutDays = plan.scheduleJson.filter((d) => !d.isRestDay);
  const checkedInWorkouts = workoutDays.filter((d) => completedDays.includes(d.dayIndex)).length;
  const weeklyCheckInPercent =
    workoutDays.length > 0 ? Math.round((checkedInWorkouts / workoutDays.length) * 100) : 0;

  const strategy = plan.strategyV2;
  const activePhase = strategy?.phases[0] ?? null;
  const activeSports =
    Array.isArray(plan.sports) && plan.sports.length > 0 ? plan.sports : [plan.sport];
  const sportsLabel = activeSports.map((s) => SPORT_LABELS[s]?.label ?? s).join(' + ');
  const timeWindow =
    scheduledMeta?.timeWindow ??
    (strategy
      ? TIME_SLOT_LABELS[strategy.calendarContext.preferredTimeSlot]?.window
      : '18:00–20:00');
  const timezone = strategy?.calendarContext.timezone ?? 'Asia/Ho_Chi_Minh';
  const commitments =
    resolvedToday.tasks.length > 0
      ? resolvedToday.tasks
      : (strategy?.dailyCommitments ?? []).slice(0, 4);
  const completedCommitmentsCount = commitments.filter((t) => checkedTaskIds.includes(t.id)).length;

  // Dedicated mobile-optimized distraction-free Focus Mode view (Light & Dark)
  if (isFocusMode && todayWorkout) {
    const totalExercises = todayWorkout.exercises.length;
    const markedExercisesCount = checkedExerciseIndices.filter(
      (idx) => idx >= 0 && idx < totalExercises
    ).length;

    return (
      <div className="max-w-3xl mx-auto space-y-4 ds-fade-in">
        <div
          role="region"
          aria-label="Thanh điều khiển chế độ tập trung"
          className="sticky top-0 z-30 -mx-4 sm:-mx-6 px-4 sm:px-6 h-14 bg-[#F6F7F8]/95 dark:bg-[#0B1117]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-x-2 text-xs text-slate-600 dark:text-slate-400 truncate">
              <span className="font-semibold text-teal-800 dark:text-teal-400 whitespace-nowrap">
                Chế độ tập trung
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{todayWorkout.dayLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num whitespace-nowrap">{todayWorkout.estimatedMinutes}p</span>
              {focusLiveSummary.metronomeRunning && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num font-semibold text-teal-700 dark:text-teal-400 whitespace-nowrap">
                    {focusLiveSummary.metronomeBpm} BPM
                  </span>
                </>
              )}
              {focusLiveSummary.liveHeartRate !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num font-semibold text-rose-600 dark:text-rose-400 whitespace-nowrap">
                    {focusLiveSummary.liveHeartRate} ♥
                  </span>
                </>
              )}
            </div>
          </div>

          {onToggleFocusMode && (
            <Button variant="secondary" size="md" onClick={onToggleFocusMode}>
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Thoát tập trung</span>
            </Button>
          )}
        </div>

        <SegmentedControl<'guided' | 'checklist'>
          ariaLabel="Chọn kiểu dẫn tập từng bài hoặc danh sách tổng"
          value={focusViewMode}
          onChange={setFocusViewMode}
          fullWidth
          options={[
            { value: 'guided', label: 'Dẫn tập từng bài (Ảnh + Giọng Việt)' },
            { value: 'checklist', label: 'Danh sách tổng & Nghỉ' },
          ]}
        />

        <FocusModeToolkit
          plan={plan}
          profile={profile}
          todayTitle={todayWorkout.title}
          reminderTime={reminderTime}
          smartwatchConnection={smartwatchConnection}
          isSavingSmartwatch={isSavingSmartwatch}
          onSaveSmartwatchConnection={
            onSaveSmartwatchConnection ?? (async () => false)
          }
          notificationPermission={notificationPermission}
          onRequestNotificationPermission={
            onRequestNotificationPermission ?? (async () => {})
          }
          wristReminderPrefs={wristReminderPrefs}
          onWristReminderPrefsChange={handleUpdateWristReminderPrefs}
          onLiveStatusSummaryChange={setFocusLiveSummary}
        />

        {focusViewMode === 'guided' ? (
          <GuidedWorkoutPlayer
            day={todayWorkout}
            sport={plan.sport}
            streakDays={streak.currentStreakDays}
            isTodayCheckedIn={isTodayCheckedIn}
            isCheckingIn={togglingDayIndex === todayWorkout.dayIndex}
            wristReminderPrefs={wristReminderPrefs}
            onCheckInToday={() => onToggleDayComplete(plan.id, todayWorkout.dayIndex)}
            onOpenExerciseGuide={(ex) => setGuidedExercise(ex)}
            onExitFocusMode={onToggleFocusMode}
          />
        ) : (
          <>
            {restTimer && (
              <section
                role="status"
                aria-label="Đồng hồ đếm ngược thời gian nghỉ"
                className="rounded-2xl border border-teal-300 dark:border-teal-800 bg-teal-50/90 dark:bg-teal-950/60 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ds-fade-in"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-teal-900 dark:text-teal-200 truncate">
                    {restTimer.remainingSeconds === 0
                      ? `Hết giờ nghỉ · Sẵn sàng cho hiệp tiếp theo (${restTimer.exerciseName})`
                      : `Đang nghỉ giữa hiệp · ${restTimer.exerciseName}`}
                  </p>
                  <p className="text-2xl font-mono-num font-bold text-teal-950 dark:text-teal-100 tracking-tight mt-0.5">
                    {formatCountdown(restTimer.remainingSeconds)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {restTimer.remainingSeconds > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setRestTimer((prev) => (prev ? { ...prev, running: !prev.running } : null))
                      }
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#121A23] border border-teal-300 dark:border-teal-700 text-teal-900 dark:text-teal-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      {restTimer.running ? (
                        <>
                          <Pause className="w-3.5 h-3.5" />
                          <span>Tạm dừng</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          <span>Tiếp tục</span>
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setRestTimer((prev) =>
                        prev
                          ? { ...prev, remainingSeconds: prev.totalSeconds, running: true }
                          : null
                      )
                    }
                    aria-label="Đặt lại đồng hồ nghỉ"
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-white dark:bg-[#121A23] border border-teal-300 dark:border-teal-700 text-teal-900 dark:text-teal-200 inline-flex items-center justify-center cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRestTimer(null)}
                    aria-label="Đóng đồng hồ nghỉ"
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-white dark:bg-[#121A23] border border-teal-300 dark:border-teal-700 text-teal-900 dark:text-teal-200 inline-flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </section>
            )}

            <SurfaceCard ariaLabel="Nội dung buổi tập chế độ tập trung" className="space-y-5">
              <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                  <span>{sportsLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">Khung {timeWindow}</span>
                  <span aria-hidden="true">·</span>
                  <span>Cường độ {todayWorkout.intensity}</span>
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight mt-1 text-balance">
                  {todayWorkout.title}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
                  Trọng tâm: {todayWorkout.focusArea}
                </p>
              </div>

              {!todayWorkout.isRestDay && todayWorkout.warmup && (
                <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    01. Khởi động
                  </p>
                  <p className="text-sm text-slate-700 dark:text-slate-300 mt-1 leading-relaxed">
                    {todayWorkout.warmup}
                  </p>
                </div>
              )}

              {todayWorkout.isRestDay ? (
                <div className="space-y-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">Phục hồi chủ động</p>
                  <p>
                    Hôm nay là ngày phục hồi trong chiến lược. Hãy tập trung giãn cơ nhẹ, bổ sung đủ nước và nghỉ ngơi chất lượng để cơ thể phục hồi hoàn toàn cho buổi tập tiếp theo.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      02. Danh sách bài tập chính ({totalExercises} bài)
                    </p>
                    <span className="text-xs font-mono-num text-teal-700 dark:text-teal-400 font-medium">
                      Đã đánh dấu trong phiên: {markedExercisesCount}/{totalExercises}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {todayWorkout.exercises.map((ex, idx) => {
                      const isMarked = checkedExerciseIndices.includes(idx);
                      return (
                        <div key={`${ex.name}-${idx}`} className="py-3.5 first:pt-1 last:pb-1 space-y-2.5">
                          <div className="flex items-start gap-3">
                            <button
                              type="button"
                              onClick={() => toggleSessionExercise(idx)}
                              aria-pressed={isMarked}
                              aria-label={
                                isMarked
                                  ? `Bỏ đánh dấu ${ex.name} trong phiên`
                                  : `Đánh dấu đã thực hiện ${ex.name} trong phiên`
                              }
                              className="min-h-[44px] min-w-[44px] -ml-2 -mt-1.5 flex items-center justify-center rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/80 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400"
                            >
                              {isMarked ? (
                                <CheckCircle2 className="w-6 h-6 text-teal-700 dark:text-teal-400" />
                              ) : (
                                <Circle className="w-6 h-6 text-slate-300 dark:text-slate-600" />
                              )}
                            </button>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                                <h2
                                  className={`text-base font-bold tracking-tight ${
                                    isMarked
                                      ? 'line-through text-slate-400 dark:text-slate-500'
                                      : 'text-slate-900 dark:text-slate-100'
                                  }`}
                                >
                                  <span className="font-mono-num text-teal-700 dark:text-teal-400 mr-1.5">
                                    {String(idx + 1).padStart(2, '0')}.
                                  </span>
                                  {ex.name}
                                </h2>
                                <span className="text-sm font-mono-num font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                                  {ex.sets} · {ex.repsOrDuration}
                                </span>
                              </div>

                              {ex.note && (
                                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                                  {ex.note}
                                </p>
                              )}

                              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                                  Nghỉ tiêu chuẩn: {ex.restSeconds}s
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setGuidedExercise(ex)}
                                    className="min-h-[44px] px-3 py-2 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    <PlayCircle className="w-3.5 h-3.5" />
                                    <span>Hướng dẫn</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => startRestTimer(ex.name, ex.restSeconds)}
                                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1A2430] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                                  >
                                    <Timer className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                                    <span className="font-mono-num">Nghỉ {ex.restSeconds}s</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
                    Dấu tích từng bài giúp bạn theo dõi nhịp tập trực tiếp trong phiên; tiến độ kỷ luật chính thức được ghi nhận khi bạn bấm Check-in buổi tập ở thanh bên dưới.
                  </p>
                </div>
              )}

              {!todayWorkout.isRestDay && todayWorkout.cooldown && (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    03. Thả lỏng & Giãn cơ
                  </p>
                  <p className="text-sm text-slate-700 dark:text-slate-300 mt-1 leading-relaxed">
                    {todayWorkout.cooldown}
                  </p>
                </div>
              )}

              <div className="rounded-xl bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/70 px-4 py-3 text-xs text-amber-950 dark:text-amber-100 leading-relaxed flex items-start gap-2">
                {plan.cautiousMode ? (
                  <ShieldAlert className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                )}
                <span>
                  <strong className="font-semibold">An toàn hôm nay: </strong>
                  {todayWorkout.safetyNote}
                </span>
              </div>
            </SurfaceCard>
          </>
        )}

        <ExerciseGuideSheet
          open={Boolean(guidedExercise)}
          onClose={() => setGuidedExercise(null)}
          exercise={guidedExercise}
          sport={plan.sport}
          initialTab={guidedInitialTab}
        />

        {/* Ergonomic Thumb-Zone Sticky Bottom Action Bar */}
        <div className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0F1720]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-4 py-3 pb-safe">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
            {!todayWorkout.isRestDay && (
              <div className="shrink-0">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Nhịp phiên tập</p>
                <p className="text-sm font-mono-num font-bold text-slate-900 dark:text-slate-100">
                  {markedExercisesCount}/{totalExercises} bài
                </p>
              </div>
            )}

            <button
              type="button"
              disabled={togglingDayIndex === todayWorkout.dayIndex}
              onClick={() => onToggleDayComplete(plan.id, todayWorkout.dayIndex)}
              className={`flex-1 min-h-[48px] px-4 py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap transition-all active:scale-[0.98] cursor-pointer disabled:opacity-60 ${
                isTodayCheckedIn
                  ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-900 dark:text-teal-200 border border-teal-300 dark:border-teal-700'
                  : 'bg-teal-700 dark:bg-teal-600 text-white hover:bg-teal-800 dark:hover:bg-teal-500'
              }`}
            >
              {isTodayCheckedIn ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                  <span>Đã check-in hoàn thành hôm nay</span>
                </>
              ) : (
                <>
                  <Circle className="w-4 h-4 shrink-0" />
                  <span>Check-in hoàn thành hôm nay</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {(plan.isSimulated || plan.aiProvider === 'mock') && (
        <AlertBanner tone="warning" title="Kế hoạch tạo cục bộ (có thể thay thế bằng gemini.google.com)">
          Kế hoạch hiện tại được khởi tạo từ bộ khung chiến lược chuẩn nội bộ. Bạn có thể chuyển sang tab Mục tiêu để dùng chính tài khoản gemini.google.com của mình tạo hoặc tinh chỉnh kế hoạch.
        </AlertBanner>
      )}

      {/* Cinematic Sport-Matched Hero Banner + Circular Progress Ring */}
      <section
        aria-label="Tổng quan kỷ luật hôm nay"
        className="relative rounded-3xl overflow-hidden bg-slate-900 border border-slate-200/90 dark:border-slate-800"
      >
        {!heroImgFailed ? (
          <img
            src={heroImageUrl}
            alt={`Ảnh cảm hứng bộ môn ${sportsLabel}`}
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900" />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/75 to-slate-950/50" />

        <div className="relative p-5 sm:p-8 space-y-6 text-white">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-teal-200 font-medium">
                <span className="font-mono-num">Hôm nay {todayLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{timezone}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">v{plan.versionNumber ?? 1}</span>
                {activePhase && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      Giai đoạn {activePhase.phaseNumber}/{strategy?.phases.length ?? 1}
                    </span>
                  </>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance">
                {profile?.fullName
                  ? `Trọng tâm kỷ luật hôm nay, ${profile.fullName}`
                  : 'Trọng tâm kỷ luật hôm nay'}
              </h1>

              <p className="text-xs sm:text-sm text-slate-200">
                {sportsLabel} · {GOAL_LABELS[plan.goalType]?.label ?? plan.goalType} ({plan.durationWeeks}{' '}
                tuần)
              </p>
            </div>

            <DisciplineProgressRing
              percent={weeklyCheckInPercent}
              label={`${checkedInWorkouts}/${workoutDays.length} buổi tuần này`}
            />
          </div>

          {/* Action Strip */}
          <div className="flex flex-wrap items-center gap-2.5">
            {onToggleFocusMode && todayWorkout && (
              <Button variant="primary" size="lg" onClick={onToggleFocusMode}>
                <PlayCircle className="w-4 h-4" />
                <span>Bắt đầu tập cùng HLV</span>
              </Button>
            )}

            {onGoToGuides && (
              <button
                type="button"
                onClick={onGoToGuides}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-xs border border-white/25 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
              >
                <Dumbbell className="w-4 h-4 text-teal-300" />
                <span>Kho hướng dẫn &amp; Video</span>
              </button>
            )}

            <button
              type="button"
              onClick={onGoToPlan}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-xs border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
            >
              <CalendarDays className="w-4 h-4 text-teal-300" />
              <span>Toàn bộ lộ trình</span>
            </button>

            {driveFolders ? (
              <a
                href={driveFolders.rootFolderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-xs border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
              >
                <FolderOpen className="w-4 h-4 text-teal-300" />
                <span>Mở thư mục Drive</span>
                <ExternalLink className="w-3 h-3 opacity-80" />
              </a>
            ) : (
              onOpenDriveVault && (
                <button
                  type="button"
                  onClick={onOpenDriveVault}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-xs border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
                >
                  <HardDrive className="w-4 h-4 text-teal-300" />
                  <span>Kết nối Google Drive</span>
                </button>
              )
            )}
          </div>

          {/* Clean Full-Width 4-KPI Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-white/15">
            <div>
              <p className="text-[11px] text-slate-300 flex items-center gap-1">
                <Flame className="w-3.5 h-3.5 text-teal-300" />
                <span>Chuỗi kỷ luật</span>
              </p>
              <p className="mt-1 text-lg sm:text-xl font-mono-num font-bold text-white">
                {streak.currentStreakDays} ngày
              </p>
            </div>

            <div>
              <p className="text-[11px] text-slate-300">Check-in tuần này</p>
              <p className="mt-1 text-lg sm:text-xl font-mono-num font-bold text-teal-300">
                {checkedInWorkouts}/{workoutDays.length} buổi
              </p>
            </div>

            <div>
              <p className="text-[11px] text-slate-300">Tuần duy trì kỷ luật</p>
              <p className="mt-1 text-lg sm:text-xl font-mono-num font-bold text-white">
                {overallMetrics.disciplinedWeeksCount} tuần
              </p>
            </div>

            <div>
              <p className="text-[11px] text-slate-300">Chế độ an toàn</p>
              <p
                className={`mt-1 text-sm sm:text-base font-bold ${
                  plan.cautiousMode ? 'text-amber-300' : 'text-teal-300'
                }`}
              >
                {plan.cautiousMode ? 'Thận trọng' : 'Tiêu chuẩn'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Spacious Desktop 2-Column Editorial Grid / Thumb-Friendly Mobile Stack */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-5">
          {/* Today's Workout Mission Card */}
          {todayWorkout && (
            <SurfaceCard ariaLabel="Buổi tập trọng tâm hôm nay" className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {todayWorkout.dayLabel}
                    </span>
                    {scheduledMeta?.dateKey && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">
                          {formatDailyGoalDateLabel(scheduledMeta.dateKey)}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      Khung {timeWindow}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">{todayWorkout.estimatedMinutes} phút</span>
                    <span aria-hidden="true">·</span>
                    <span>Cường độ {todayWorkout.intensity}</span>
                  </div>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                    {todayWorkout.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Trọng tâm: {todayWorkout.focusArea}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={togglingDayIndex === todayWorkout.dayIndex}
                  onClick={() => onToggleDayComplete(plan.id, todayWorkout.dayIndex)}
                  className={`min-h-[48px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-60 ${
                    isTodayCheckedIn
                      ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 border border-teal-300 dark:border-teal-700'
                      : 'bg-teal-700 dark:bg-teal-600 text-white hover:bg-teal-800 dark:hover:bg-teal-500'
                  }`}
                >
                  {isTodayCheckedIn ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                      <span>Đã check-in hôm nay</span>
                    </>
                  ) : (
                    <>
                      <Circle className="w-4 h-4" />
                      <span>Check-in ngày hôm nay</span>
                    </>
                  )}
                </button>
              </div>

              {strategy?.todayDirective && (
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {strategy.todayDirective}
                </p>
              )}

              {todayWorkout.isRestDay ? (
                <div className="space-y-3">
                  <div className="rounded-xl bg-slate-50 dark:bg-[#1A2430] border border-slate-200/70 dark:border-slate-800 p-4 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    Hôm nay là ngày phục hồi chủ động trong chiến lược. Bạn có thể tập 10 phút giãn cơ nhẹ dưới đây hoặc xem trước kỹ thuật cho buổi tập tiếp theo.
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {recoveryGuides.map((item, idx) => {
                      const thumbKey = `rest-${idx}-${item.guide.id}`;
                      const exStub: WorkoutExercise = {
                        name: item.name,
                        sets: item.sets,
                        repsOrDuration: item.repsOrDuration,
                        restSeconds: item.restSeconds,
                        note: item.note,
                      };
                      return (
                        <div
                          key={item.name}
                          className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#16202B] overflow-hidden flex flex-col"
                        >
                          <button
                            type="button"
                            onClick={() => openExerciseGuide(exStub, 'visual')}
                            className="relative aspect-[16/9] w-full bg-slate-900 overflow-hidden text-left cursor-pointer group"
                          >
                            {!failedThumbKeys[thumbKey] ? (
                              <img
                                src={item.guide.imageUrl}
                                alt={item.guide.imageAlt}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedThumbKeys((prev) => ({ ...prev, [thumbKey]: true }))
                                }
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-teal-950 text-teal-300">
                                <Dumbbell className="w-6 h-6" />
                              </div>
                            )}
                            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent p-3 text-white">
                              <p className="text-xs font-bold leading-snug">{item.name}</p>
                              <p className="text-[11px] font-mono-num text-teal-200">
                                {item.sets} · {item.repsOrDuration}
                              </p>
                            </div>
                          </button>
                          <div className="p-2.5 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openExerciseGuide(exStub, 'visual')}
                              className="flex-1 min-h-[40px] px-2.5 py-1.5 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <PlayCircle className="w-3.5 h-3.5" />
                              <span>Hướng dẫn</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openExerciseGuide(exStub, 'video')}
                              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121A23] text-slate-800 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Youtube className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                              <span>Video</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {onGoToGuides && (
                    <button
                      type="button"
                      onClick={onGoToGuides}
                      className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>Mở toàn bộ kho hướng dẫn &amp; video bài tập</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      Bài tập &amp; Hướng dẫn trực quan ({todayWorkout.exercises.length} động tác)
                    </span>
                    <div className="flex items-center gap-3">
                      {onToggleFocusMode && (
                        <button
                          type="button"
                          onClick={onToggleFocusMode}
                          className="text-teal-700 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300 font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>Vào chế độ HLV dẫn</span>
                        </button>
                      )}
                      {onGoToGuides && (
                        <button
                          type="button"
                          onClick={onGoToGuides}
                          className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>Kho hướng dẫn</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="space-y-2.5">
                    {todayWorkout.exercises.slice(0, 6).map((ex, idx) => {
                      const guide = resolveExerciseGuide(ex.name, plan.sport);
                      const thumbKey = `ex-${idx}-${guide.id}`;
                      return (
                        <div
                          key={`${ex.name}-${idx}`}
                          className="p-2.5 sm:p-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#16202B] flex flex-col sm:flex-row sm:items-center gap-3"
                        >
                          <button
                            type="button"
                            onClick={() => openExerciseGuide(ex, 'visual')}
                            className="relative w-full sm:w-28 aspect-[16/9] sm:aspect-[4/3] rounded-xl overflow-hidden bg-slate-900 shrink-0 group cursor-pointer"
                            aria-label={`Xem hình ảnh và kỹ thuật ${ex.name}`}
                          >
                            {!failedThumbKeys[thumbKey] ? (
                              <img
                                src={guide.imageUrl}
                                alt={guide.imageAlt}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedThumbKeys((prev) => ({ ...prev, [thumbKey]: true }))
                                }
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-teal-950 text-teal-300">
                                <Dumbbell className="w-5 h-5" />
                              </div>
                            )}
                            <span className="absolute bottom-1.5 right-1.5 w-7 h-7 rounded-full bg-slate-950/75 text-white flex items-center justify-center">
                              <Play className="w-3.5 h-3.5 fill-current" />
                            </span>
                          </button>

                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                              <span className="font-mono-num text-teal-700 dark:text-teal-400 mr-1.5">
                                0{idx + 1}.
                              </span>
                              {ex.name}
                            </p>
                            <p className="font-mono-num text-xs text-slate-600 dark:text-slate-400">
                              {ex.sets} · {ex.repsOrDuration} · Nghỉ {ex.restSeconds}s
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              Nhóm cơ: {guide.targetMuscles.join(' · ')}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => openExerciseGuide(ex, 'visual')}
                              className="flex-1 sm:flex-none min-h-[42px] px-3 py-2 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 hover:bg-teal-100/80 dark:hover:bg-teal-950/70 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                            >
                              <PlayCircle className="w-3.5 h-3.5" />
                              <span>Ảnh &amp; Kỹ thuật</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openExerciseGuide(ex, 'video')}
                              className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121A23] hover:bg-slate-100 dark:hover:bg-[#1D2A38] text-slate-800 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                            >
                              <Youtube className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                              <span>Video</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/70 px-4 py-3 text-xs text-amber-950 dark:text-amber-100 leading-relaxed flex items-start gap-2">
                {plan.cautiousMode ? (
                  <ShieldAlert className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                )}
                <span>
                  <strong className="font-semibold">An toàn hôm nay: </strong>
                  {todayWorkout.safetyNote}
                </span>
              </div>
            </SurfaceCard>
          )}

          {/* Strategy-generated Daily Commitments Checklist */}
          {commitments.length > 0 && (
            <SurfaceCard ariaLabel="Nhiệm vụ hằng ngày từ chiến lược" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <Compass className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                      Cam kết hành động hôm nay từ chiến lược
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Sinh tự động từ chiến lược đa giai đoạn & quy tắc an toàn của bạn
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono-num font-semibold text-teal-700 dark:text-teal-400">
                  {completedCommitmentsCount}/{commitments.length} hoàn thành
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {commitments.map((task) => {
                  const checked = checkedTaskIds.includes(task.id);
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => toggleCommitmentTask(task.id)}
                      className="w-full py-3 flex items-start gap-3 text-left transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40 rounded-xl px-2 -mx-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400"
                    >
                      {checked ? (
                        <CheckCircle2 className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`text-sm font-semibold ${
                              checked
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {task.title}
                          </span>
                          <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400 shrink-0">
                            {CATEGORY_LABELS[task.category] ?? task.category} · {task.estimatedMinutes}p
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                          {task.detail}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </SurfaceCard>
          )}
        </div>

        {/* Right Editorial Rail: Buddy Squad Strip + Daily Goal + Drive Vault + Compass */}
        <div className="lg:col-span-5 space-y-5">
          {onGoToBuddies && (
            <SurfaceCard ariaLabel="Nhóm bạn cùng tập hôm nay" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Nhóm bạn cùng tập
                    </p>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      {buddySummary?.squadName || 'Tập cùng bạn bè để không bỏ cuộc'}
                    </h2>
                  </div>
                </div>
                <Button variant="secondary" size="md" onClick={onGoToBuddies}>
                  <span>{buddySummary?.squadName ? 'Vào phòng' : 'Tạo nhóm'}</span>
                </Button>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {buddySummary?.squadName ? (
                  <>
                    Hôm nay có{' '}
                    <strong className="font-mono-num text-teal-700 dark:text-teal-400">
                      {buddySummary.checkedInToday}/{buddySummary.totalMembers}
                    </strong>{' '}
                    thành viên đã check-in.
                    {buddySummary.unreadNudges > 0 && (
                      <span className="font-semibold text-amber-700 dark:text-amber-400">
                        {' '}
                        · Bạn có {buddySummary.unreadNudges} lời nhắc tập mới!
                      </span>
                    )}
                  </>
                ) : (
                  'Mời 2–5 người bạn vào phòng kỷ luật, xem chuỗi ngày của nhau và gửi lời nhắc 1 chạm khi ai đó sắp quên tập.'
                )}
              </p>
            </SurfaceCard>
          )}

          <DailyGoalTracker
            dailyGoal={dailyGoal}
            isSaving={isSavingDailyGoal}
            isToggling={isTogglingDailyGoal}
            onSave={onSaveDailyGoal}
            onToggle={onToggleDailyGoal}
          />

          <SurfaceCard ariaLabel="Kho Google Drive & Trợ lý Gemini cá nhân" className="space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Quyền riêng tư · Không lưu dữ liệu tại app
                </p>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight mt-0.5">
                  Kho Google Drive của bạn
                </h2>
              </div>
              <HardDrive className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-1" />
            </div>

            {isDriveConnected && driveFolders ? (
              <div className="space-y-2.5">
                <a
                  href={driveFolders.plansFolderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[48px] px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#16202B] hover:border-teal-600 dark:hover:border-teal-500 flex items-center justify-between gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100 transition-colors"
                >
                  <span>Thư mục Kế hoạch & Dữ liệu</span>
                  <ExternalLink className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
                </a>

                <a
                  href={driveFolders.imagesFolderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[48px] px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#16202B] hover:border-teal-600 dark:hover:border-teal-500 flex items-center justify-between gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100 transition-colors"
                >
                  <span>
                    Thư mục Hình ảnh tiến độ ({driveImagesCount} ảnh)
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
                </a>
              </div>
            ) : (
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Kết nối Google Drive trong mục Hồ sơ để tự động tạo và mở thư mục lưu kế hoạch, ảnh tiến độ ngay trên tài khoản của bạn.
              </p>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              {onOpenDriveVault && (
                <Button variant="secondary" size="md" onClick={onOpenDriveVault} className="flex-1">
                  <FolderOpen className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                  <span>Quản lý ảnh & Drive</span>
                </Button>
              )}
              <a
                href={GEMINI_WEB_APP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#16202B] hover:bg-slate-50 dark:hover:bg-[#1A2430] text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                <span>Gemini web</span>
              </a>
            </div>
          </SurfaceCard>

          {strategy && (
            <SurfaceCard className="space-y-3">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <Target className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    La bàn chiến lược & Đánh giá định kỳ
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onGoToGoal}
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300 cursor-pointer"
                >
                  Điều chỉnh
                </button>
              </div>

              <div className="space-y-2.5 text-xs leading-relaxed">
                <div>
                  <p className="font-semibold text-slate-800 dark:text-slate-200">Mục tiêu cuối cùng</p>
                  <p className="text-slate-600 dark:text-slate-400 mt-0.5">{strategy.ultimateGoal}</p>
                </div>
                <div>
                  <p className="font-semibold text-slate-800 dark:text-slate-200">Lịch đánh giá lại</p>
                  <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                    {strategy.reassessmentSchedule}
                  </p>
                </div>
              </div>

              {strategy.stopAndEscalateCriteria[0] && (
                <p className="text-xs text-rose-900 dark:text-rose-200 bg-rose-50/70 dark:bg-rose-950/45 border border-rose-200 dark:border-rose-800/70 rounded-xl px-3.5 py-2.5">
                  <strong className="font-semibold">Ngưỡng dừng an toàn: </strong>
                  {strategy.stopAndEscalateCriteria[0]}
                </p>
              )}
            </SurfaceCard>
          )}
        </div>
      </div>

      <ExerciseGuideSheet
        open={Boolean(guidedExercise)}
        onClose={() => setGuidedExercise(null)}
        exercise={guidedExercise}
        sport={plan.sport}
        initialTab={guidedInitialTab}
      />
    </div>
  );
}
