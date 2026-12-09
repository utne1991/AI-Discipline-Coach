import { useEffect, useState } from 'react';
import {
  CalendarCheck,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  History,
  Pencil,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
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
import {
  DAILY_GOAL_MAX_LENGTH,
  DAILY_GOAL_SUGGESTIONS,
  calculateDisciplineStreak,
  calculateMonthlyDailyGoalStats,
  formatDailyGoalDateLabel,
  getTodayDateKey,
  type DailyGoalData,
  type MonthlyWeeklyGoalBucket,
} from '../lib/dailyGoal.ts';
import {
  GOAL_LABELS,
  SPORT_LABELS,
  type GoalData,
  type ProfileData,
  type SportOption,
  type WorkoutDay,
  type WorkoutExercise,
  type WorkoutPlanData,
} from '../shared/types.ts';
import type { SmartwatchConnectionData } from '../lib/smartwatch.ts';
import { useTheme } from '../contexts/ThemeContext.tsx';
import { ExerciseGuideSheet } from './ExerciseGuideSheet.tsx';
import {
  PersonalArchiveExportPanel,
  SmartwatchSyncPanel,
} from './SmartwatchAndExportSection.tsx';
import { StrategyV2RoadmapPanel } from './StrategyV2RoadmapPanel.tsx';
import {
  AlertBanner,
  Button,
  EmptyState,
  SegmentedControl,
  SurfaceCard,
} from './ui/DesignSystem.tsx';

interface PlanTabProps {
  plan: WorkoutPlanData | null;
  planHistory: WorkoutPlanData[];
  profile: ProfileData | null;
  goal: GoalData | null;
  isGenerating: boolean;
  togglingDayIndex: number | null;
  aiConsent: boolean;
  dailyGoal: DailyGoalData | null;
  monthlyDailyGoals: DailyGoalData[];
  allDailyGoals: DailyGoalData[];
  smartwatchConnection: SmartwatchConnectionData | null;
  isSavingSmartwatch: boolean;
  reminderTime?: string;
  isSavingDailyGoal: boolean;
  isTogglingDailyGoal: boolean;
  onSaveDailyGoal: (title: string) => Promise<boolean>;
  onToggleDailyGoal: () => Promise<void>;
  onSaveSmartwatchConnection: (input: Partial<SmartwatchConnectionData>) => Promise<boolean>;
  onGeneratePlan: () => Promise<void>;
  onToggleDayComplete: (planId: number, dayIndex: number) => Promise<void>;
  onGoToProfile: () => void;
  onGoToGoal: () => void;
}

const SHORT_DAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

interface ProgressBarProps {
  completedDaysCount: number;
  totalDaysCount: number;
  completedWorkoutsCount: number;
  workoutDaysCount: number;
}

export function calculateWeeklyProgress(completedCount: number, totalCount: number): number {
  if (totalCount <= 0) {
    return 0;
  }
  return Math.min(100, Math.max(0, Math.round((completedCount / totalCount) * 100)));
}

export function ProgressBar({
  completedDaysCount,
  totalDaysCount,
  completedWorkoutsCount,
  workoutDaysCount,
}: ProgressBarProps) {
  const percentage = calculateWeeklyProgress(completedDaysCount, totalDaysCount);

  let disciplineStatus = 'Chưa có ngày nào được check-in trong tuần này';
  if (percentage === 100) {
    disciplineStatus = 'Đã check-in đủ tất cả các ngày trong tuần này';
  } else if (percentage >= 60) {
    disciplineStatus = 'Đang duy trì nhịp check-in kỷ luật rất ổn định';
  } else if (percentage > 0) {
    disciplineStatus = 'Đã khởi động chuỗi check-in theo ngày';
  }

  return (
    <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Tỷ lệ check-in ngày trong tuần
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
            {disciplineStatus}
          </p>
        </div>

        <div className="text-right shrink-0">
          <span className="text-lg font-mono-num font-bold text-teal-700 dark:text-teal-400">
            {percentage}%
          </span>
        </div>
      </div>

      <div
        role="progressbar"
        aria-label="Tỷ lệ phần trăm số ngày đã check-in trong tuần"
        aria-valuenow={percentage}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
      >
        <div
          className="h-full w-full origin-left rounded-full bg-teal-600 dark:bg-teal-500 transition-transform duration-200 ease-out"
          style={{ transform: `scaleX(${percentage / 100})` }}
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
        <span className="font-mono-num font-medium text-slate-700 dark:text-slate-200">
          {completedDaysCount}/{totalDaysCount} ngày đã check-in
        </span>
        <span aria-hidden="true">·</span>
        <span className="font-mono-num">
          {completedWorkoutsCount}/{workoutDaysCount} ngày tập chính đã check-in
        </span>
      </div>
      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
        Ghi nhận theo ngày (check-in ngày), không tự động coi toàn bộ từng bài tập hoặc số hiệp trong ngày đã hoàn thành.
      </p>
    </div>
  );
}

export interface WeeklyDayChartDatum {
  dayIndex: number;
  shortLabel: string;
  dayLabel: string;
  isRestDay: boolean;
  isCompleted: boolean;
  completedMinutes: number;
  remainingMinutes: number;
}

export interface WeeklySummaryMetrics {
  /** Tracking granularity: strictly day-level check-in (never exercise-level verified completion). */
  trackingGranularity: 'day_checkin_only';
  /** Explicit flag indicating individual exercise/set completion is NOT tracked by day check-in. */
  exerciseCompletionTracked: false;
  /** Estimated planned exercise minutes for workout days that have been checked in. */
  estimatedCheckedInMinutes: number;
  /** Alias preserved for chart compatibility; represents estimated planned minutes of checked-in workout days. */
  totalExerciseMinutes: number;
  plannedExerciseMinutes: number;
  /** Number of workout days with a day-level check-in. */
  checkedInWorkoutDays: number;
  /** Alias preserved for existing callers; equals checkedInWorkoutDays. */
  completedSessions: number;
  totalSessions: number;
  checkedInDaysCount: number;
  totalDaysCount: number;
  dailyData: WeeklyDayChartDatum[];
}

export function calculateWeeklySummary(
  days: WorkoutDay[],
  completedDays: number[]
): WeeklySummaryMetrics {
  let estimatedCheckedInMinutes = 0;
  let plannedExerciseMinutes = 0;
  let checkedInWorkoutDays = 0;
  let totalSessions = 0;
  let checkedInDaysCount = 0;

  const sortedDays = [...days].sort((a, b) => a.dayIndex - b.dayIndex);

  const dailyData: WeeklyDayChartDatum[] = sortedDays.map((day, idx) => {
    const shortLabel = SHORT_DAY_LABELS[idx] ?? `N${day.dayIndex}`;
    const isCompleted = completedDays.includes(day.dayIndex);
    if (isCompleted) {
      checkedInDaysCount += 1;
    }
    const rawMinutes = Number.isFinite(day.estimatedMinutes) ? Math.max(0, day.estimatedMinutes) : 0;
    const exerciseMinutes = day.isRestDay ? 0 : rawMinutes;

    if (!day.isRestDay) {
      totalSessions += 1;
      plannedExerciseMinutes += exerciseMinutes;
      if (isCompleted) {
        checkedInWorkoutDays += 1;
        estimatedCheckedInMinutes += exerciseMinutes;
      }
    }

    return {
      dayIndex: day.dayIndex,
      shortLabel,
      dayLabel: day.dayLabel,
      isRestDay: day.isRestDay,
      isCompleted,
      completedMinutes: !day.isRestDay && isCompleted ? exerciseMinutes : 0,
      remainingMinutes: !day.isRestDay && !isCompleted ? exerciseMinutes : 0,
    };
  });

  return {
    trackingGranularity: 'day_checkin_only',
    exerciseCompletionTracked: false,
    estimatedCheckedInMinutes,
    totalExerciseMinutes: estimatedCheckedInMinutes,
    plannedExerciseMinutes,
    checkedInWorkoutDays,
    completedSessions: checkedInWorkoutDays,
    totalSessions,
    checkedInDaysCount,
    totalDaysCount: sortedDays.length,
    dailyData,
  };
}

function WeeklyChartTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: WeeklyDayChartDatum }>;
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const datum = payload[0]?.payload;
  if (!datum) {
    return null;
  }

  const minutes = datum.completedMinutes + datum.remainingMinutes;
  const statusText = datum.isRestDay
    ? 'Ngày nghỉ phục hồi'
    : datum.isCompleted
      ? 'Đã check-in ngày tập'
      : 'Chưa check-in';

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#16202B] px-3 py-2 shadow-sm text-xs">
      <p className="font-semibold text-slate-900 dark:text-slate-100">{datum.dayLabel}</p>
      <p className="text-slate-500 dark:text-slate-400 mt-0.5">{statusText}</p>
      {!datum.isRestDay && (
        <p className="font-mono-num font-semibold text-teal-700 dark:text-teal-400 mt-1">
          Ước tính kế hoạch: {minutes} phút
        </p>
      )}
    </div>
  );
}

export function WeeklyProgressSummary({
  days,
  completedDays,
}: {
  days: WorkoutDay[];
  completedDays: number[];
}) {
  const { chartPalette } = useTheme();
  const summary = calculateWeeklySummary(days, completedDays);
  const sessionRate = calculateWeeklyProgress(
    summary.checkedInWorkoutDays,
    summary.totalSessions
  );

  return (
    <SurfaceCard ariaLabel="Weekly Progress Summary" className="p-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Weekly Check-in Summary</p>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Tổng kết check-in tuần
          </h2>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-sm bg-teal-600 dark:bg-teal-500 inline-block"
              aria-hidden="true"
            />
            <span>Đã check-in ngày</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-sm bg-slate-200 dark:bg-slate-700 inline-block"
              aria-hidden="true"
            />
            <span>Chưa check-in</span>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 py-4 border-b border-slate-100 dark:border-slate-800">
        <div className="pr-3">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Thời lượng dự kiến ngày đã check-in
          </p>
          <p className="mt-1 text-xl sm:text-2xl font-mono-num font-bold text-teal-700 dark:text-teal-400">
            {summary.estimatedCheckedInMinutes} phút
          </p>
          <p className="mt-0.5 text-xs font-mono-num text-slate-500 dark:text-slate-400">
            Ước tính từ lịch · Kế hoạch tuần: {summary.plannedExerciseMinutes} phút
          </p>
        </div>

        <div className="pl-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Số ngày tập đã check-in</p>
          <p className="mt-1 text-xl sm:text-2xl font-mono-num font-bold text-slate-900 dark:text-slate-100">
            {summary.checkedInWorkoutDays}/{summary.totalSessions} ngày tập
          </p>
          <p className="mt-0.5 text-xs font-mono-num text-slate-500 dark:text-slate-400">
            Check-in {sessionRate}% ngày tập chính
          </p>
        </div>
      </div>

      <div className="mt-4">
        <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
          Phân bổ thời lượng dự kiến theo ngày check-in (phút)
        </p>
        <div className="h-[180px] w-full">
          <ResponsiveContainer width="100%" height={180} minWidth={0}>
            <BarChart
              data={summary.dailyData}
              margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
              barSize={22}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke={chartPalette.gridStroke}
              />
              <XAxis
                dataKey="shortLabel"
                tick={{ fontSize: 12, fill: chartPalette.axisTick }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: chartPalette.axisTickMuted }}
                axisLine={false}
                tickLine={false}
                unit="p"
              />
              <Tooltip
                content={<WeeklyChartTooltip />}
                cursor={{ fill: chartPalette.cursorFill }}
              />
              <Bar
                dataKey="completedMinutes"
                name="Đã check-in ngày"
                stackId="minutes"
                fill={chartPalette.barPrimary}
                radius={[6, 6, 0, 0]}
              />
              <Bar
                dataKey="remainingMinutes"
                name="Chưa check-in"
                stackId="minutes"
                fill={chartPalette.barEmpty}
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
          Lưu ý đo lường: Số liệu chỉ phản ánh các ngày bạn đã check-in, không xác nhận bạn đã hoàn thành 100% từng bài tập hay thời gian thực đo bằng đồng hồ.
        </p>
      </div>
    </SurfaceCard>
  );
}

interface DailyGoalTrackerProps {
  dailyGoal: DailyGoalData | null;
  isSaving: boolean;
  isToggling: boolean;
  onSave: (title: string) => Promise<boolean>;
  onToggle: () => Promise<void>;
}

export function DailyGoalTracker({
  dailyGoal,
  isSaving,
  isToggling,
  onSave,
  onToggle,
}: DailyGoalTrackerProps) {
  const todayKey = dailyGoal?.dateKey ?? getTodayDateKey();
  const todayLabel = formatDailyGoalDateLabel(todayKey);

  const [isEditing, setIsEditing] = useState<boolean>(() => !dailyGoal);
  const [draftTitle, setDraftTitle] = useState<string>(() => dailyGoal?.title ?? '');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (dailyGoal) {
      setDraftTitle(dailyGoal.title);
      setIsEditing(false);
    } else {
      setDraftTitle('');
      setIsEditing(true);
    }
    setLocalError(null);
  }, [dailyGoal?.dateKey, dailyGoal?.title]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftTitle.replace(/\s+/g, ' ').trim();
    if (!cleaned) {
      setLocalError('Vui lòng nhập mục tiêu nhỏ cụ thể cho hôm nay.');
      return;
    }
    setLocalError(null);
    const ok = await onSave(cleaned);
    if (ok) {
      setIsEditing(false);
    }
  };

  return (
    <SurfaceCard ariaLabel="Daily Goal Tracker" className="p-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0 mt-0.5">
            <Target className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span>Daily Goal Tracker</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">Hôm nay {todayLabel}</span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Mục tiêu nhỏ hôm nay
            </h2>
          </div>
        </div>

        {dailyGoal && !isEditing && (
          <div className="flex items-center gap-2 text-xs">
            <span
              className={`font-semibold ${
                dailyGoal.completed
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {dailyGoal.completed ? 'Đã hoàn thành hôm nay' : 'Đang thực hiện'}
            </span>
          </div>
        )}
      </div>

      {dailyGoal && !isEditing ? (
        <div className="pt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p
              className={`text-sm sm:text-base font-semibold leading-snug break-words ${
                dailyGoal.completed
                  ? 'line-through text-slate-400 dark:text-slate-500'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {dailyGoal.title}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Lưu riêng tại Google Drive của bạn · Duy trì cam kết nhỏ mỗi ngày để giữ nhịp kỷ luật.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isToggling}
              onClick={onToggle}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap transition-colors duration-150 cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400 ${
                dailyGoal.completed
                  ? 'bg-teal-50 dark:bg-teal-950/55 text-teal-800 dark:text-teal-200 border border-teal-300 dark:border-teal-700 hover:bg-teal-100/70 dark:hover:bg-teal-950/80'
                  : 'bg-teal-700 dark:bg-teal-600 text-white hover:bg-teal-800 dark:hover:bg-teal-500'
              }`}
            >
              {dailyGoal.completed ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <span>{isToggling ? 'Đang cập nhật...' : 'Đã hoàn thành'}</span>
                </>
              ) : (
                <>
                  <Circle className="w-4 h-4" />
                  <span>{isToggling ? 'Đang lưu...' : 'Đánh dấu hoàn thành'}</span>
                </>
              )}
            </button>

            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                setDraftTitle(dailyGoal.title);
                setLocalError(null);
                setIsEditing(true);
              }}
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Đổi mục tiêu</span>
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="pt-4 space-y-3">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="daily-goal-input"
                className="text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Cam kết nhỏ cho ngày {todayLabel}
              </label>
              <span className="text-[11px] font-mono-num text-slate-400 dark:text-slate-500">
                {draftTitle.length}/{DAILY_GOAL_MAX_LENGTH}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="daily-goal-input"
                type="text"
                maxLength={DAILY_GOAL_MAX_LENGTH}
                value={draftTitle}
                onChange={(e) => {
                  setDraftTitle(e.target.value);
                  if (localError) setLocalError(null);
                }}
                placeholder="Ví dụ: Uống đủ 2L nước"
                className="flex-1 min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#16202B] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:focus:ring-teal-400/25 focus:border-teal-700 dark:focus:border-teal-500"
              />

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={isSaving}
                  className="flex-1 sm:flex-initial"
                >
                  {isSaving ? 'Đang lưu...' : 'Lưu mục tiêu hôm nay'}
                </Button>

                {dailyGoal && (
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => {
                      setDraftTitle(dailyGoal.title);
                      setLocalError(null);
                      setIsEditing(false);
                    }}
                  >
                    Hủy
                  </Button>
                )}
              </div>
            </div>

            {localError && (
              <p role="alert" className="mt-1.5 text-xs font-medium text-rose-700 dark:text-rose-400">
                {localError}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Gợi ý nhanh:</p>
            <div className="flex flex-wrap gap-2">
              {DAILY_GOAL_SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => {
                    setDraftTitle(suggestion);
                    if (localError) setLocalError(null);
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1A2430] hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        </form>
      )}
    </SurfaceCard>
  );
}

export function DisciplineStreakCounter({
  goals,
  referenceDate,
}: {
  goals: DailyGoalData[];
  referenceDate?: Date;
}) {
  const streak = calculateDisciplineStreak(goals, referenceDate);

  let statusLabel = 'Bắt đầu chuỗi từ hôm nay';
  let statusColorClass = 'text-slate-500 dark:text-slate-400';
  let iconBoxClass = 'bg-slate-100 dark:bg-[#1A2430] text-slate-600 dark:text-slate-300';
  let guidanceText =
    'Hoàn thành mục tiêu nhỏ hôm nay để khởi động ngày đầu tiên của chuỗi kỷ luật cá nhân.';

  if (streak.currentStreakDays > 0 && streak.completedToday) {
    statusLabel = 'Hôm nay đã giữ vững chuỗi';
    statusColorClass = 'text-teal-700 dark:text-teal-400';
    iconBoxClass = 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400';
    guidanceText =
      streak.currentStreakDays >= 7
        ? 'Nhịp kỷ luật rất vững! Duy trì ít nhất một mục tiêu nhỏ mỗi ngày để nối dài chuỗi.'
        : 'Bạn đã hoàn thành mục tiêu hôm nay. Tiếp tục giữ nhịp vào ngày mai để nối dài chuỗi.';
  } else if (streak.streakAtRisk) {
    statusLabel = 'Cần hoàn thành hôm nay để giữ chuỗi';
    statusColorClass = 'text-amber-800 dark:text-amber-400';
    iconBoxClass = 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400';
    guidanceText =
      'Bạn đang có chuỗi liên tiếp từ hôm qua. Đánh dấu hoàn thành mục tiêu nhỏ hôm nay để tăng chuỗi thêm 1 ngày.';
  }

  return (
    <SurfaceCard ariaLabel="Chuỗi ngày kỷ luật" className="p-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-start gap-2.5">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${iconBoxClass}`}
          >
            <Flame className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Streak Counter · Mục tiêu nhỏ hằng ngày
            </p>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Chuỗi ngày kỷ luật
            </h2>
          </div>
        </div>

        <p className={`text-xs font-semibold ${statusColorClass}`}>{statusLabel}</p>
      </div>

      <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 py-4 border-b border-slate-100 dark:border-slate-800">
        <div className="pr-3">
          <p className="text-xs text-slate-500 dark:text-slate-400">Chuỗi hiện tại</p>
          <p className="mt-1 text-xl sm:text-2xl font-mono-num font-bold text-teal-700 dark:text-teal-400">
            {streak.currentStreakDays} ngày liên tiếp
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Tính theo ngày hoàn thành ít nhất 1 mục tiêu nhỏ
          </p>
        </div>

        <div className="pl-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Chuỗi dài nhất trong tháng</p>
          <p className="mt-1 text-xl sm:text-2xl font-mono-num font-bold text-slate-900 dark:text-slate-100">
            {streak.longestStreakDays} ngày
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {streak.completedToday ? 'Đã ghi nhận hôm nay' : 'Chưa hoàn thành hôm nay'}
          </p>
        </div>
      </div>

      <div className="pt-4 space-y-3">
        <div>
          <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
            Nhịp 7 ngày gần nhất
          </p>
          <div
            className="grid grid-cols-7 gap-1.5"
            aria-label="Trạng thái hoàn thành mục tiêu nhỏ 7 ngày gần nhất"
          >
            {streak.recentDays.map((day) => {
              const statusText = day.completed
                ? 'Đã hoàn thành mục tiêu nhỏ'
                : day.isToday
                  ? 'Hôm nay chưa hoàn thành'
                  : 'Chưa hoàn thành';
              const label = `Ngày ${formatDailyGoalDateLabel(day.dateKey)}: ${statusText}`;
              return (
                <div
                  key={day.dateKey}
                  title={label}
                  aria-label={label}
                  className={`rounded-xl py-2 px-1 flex flex-col items-center justify-center gap-0.5 border text-center ${
                    day.completed
                      ? 'bg-teal-600 text-white border-teal-700 dark:border-teal-500'
                      : day.isToday
                        ? 'bg-amber-50 dark:bg-amber-950/45 text-amber-950 dark:text-amber-100 border-amber-300 dark:border-amber-700'
                        : 'bg-slate-50 dark:bg-[#1A2430] text-slate-500 dark:text-slate-400 border-slate-200/70 dark:border-slate-800'
                  }`}
                >
                  <span
                    className={`text-[10px] font-medium ${
                      day.completed ? 'text-teal-100' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {day.shortLabel}
                  </span>
                  <span className="text-xs font-mono-num font-bold">{day.dayNumber}</span>
                  <span
                    className={`text-[10px] font-semibold ${
                      day.completed
                        ? 'text-white'
                        : day.isToday
                          ? 'text-amber-800 dark:text-amber-300'
                          : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {day.completed ? 'Xong' : day.isToday ? 'Nay' : '—'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed pt-2 border-t border-slate-100 dark:border-slate-800">
          {guidanceText}
        </p>
      </div>
    </SurfaceCard>
  );
}

export interface WorkoutHistoryEntry {
  key: string;
  planId: number;
  weekNumber: number;
  sport: SportOption;
  sportLabel: string;
  planCreatedAt: string;
  dayIndex: number;
  dayLabel: string;
  title: string;
  focusArea: string;
  isRestDay: boolean;
  estimatedMinutes: number;
  intensity: WorkoutDay['intensity'];
}

export function formatShortVietnameseDate(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return '—';
  }
  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const year = parsed.getFullYear();
  return `${day}/${month}/${year}`;
}

export function buildWorkoutHistoryEntries(plans: WorkoutPlanData[]): WorkoutHistoryEntry[] {
  const sortedPlans = [...plans].sort((a, b) => {
    const timeDiff = b.createdAt.localeCompare(a.createdAt);
    if (timeDiff !== 0) return timeDiff;
    return b.id - a.id;
  });

  const entries: WorkoutHistoryEntry[] = [];
  const seen = new Set<string>();

  for (const planItem of sortedPlans) {
    const days = Array.isArray(planItem.scheduleJson) ? planItem.scheduleJson : [];
    const completed = Array.isArray(planItem.completedDays) ? planItem.completedDays : [];
    const completedDays = days
      .filter((day) => completed.includes(day.dayIndex))
      .sort((a, b) => b.dayIndex - a.dayIndex);

    for (const day of completedDays) {
      const key = `${planItem.id}-${day.dayIndex}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const rawMinutes = Number.isFinite(day.estimatedMinutes)
        ? Math.max(0, day.estimatedMinutes)
        : 0;

      entries.push({
        key,
        planId: planItem.id,
        weekNumber: planItem.weekNumber || 1,
        sport: planItem.sport,
        sportLabel: SPORT_LABELS[planItem.sport]?.label ?? planItem.sport,
        planCreatedAt: planItem.createdAt,
        dayIndex: day.dayIndex,
        dayLabel: day.dayLabel,
        title: day.title,
        focusArea: day.focusArea,
        isRestDay: day.isRestDay,
        estimatedMinutes: day.isRestDay ? 0 : rawMinutes,
        intensity: day.intensity,
      });
    }
  }

  return entries;
}

const HISTORY_COLLAPSED_LIMIT = 10;

export function WorkoutHistoryTable({ plans }: { plans: WorkoutPlanData[] }) {
  const [showAll, setShowAll] = useState(false);
  const entries = buildWorkoutHistoryEntries(plans);
  const totalMinutes = entries.reduce((sum, item) => sum + item.estimatedMinutes, 0);
  const visibleEntries = showAll ? entries : entries.slice(0, HISTORY_COLLAPSED_LIMIT);
  const hasMore = entries.length > HISTORY_COLLAPSED_LIMIT;

  return (
    <SurfaceCard ariaLabel="Nhật ký lịch sử tập luyện" className="p-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#1A2430] text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0 mt-0.5">
            <History className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Workout History Log</p>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Nhật ký lịch sử tập luyện
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-mono-num font-semibold text-teal-700 dark:text-teal-400">
            {entries.length} ngày đã check-in
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-num">Ước tính {totalMinutes} phút kế hoạch</span>
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="pt-4">
          <EmptyState
            title="Chưa có ngày nào được check-in"
            description="Khi bạn bấm “Check-in ngày này” ở một ngày trong lịch tập tuần, nhật ký theo ngày sẽ tự động lưu lại tại đây để bạn đối chiếu."
          />
        </div>
      ) : (
        <div className="pt-4 space-y-3">
          <div className="overflow-x-auto border border-slate-200/80 dark:border-slate-800 rounded-xl">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#1A2430] border-b border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                  <th scope="col" className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    Lịch tuần
                  </th>
                  <th scope="col" className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    Ngày
                  </th>
                  <th scope="col" className="py-2.5 px-3 font-semibold">
                    Buổi tập đã check-in (theo ngày)
                  </th>
                  <th scope="col" className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    Thời lượng dự kiến
                  </th>
                  <th scope="col" className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    Cường độ
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-[#121A23]">
                {visibleEntries.map((entry) => (
                  <tr
                    key={entry.key}
                    className="hover:bg-slate-50/70 dark:hover:bg-[#1A2430]/60 transition-colors"
                  >
                    <td className="py-3 px-3 whitespace-nowrap align-top">
                      <p className="font-mono-num font-semibold text-slate-800 dark:text-slate-200">
                        Tuần {entry.weekNumber}
                      </p>
                      <p className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400 mt-0.5">
                        {formatShortVietnameseDate(entry.planCreatedAt)}
                      </p>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap align-top">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {entry.dayLabel}
                      </p>
                      <p
                        className={`text-[11px] mt-0.5 ${
                          entry.isRestDay
                            ? 'text-slate-400 dark:text-slate-500'
                            : 'text-teal-700 dark:text-teal-400 font-medium'
                        }`}
                      >
                        {entry.isRestDay ? 'Phục hồi' : 'Ngày tập'}
                      </p>
                    </td>
                    <td className="py-3 px-3 align-top min-w-[200px]">
                      <p className="font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                        {entry.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {entry.sportLabel} · {entry.focusArea}
                      </p>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap align-top font-mono-num font-semibold text-slate-800 dark:text-slate-200">
                      {entry.isRestDay ? 'Nghỉ' : `${entry.estimatedMinutes} phút`}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap align-top text-slate-700 dark:text-slate-300">
                      {entry.intensity}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {hasMore && (
            <div className="flex justify-center">
              <Button
                variant="secondary"
                size="md"
                onClick={() => setShowAll((prev) => !prev)}
              >
                {showAll
                  ? 'Thu gọn nhật ký'
                  : `Xem tất cả (${entries.length} ngày đã hoàn thành)`}
              </Button>
            </div>
          )}
        </div>
      )}
    </SurfaceCard>
  );
}

function MonthlyGoalChartTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: MonthlyWeeklyGoalBucket }>;
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const bucket = payload[0]?.payload;
  if (!bucket) {
    return null;
  }

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#16202B] px-3 py-2 shadow-sm text-xs">
      <p className="font-semibold text-slate-900 dark:text-slate-100">
        {bucket.label} ({bucket.rangeLabel})
      </p>
      <p className="font-mono-num font-semibold text-teal-700 dark:text-teal-400 mt-1">
        Hoàn thành: {bucket.completedCount}/{bucket.totalDays} ngày
      </p>
      {bucket.pendingCount > 0 && (
        <p className="font-mono-num text-amber-800 dark:text-amber-300 mt-0.5">
          Chưa hoàn thành: {bucket.pendingCount} mục tiêu
        </p>
      )}
    </div>
  );
}

export function MonthlyDailyGoalStats({
  goals,
  referenceDate,
}: {
  goals: DailyGoalData[];
  referenceDate?: Date;
}) {
  const { chartPalette, resolvedTheme } = useTheme();
  const [viewMode, setViewMode] = useState<'chart' | 'grid'>('chart');
  const stats = calculateMonthlyDailyGoalStats(goals, referenceDate);

  let momentumNote =
    'Hãy đặt mục tiêu nhỏ đầu tiên trong tháng để bắt đầu xây dựng nhịp kỷ luật mỗi ngày.';
  if (stats.completedCount >= 20) {
    momentumNote = 'Nhịp kỷ luật rất bền bỉ! Bạn đang biến những cam kết nhỏ thành thói quen dài hạn.';
  } else if (stats.completedCount >= 10) {
    momentumNote = 'Tiến bộ rõ rệt trong tháng. Tiếp tục duy trì từng cam kết nhỏ đều đặn mỗi ngày.';
  } else if (stats.completedCount > 0) {
    momentumNote = 'Khởi đầu tích cực! Mỗi mục tiêu nhỏ hoàn thành đều củng cố kỷ luật cá nhân.';
  }

  const pendingBarColor = resolvedTheme === 'dark' ? '#f59e0b' : '#fcd34d';

  return (
    <SurfaceCard ariaLabel="Thống kê mục tiêu nhỏ trong tháng" className="p-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0 mt-0.5">
            <CalendarCheck className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span>Kỷ luật cá nhân</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{stats.monthLabel}</span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Tiến bộ mục tiêu nhỏ trong tháng
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-mono-num font-semibold text-teal-700 dark:text-teal-400">
            {stats.completedCount} mục tiêu hoàn thành
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-num">
            Chuỗi {stats.currentStreakDays} ngày
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 py-4 border-b border-slate-100 dark:border-slate-800">
        <div className="pr-3">
          <p className="text-xs text-slate-500 dark:text-slate-400">Tổng mục tiêu nhỏ hoàn thành</p>
          <p className="mt-1 text-xl sm:text-2xl font-mono-num font-bold text-teal-700 dark:text-teal-400">
            {stats.completedCount} mục tiêu
          </p>
          <p className="mt-0.5 text-xs font-mono-num text-slate-500 dark:text-slate-400">
            {stats.completedCount}/{stats.daysInMonth} ngày trong tháng ({stats.completionRateOfMonth}%)
          </p>
        </div>

        <div className="pl-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tỷ lệ hoàn thành mục tiêu đã đặt
          </p>
          <p className="mt-1 text-xl sm:text-2xl font-mono-num font-bold text-slate-900 dark:text-slate-100">
            {stats.completionRateOfRecorded}%
          </p>
          <p className="mt-0.5 text-xs font-mono-num text-slate-500 dark:text-slate-400">
            {stats.completedCount}/{stats.recordedCount} ngày có đặt mục tiêu
          </p>
        </div>
      </div>

      <div className="pt-4 space-y-4">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Tiến độ hoàn thành theo tháng ({stats.monthLabel})
            </span>
            <span className="font-mono-num font-semibold text-teal-700 dark:text-teal-400">
              {stats.completionRateOfMonth}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Tỷ lệ ngày hoàn thành mục tiêu nhỏ trong tháng"
            aria-valuenow={stats.completionRateOfMonth}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
          >
            <div
              className="h-full w-full origin-left rounded-full bg-teal-600 dark:bg-teal-500 transition-transform duration-200 ease-out"
              style={{ transform: `scaleX(${stats.completionRateOfMonth / 100})` }}
            />
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {viewMode === 'chart'
                ? 'Biểu đồ mục tiêu nhỏ hoàn thành theo tuần trong tháng'
                : 'Bản đồ hoàn thành theo từng ngày trong tháng'}
            </p>

            <SegmentedControl
              ariaLabel="Chế độ xem thống kê tháng"
              value={viewMode}
              onChange={setViewMode}
              options={[
                { value: 'chart', label: 'Biểu đồ tuần' },
                { value: 'grid', label: 'Lưới từng ngày' },
              ]}
            />
          </div>

          {viewMode === 'chart' ? (
            <div>
              <div className="h-[180px] w-full">
                <ResponsiveContainer width="100%" height={180} minWidth={0}>
                  <BarChart
                    data={stats.weeklyBreakdown}
                    margin={{ top: 8, right: 8, left: -22, bottom: 0 }}
                    barSize={26}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke={chartPalette.gridStroke}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 12, fill: chartPalette.axisTick }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      domain={[0, 7]}
                      tick={{ fontSize: 11, fill: chartPalette.axisTickMuted }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      content={<MonthlyGoalChartTooltip />}
                      cursor={{ fill: chartPalette.cursorFill }}
                    />
                    <Bar
                      dataKey="completedCount"
                      name="Đã hoàn thành"
                      stackId="goals"
                      fill={chartPalette.barPrimary}
                      radius={[6, 6, 0, 0]}
                    />
                    <Bar
                      dataKey="pendingCount"
                      name="Chưa hoàn thành"
                      stackId="goals"
                      fill={pendingBarColor}
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-sm bg-teal-600 dark:bg-teal-500 inline-block"
                    aria-hidden="true"
                  />
                  <span>Đã hoàn thành (ngày)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-sm bg-amber-300 dark:bg-amber-500 inline-block"
                    aria-hidden="true"
                  />
                  <span>Đã đặt nhưng chưa hoàn thành</span>
                </span>
              </div>
            </div>
          ) : (
            <div>
              <div
                className="grid grid-cols-7 sm:grid-cols-10 gap-1.5"
                aria-label={`Lưới tiến độ mục tiêu nhỏ ${stats.monthLabel}`}
              >
                {stats.dayCells.map((cell) => {
                  const statusLabel =
                    cell.status === 'completed'
                      ? 'Đã hoàn thành'
                      : cell.status === 'pending'
                        ? 'Đã đặt nhưng chưa hoàn thành'
                        : cell.status === 'future'
                          ? 'Ngày sắp tới'
                          : 'Chưa đặt mục tiêu';

                  const tooltip = cell.title
                    ? `Ngày ${formatDailyGoalDateLabel(cell.dateKey)}: ${cell.title} (${statusLabel})`
                    : `Ngày ${formatDailyGoalDateLabel(cell.dateKey)}: ${statusLabel}`;

                  let cellStyle =
                    'bg-slate-100 dark:bg-[#1A2430] text-slate-500 dark:text-slate-400 border border-slate-200/60 dark:border-slate-800';
                  if (cell.status === 'completed') {
                    cellStyle =
                      'bg-teal-600 text-white border border-teal-700 dark:border-teal-500 font-semibold';
                  } else if (cell.status === 'pending') {
                    cellStyle =
                      'bg-amber-50 dark:bg-amber-950/45 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 font-medium';
                  } else if (cell.status === 'future') {
                    cellStyle =
                      'bg-slate-50 dark:bg-[#121A23] text-slate-300 dark:text-slate-600 border border-slate-100 dark:border-slate-800/70';
                  }

                  return (
                    <div
                      key={cell.dateKey}
                      title={tooltip}
                      aria-label={tooltip}
                      className={`h-8 rounded-lg flex items-center justify-center text-[11px] font-mono-num select-none ${cellStyle}`}
                    >
                      {cell.dayNumber}
                    </div>
                  );
                })}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-sm bg-teal-600 dark:bg-teal-500 inline-block"
                    aria-hidden="true"
                  />
                  <span>Hoàn thành</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-sm bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 inline-block"
                    aria-hidden="true"
                  />
                  <span>Chưa hoàn thành</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-sm bg-slate-100 dark:bg-[#1A2430] border border-slate-200 dark:border-slate-700 inline-block"
                    aria-hidden="true"
                  />
                  <span>Chưa đặt mục tiêu</span>
                </span>
              </div>
            </div>
          )}
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed pt-2 border-t border-slate-100 dark:border-slate-800">
          {momentumNote}
        </p>
      </div>
    </SurfaceCard>
  );
}

export function PlanTab({
  plan,
  planHistory,
  profile,
  goal,
  isGenerating,
  togglingDayIndex,
  aiConsent,
  dailyGoal,
  monthlyDailyGoals,
  allDailyGoals,
  smartwatchConnection,
  isSavingSmartwatch,
  reminderTime,
  isSavingDailyGoal,
  isTogglingDailyGoal,
  onSaveDailyGoal,
  onToggleDailyGoal,
  onSaveSmartwatchConnection,
  onGeneratePlan,
  onToggleDayComplete,
  onGoToProfile,
  onGoToGoal,
}: PlanTabProps) {
  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(1);
  const [inspectedPlanId, setInspectedPlanId] = useState<number | null>(plan?.id ?? null);
  const [guidedExercise, setGuidedExercise] = useState<WorkoutExercise | null>(null);

  useEffect(() => {
    setSelectedDayIndex(1);
    setInspectedPlanId(plan?.id ?? null);
  }, [plan?.id]);

  const activePlan =
    (inspectedPlanId != null ? planHistory.find((p) => p.id === inspectedPlanId) : null) ?? plan;

  if (!plan) {
    const canGenerate = Boolean(profile && goal && aiConsent);
    return (
      <div className="space-y-4">
        <DailyGoalTracker
          dailyGoal={dailyGoal}
          isSaving={isSavingDailyGoal}
          isToggling={isTogglingDailyGoal}
          onSave={onSaveDailyGoal}
          onToggle={onToggleDailyGoal}
        />

        <DisciplineStreakCounter goals={monthlyDailyGoals} />

        <SurfaceCard className="p-6 sm:p-8 text-center">
          <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center mx-auto">
            <Sparkles className="w-6 h-6" />
          </div>
          <h1 className="mt-4 text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Chưa có lịch tập Tuần 1
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            {canGenerate
              ? 'Hồ sơ và mục tiêu của bạn đã sẵn sàng. Nhấn nút dưới đây để AI Strategy Engine tạo lịch tập Tuần 1 phù hợp và lưu vào hệ thống.'
              : 'Hãy lưu Hồ sơ người dùng (M01), Thiết lập mục tiêu (M02) và xác nhận đồng ý xử lý dữ liệu sức khỏe trước khi AI xây dựng lịch tập Tuần 1.'}
          </p>

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-2.5">
            {canGenerate ? (
              <Button
                variant="primary"
                size="lg"
                onClick={onGeneratePlan}
                disabled={isGenerating}
                className="w-full sm:w-auto"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {isGenerating ? 'Đang phân tích & tạo lịch...' : 'Tạo lịch tập Tuần 1 bằng AI'}
                </span>
              </Button>
            ) : (
              <>
                {!profile && (
                  <Button
                    variant="primary"
                    size="md"
                    onClick={onGoToProfile}
                    className="w-full sm:w-auto"
                  >
                    Điền Hồ sơ (M01)
                  </Button>
                )}
                {(!goal || !aiConsent) && (
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={onGoToGoal}
                    className="w-full sm:w-auto"
                  >
                    Mở Mục tiêu & Xác nhận (M02)
                  </Button>
                )}
              </>
            )}
          </div>
        </SurfaceCard>

        <SmartwatchSyncPanel
          plan={null}
          reminderTime={reminderTime}
          connection={smartwatchConnection}
          isSaving={isSavingSmartwatch}
          onSaveConnection={onSaveSmartwatchConnection}
        />

        <MonthlyDailyGoalStats goals={monthlyDailyGoals} />

        <PersonalArchiveExportPanel
          allDailyGoals={allDailyGoals}
          planHistory={planHistory}
        />
      </div>
    );
  }

  const resolvedPlan = activePlan ?? plan;
  const days: WorkoutDay[] = Array.isArray(resolvedPlan.scheduleJson)
    ? resolvedPlan.scheduleJson
    : [];
  const activeDay = days.find((d) => d.dayIndex === selectedDayIndex) ?? days[0];
  const completedDays = Array.isArray(resolvedPlan.completedDays)
    ? resolvedPlan.completedDays
    : [];
  const completedDaysCount = days.filter((d) => completedDays.includes(d.dayIndex)).length;
  const totalDaysCount = days.length;
  const workoutDays = days.filter((d) => !d.isRestDay);
  const workoutDaysCount = workoutDays.length;
  const completedWorkoutsCount = workoutDays.filter((d) =>
    completedDays.includes(d.dayIndex)
  ).length;
  const scheduledCalendarMap = new Map(
    (resolvedPlan.strategyV2?.calendarContext.scheduledDays ?? []).map((item) => [
      item.dayIndex,
      item,
    ])
  );
  const activeSports =
    Array.isArray(resolvedPlan.sports) && resolvedPlan.sports.length > 0
      ? resolvedPlan.sports
      : [resolvedPlan.sport];
  const sportsLabel = activeSports.map((s) => SPORT_LABELS[s]?.label ?? s).join(' + ');

  return (
    <div className="space-y-4">
      {(resolvedPlan.isSimulated || resolvedPlan.aiProvider === 'mock') && (
        <AlertBanner
          tone="warning"
          title="Chế độ AI mô phỏng (DEV — không phải Gemini thật)"
        >
          Lịch tập này được tạo bởi Mock AI dùng cho kiểm thử môi trường phát triển, vẫn đi qua đầy đủ bộ kiểm định an toàn nhưng không phải kết quả từ Gemini API production.
        </AlertBanner>
      )}

      <WeeklyProgressSummary days={days} completedDays={completedDays} />

      <DailyGoalTracker
        dailyGoal={dailyGoal}
        isSaving={isSavingDailyGoal}
        isToggling={isTogglingDailyGoal}
        onSave={onSaveDailyGoal}
        onToggle={onToggleDailyGoal}
      />

      <DisciplineStreakCounter goals={monthlyDailyGoals} />

      <StrategyV2RoadmapPanel
        plan={resolvedPlan}
        planHistory={planHistory}
        inspectedPlanId={resolvedPlan.id}
        onSelectVersion={(planId) => {
          setInspectedPlanId(planId);
          setSelectedDayIndex(1);
        }}
      />

      {resolvedPlan.cautiousMode ? (
        <section
          role="alert"
          className="rounded-2xl border border-rose-300 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 p-4 sm:p-5 text-rose-950 dark:text-rose-100"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-2 text-xs sm:text-sm leading-relaxed">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <h2 className="font-bold text-rose-950 dark:text-rose-100 text-sm sm:text-base">
                  Cảnh báo an toàn · Chế độ thận trọng đang bật
                </h2>
              </div>
              <p className="text-rose-900 dark:text-rose-200">{resolvedPlan.safetyAlert}</p>
              {Array.isArray(resolvedPlan.cautionReasons) &&
                resolvedPlan.cautionReasons.length > 0 && (
                  <ul className="space-y-1 list-disc list-inside text-xs text-rose-800 dark:text-rose-200/90 pt-1 border-t border-rose-200/80 dark:border-rose-800/60">
                    {resolvedPlan.cautionReasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                )}
            </div>
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A23] p-4 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              Lưu ý an toàn Tuần 1:{' '}
            </span>
            {resolvedPlan.safetyAlert}
          </div>
        </section>
      )}

      <SurfaceCard className="p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>Tuần 1 / {resolvedPlan.durationWeeks} tuần</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">v{resolvedPlan.versionNumber ?? 1}</span>
              <span aria-hidden="true">·</span>
              <span>{sportsLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{GOAL_LABELS[resolvedPlan.goalType]?.label ?? resolvedPlan.goalType}</span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
              Chiến lược & Lịch tập Tuần 1
            </h1>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3">
            <div className="text-left sm:text-right">
              <p className="text-xs text-slate-500 dark:text-slate-400">Check-in ngày tập</p>
              <p className="text-sm font-mono-num font-bold text-teal-700 dark:text-teal-400">
                {completedWorkoutsCount}/{workoutDaysCount} ngày tập
              </p>
            </div>
            <Button
              variant="secondary"
              size="md"
              onClick={aiConsent ? onGeneratePlan : onGoToGoal}
              disabled={isGenerating}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
              <span>{isGenerating ? 'Đang tạo...' : 'Tạo phiên bản mới'}</span>
            </Button>
          </div>
        </div>

        <p className="mt-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          {resolvedPlan.strategySummary}
        </p>

        <ProgressBar
          completedDaysCount={completedDaysCount}
          totalDaysCount={totalDaysCount}
          completedWorkoutsCount={completedWorkoutsCount}
          workoutDaysCount={workoutDaysCount}
        />

        {Array.isArray(resolvedPlan.coachPrinciples) && resolvedPlan.coachPrinciples.length > 0 && (
          <ul className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
            {resolvedPlan.coachPrinciples.map((principle, idx) => (
              <li key={principle} className="flex items-start gap-2">
                <span className="font-mono-num font-semibold text-teal-700 dark:text-teal-400 shrink-0">
                  0{idx + 1}.
                </span>
                <span>{principle}</span>
              </li>
            ))}
          </ul>
        )}
      </SurfaceCard>

      <div
        role="tablist"
        aria-label="Chọn ngày trong tuần"
        className="grid grid-cols-7 gap-1.5 bg-white dark:bg-[#121A23] p-1.5 rounded-2xl border border-slate-200/90 dark:border-slate-800"
      >
        {days.map((day, idx) => {
          const isSelected = activeDay?.dayIndex === day.dayIndex;
          const isDone = completedDays.includes(day.dayIndex);
          const shortLabel = SHORT_DAY_LABELS[idx] ?? `N${day.dayIndex}`;
          const calendarMeta = scheduledCalendarMap.get(day.dayIndex);
          const shortDate = calendarMeta?.dateKey
            ? `${calendarMeta.dateKey.slice(8, 10)}/${calendarMeta.dateKey.slice(5, 7)}`
            : null;
          return (
            <button
              key={day.dayIndex}
              role="tab"
              aria-selected={isSelected}
              type="button"
              onClick={() => setSelectedDayIndex(day.dayIndex)}
              className={`min-h-[58px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-xs font-semibold transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400 ${
                isSelected
                  ? 'bg-teal-700 dark:bg-teal-600 text-white'
                  : 'bg-transparent text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1A2430]'
              }`}
            >
              <span>{shortLabel}</span>
              {shortDate && (
                <span
                  className={`text-[10px] font-mono-num ${
                    isSelected ? 'text-teal-100' : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {shortDate}
                </span>
              )}
              <span
                className={`text-[10px] font-medium ${
                  isSelected
                    ? 'text-teal-100'
                    : isDone
                      ? 'text-teal-700 dark:text-teal-400'
                      : day.isRestDay
                        ? 'text-slate-400 dark:text-slate-500'
                        : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {isDone ? 'Xong' : day.isRestDay ? 'Nghỉ' : 'Tập'}
              </span>
            </button>
          );
        })}
      </div>

      {activeDay && (
        <SurfaceCard className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {activeDay.dayLabel}
                </span>
                {scheduledCalendarMap.get(activeDay.dayIndex)?.dateKey && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">
                      {formatDailyGoalDateLabel(
                        scheduledCalendarMap.get(activeDay.dayIndex)!.dateKey
                      )}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">
                      {scheduledCalendarMap.get(activeDay.dayIndex)!.timeWindow}
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{activeDay.isRestDay ? 'Ngày nghỉ phục hồi' : 'Ngày tập chính'}</span>
                <span aria-hidden="true">·</span>
                <span>Cường độ {activeDay.intensity}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-mono-num">
                  <Clock className="w-3.5 h-3.5" />
                  {activeDay.estimatedMinutes} phút
                </span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1">
                {activeDay.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Trọng tâm: {activeDay.focusArea}
              </p>
            </div>

            <button
              type="button"
              disabled={togglingDayIndex === activeDay.dayIndex}
              onClick={() => onToggleDayComplete(resolvedPlan.id, activeDay.dayIndex)}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400 ${
                completedDays.includes(activeDay.dayIndex)
                  ? 'bg-teal-50 dark:bg-teal-950/55 text-teal-800 dark:text-teal-200 border border-teal-300 dark:border-teal-700'
                  : 'bg-slate-900 dark:bg-teal-600 text-white hover:bg-slate-800 dark:hover:bg-teal-500'
              }`}
            >
              {completedDays.includes(activeDay.dayIndex) ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <span>Đã check-in ngày này</span>
                </>
              ) : (
                <>
                  <Circle className="w-4 h-4" />
                  <span>Check-in ngày này</span>
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs leading-relaxed">
            <div className="rounded-xl bg-slate-50 dark:bg-[#1A2430] border border-slate-100 dark:border-slate-800 p-3.5">
              <p className="font-semibold text-slate-900 dark:text-slate-100">Khởi động</p>
              <p className="text-slate-600 dark:text-slate-300 mt-1">{activeDay.warmup}</p>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-[#1A2430] border border-slate-100 dark:border-slate-800 p-3.5">
              <p className="font-semibold text-slate-900 dark:text-slate-100">Giãn cơ cuối buổi</p>
              <p className="text-slate-600 dark:text-slate-300 mt-1">{activeDay.cooldown}</p>
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {activeDay.isRestDay ? 'Hoạt động phục hồi gợi ý' : 'Danh sách bài tập tham khảo'}
              </h3>
              {!activeDay.isRestDay && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Check-in hiện áp dụng theo ngày (chưa theo dõi hoàn thành từng bài riêng lẻ)
                </span>
              )}
            </div>

            {activeDay.exercises.length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#1A2430] rounded-xl p-4 border border-slate-100 dark:border-slate-800">
                Ngày nghỉ hoàn toàn để cơ bắp và hệ thần kinh phục hồi. Hãy ngủ đủ giấc và uống đủ nước.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden">
                {activeDay.exercises.map((ex, idx) => (
                  <div key={`${ex.name}-${idx}`} className="p-4 bg-white dark:bg-[#16202B] space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          <span className="font-mono-num text-teal-700 dark:text-teal-400 mr-1.5">
                            0{idx + 1}.
                          </span>
                          {ex.name}
                        </p>
                      </div>
                      <div className="text-right shrink-0 font-mono-num text-xs font-semibold text-slate-800 dark:text-slate-200">
                        <span>{ex.sets}</span>
                        <span className="mx-1 text-slate-400 dark:text-slate-500">·</span>
                        <span>{ex.repsOrDuration}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                        {ex.restSeconds > 0 && (
                          <span className="font-mono-num">Nghỉ {ex.restSeconds} giây</span>
                        )}
                        {ex.restSeconds > 0 && <span aria-hidden="true">·</span>}
                        <span className="text-slate-600 dark:text-slate-300">{ex.note}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setGuidedExercise(ex)}
                        className="min-h-[36px] px-3 py-1 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 hover:bg-teal-100/80 dark:hover:bg-teal-950/70 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                      >
                        <PlayCircle className="w-3.5 h-3.5" />
                        <span>Hướng dẫn</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/70 px-4 py-3 text-xs text-amber-950 dark:text-amber-100 leading-relaxed">
            <span className="font-semibold">Ghi chú an toàn buổi tập: </span>
            {activeDay.safetyNote}
          </div>
        </SurfaceCard>
      )}

      <ExerciseGuideSheet
        open={Boolean(guidedExercise)}
        onClose={() => setGuidedExercise(null)}
        exercise={guidedExercise}
        sport={resolvedPlan.sport}
      />

      <SmartwatchSyncPanel
        plan={plan}
        reminderTime={reminderTime}
        connection={smartwatchConnection}
        isSaving={isSavingSmartwatch}
        onSaveConnection={onSaveSmartwatchConnection}
      />

      <WorkoutHistoryTable plans={planHistory} />

      <MonthlyDailyGoalStats goals={monthlyDailyGoals} />

      <PersonalArchiveExportPanel
        allDailyGoals={allDailyGoals}
        planHistory={planHistory}
      />
    </div>
  );
}
