import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  Compass,
  Flame,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Timer,
  X,
} from 'lucide-react';
import {
  calculateDisciplineStreak,
  formatDailyGoalDateLabel,
  getTodayDateKey,
  type DailyGoalData,
} from '../lib/dailyGoal.ts';
import { calculateOverallDisciplineProgress } from '../lib/overallProgress.ts';
import { resolveTodayScheduledDay } from '../services/strategyEngineV2.ts';
import {
  GOAL_LABELS,
  SPORT_LABELS,
  TIME_SLOT_LABELS,
  type GoalData,
  type ProfileData,
  type WorkoutPlanData,
} from '../shared/types.ts';
import { DailyGoalTracker } from './PlanTab.tsx';
import { AlertBanner, Button, SurfaceCard } from './ui/DesignSystem.tsx';

interface TodayTabProps {
  uid: string;
  plan: WorkoutPlanData | null;
  planHistory: WorkoutPlanData[];
  profile: ProfileData | null;
  goal: GoalData | null;
  aiConsent: boolean;
  isGenerating: boolean;
  togglingDayIndex: number | null;
  dailyGoal: DailyGoalData | null;
  monthlyDailyGoals: DailyGoalData[];
  allDailyGoals: DailyGoalData[];
  isSavingDailyGoal: boolean;
  isTogglingDailyGoal: boolean;
  onSaveDailyGoal: (title: string) => Promise<boolean>;
  onToggleDailyGoal: () => Promise<void>;
  onGeneratePlan: () => Promise<void>;
  onToggleDayComplete: (planId: number, dayIndex: number) => Promise<void>;
  onGoToPlan: () => void;
  onGoToGoal: () => void;
  onGoToProfile: () => void;
  isFocusMode?: boolean;
  onToggleFocusMode?: () => void;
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

export function TodayTab({
  uid,
  plan,
  planHistory,
  profile,
  goal,
  aiConsent,
  isGenerating,
  togglingDayIndex,
  dailyGoal,
  monthlyDailyGoals,
  allDailyGoals,
  isSavingDailyGoal,
  isTogglingDailyGoal,
  onSaveDailyGoal,
  onToggleDailyGoal,
  onGeneratePlan,
  onToggleDayComplete,
  onGoToPlan,
  onGoToGoal,
  onGoToProfile,
  isFocusMode = false,
  onToggleFocusMode,
}: TodayTabProps) {
  const todayDateKey = getTodayDateKey();
  const todayLabel = formatDailyGoalDateLabel(todayDateKey);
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

  useEffect(() => {
    if (!restTimer || !restTimer.running || restTimer.remainingSeconds <= 0) {
      return;
    }
    const timerId = window.setInterval(() => {
      setRestTimer((prev) => {
        if (!prev || !prev.running) return prev;
        if (prev.remainingSeconds <= 1) {
          return { ...prev, remainingSeconds: 0, running: false };
        }
        return { ...prev, remainingSeconds: prev.remainingSeconds - 1 };
      });
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [restTimer?.running, restTimer?.remainingSeconds]);

  useEffect(() => {
    if (!isFocusMode) {
      setRestTimer(null);
    }
  }, [isFocusMode]);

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
      <div className="space-y-4">
        <SurfaceCard ariaLabel="Khởi động hệ thống kỷ luật">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            <span>Bảng điều khiển trung tâm</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">Hôm nay {todayLabel}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight mt-1 text-balance">
            Khởi động hệ thống kỷ luật của bạn
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
            {canGenerate
              ? 'Hồ sơ và mục tiêu của bạn đã sẵn sàng. Tạo chiến lược toàn thời hạn để nhận nhiệm vụ hằng ngày, khối lượng theo môn và lịch thực tế hôm nay.'
              : 'AI Discipline Coach biến mục tiêu cá nhân thành lộ trình nhiều giai đoạn và cam kết rõ ràng mỗi ngày. Hãy hoàn tất hồ sơ và mục tiêu để bắt đầu.'}
          </p>

          <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
            {canGenerate ? (
              <Button variant="primary" size="lg" onClick={onGeneratePlan} disabled={isGenerating}>
                <Sparkles className="w-4 h-4" />
                <span>
                  {isGenerating
                    ? 'Đang xây dựng chiến lược v2...'
                    : 'Tạo chiến lược & Nhiệm vụ hôm nay'}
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
          </div>
        </SurfaceCard>

        <DailyGoalTracker
          dailyGoal={dailyGoal}
          isSaving={isSavingDailyGoal}
          isToggling={isTogglingDailyGoal}
          onSave={onSaveDailyGoal}
          onToggle={onToggleDailyGoal}
        />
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
      <div className="space-y-4 ds-fade-in">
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
            </div>
          </div>

          {onToggleFocusMode && (
            <Button variant="secondary" size="md" onClick={onToggleFocusMode}>
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Thoát tập trung</span>
            </Button>
          )}
        </div>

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

                          <div className="mt-2.5 flex items-center justify-between gap-2">
                            <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                              Nghỉ tiêu chuẩn: {ex.restSeconds}s
                            </span>
                            <button
                              type="button"
                              onClick={() => startRestTimer(ex.name, ex.restSeconds)}
                              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1A2430] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                            >
                              <Timer className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                              <span className="font-mono-num">Bấm nghỉ {ex.restSeconds}s</span>
                            </button>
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

        {/* Ergonomic Thumb-Zone Sticky Bottom Action Bar */}
        <div className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0F1720]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-4 py-3 pb-safe">
          <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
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
    <div className="space-y-4">
      {(plan.isSimulated || plan.aiProvider === 'mock') && (
        <AlertBanner tone="warning" title="Chế độ AI mô phỏng (DEV)">
          Kế hoạch hiện tại được tạo từ Mock AI cho kiểm thử môi trường phát triển, không phải kết quả gọi Gemini production.
        </AlertBanner>
      )}

      {/* Central Header + Discipline KPIs */}
      <SurfaceCard className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono-num font-semibold text-teal-700 dark:text-teal-400">
                Hôm nay {todayLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span>{timezone}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">Kế hoạch v{plan.versionNumber ?? 1}</span>
              {activePhase && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Giai đoạn {activePhase.phaseNumber}/{strategy?.phases.length ?? 1}
                  </span>
                </>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight mt-1 text-balance">
              {profile?.fullName
                ? `Trọng tâm kỷ luật hôm nay, ${profile.fullName}`
                : 'Trọng tâm kỷ luật hôm nay'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
              {sportsLabel} · {GOAL_LABELS[plan.goalType]?.label ?? plan.goalType} ({plan.durationWeeks}{' '}
              tuần)
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
            {onToggleFocusMode && todayWorkout && (
              <Button variant="primary" size="md" onClick={onToggleFocusMode}>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Chế độ tập trung</span>
              </Button>
            )}

            <Button variant="secondary" size="md" onClick={onGoToPlan}>
              <CalendarDays className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>Mở toàn bộ lộ trình</span>
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800">
          <div className="py-2 sm:py-0 sm:pr-4">
            <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Flame className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
              <span>Chuỗi kỷ luật</span>
            </p>
            <p className="mt-1 text-lg sm:text-xl font-mono-num font-bold text-teal-700 dark:text-teal-400">
              {streak.currentStreakDays} ngày
            </p>
          </div>

          <div className="py-2 sm:py-0 pl-4 sm:px-4 border-l sm:border-l-0 border-slate-100 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">Check-in tuần này</p>
            <p className="mt-1 text-lg sm:text-xl font-mono-num font-bold text-slate-900 dark:text-slate-100">
              {checkedInWorkouts}/{workoutDays.length} buổi
            </p>
          </div>

          <div className="py-2 sm:py-0 sm:px-4 pt-3 sm:pt-0">
            <p className="text-xs text-slate-500 dark:text-slate-400">Tuần duy trì kỷ luật</p>
            <p className="mt-1 text-lg sm:text-xl font-mono-num font-bold text-slate-900 dark:text-slate-100">
              {overallMetrics.disciplinedWeeksCount} tuần
            </p>
          </div>

          <div className="py-2 sm:py-0 pl-4 pt-3 sm:pt-0 border-l sm:border-l-0 border-slate-100 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">Chế độ an toàn</p>
            <p
              className={`mt-1 text-sm sm:text-base font-bold ${
                plan.cautiousMode
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-teal-700 dark:text-teal-400'
              }`}
            >
              {plan.cautiousMode ? 'Thận trọng' : 'Tiêu chuẩn'}
            </p>
          </div>
        </div>
      </SurfaceCard>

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
            <div className="rounded-xl bg-slate-50 dark:bg-[#1A2430] border border-slate-200/70 dark:border-slate-800 p-4 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              Hôm nay là ngày phục hồi chủ động trong chiến lược. Tập trung ngủ đủ giấc, uống đủ nước và giãn cơ nhẹ để cơ thể sẵn sàng cho buổi tập kế tiếp.
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Nội dung chính ({todayWorkout.exercises.length} bài tập)
                </span>
                <div className="flex items-center gap-3">
                  {onToggleFocusMode && (
                    <button
                      type="button"
                      onClick={onToggleFocusMode}
                      className="text-teal-700 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300 font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                      <span>Bắt đầu tập trung</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onGoToPlan}
                    className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Xem chi tiết</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
                {todayWorkout.exercises.slice(0, 4).map((ex, idx) => (
                  <div
                    key={`${ex.name}-${idx}`}
                    className="px-3.5 py-2.5 bg-white dark:bg-[#16202B] flex items-center justify-between gap-3 text-xs sm:text-sm"
                  >
                    <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      <span className="font-mono-num text-teal-700 dark:text-teal-400 mr-1.5">
                        0{idx + 1}.
                      </span>
                      {ex.name}
                    </span>
                    <span className="font-mono-num text-xs text-slate-600 dark:text-slate-300 shrink-0">
                      {ex.sets} · {ex.repsOrDuration}
                    </span>
                  </div>
                ))}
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

      {/* Personal Micro Daily Goal Tracker synced to Firestore */}
      <DailyGoalTracker
        dailyGoal={dailyGoal}
        isSaving={isSavingDailyGoal}
        isToggling={isTogglingDailyGoal}
        onSave={onSaveDailyGoal}
        onToggle={onToggleDailyGoal}
      />

      {/* Strategic Compass Footer Card */}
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
              Điều chỉnh mục tiêu
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs leading-relaxed">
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
  );
}
