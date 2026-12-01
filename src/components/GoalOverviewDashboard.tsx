import { useMemo, useState } from 'react';
import { ArrowRight, TrendingUp } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTheme } from '../contexts/ThemeContext.tsx';
import type { DailyGoalData } from '../lib/dailyGoal.ts';
import {
  calculateCompletedExercisesByWeekday,
  calculateOverallDisciplineProgress,
  type PlanCompletionPoint,
  type WeekdayChartScope,
  type WeekdayExercisePoint,
} from '../lib/overallProgress.ts';
import type { WorkoutPlanData } from '../shared/types.ts';
import { Button, EmptyState, SegmentedControl, SurfaceCard } from './ui/DesignSystem.tsx';

interface GoalOverviewDashboardProps {
  planHistory: WorkoutPlanData[];
  allDailyGoals: DailyGoalData[];
  goalDurationWeeks: number;
  onGoToPlan?: () => void;
}

function WeekdayExercisesTooltip({
  active,
  payload,
  scope,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: WeekdayExercisePoint }>;
  scope: WeekdayChartScope;
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const point = payload[0]?.payload;
  if (!point) {
    return null;
  }

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#121A23] px-3 py-2 shadow-md text-xs">
      <p className="font-semibold text-slate-900 dark:text-slate-100">{point.fullLabel}</p>
      {scope === 'latest' && point.isRestDay ? (
        <p className="text-slate-500 dark:text-slate-400 mt-1">Ngày nghỉ phục hồi theo lịch</p>
      ) : (
        <>
          <p className="font-mono-num font-semibold text-teal-700 dark:text-teal-400 mt-1">
            Hoàn thành: {point.completedExercises} bài tập
          </p>
          <p className="font-mono-num text-slate-500 dark:text-slate-400 mt-0.5">
            Kế hoạch: {point.plannedExercises} bài tập
            {point.checkedInSessions > 0 ? ` · ${point.checkedInSessions} buổi đã check-in` : ''}
          </p>
        </>
      )}
    </div>
  );
}

function PlanTrendTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: PlanCompletionPoint }>;
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const point = payload[0]?.payload;
  if (!point) {
    return null;
  }

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#121A23] px-3 py-2 shadow-md text-xs">
      <p className="font-semibold text-slate-900 dark:text-slate-100">{point.label}</p>
      <p className="font-mono-num font-semibold text-teal-700 dark:text-teal-400 mt-1">
        Hoàn thành: {point.completionRate}%
      </p>
      <p className="font-mono-num text-slate-500 dark:text-slate-400 mt-0.5">
        {point.checkedInWorkoutDays}/{point.totalWorkoutDays} ngày tập chính đã check-in
      </p>
    </div>
  );
}

export function GoalOverviewDashboard({
  planHistory,
  allDailyGoals,
  goalDurationWeeks,
  onGoToPlan,
}: GoalOverviewDashboardProps) {
  const { chartPalette } = useTheme();
  const [weekdayScope, setWeekdayScope] = useState<WeekdayChartScope>('latest');

  const metrics = useMemo(
    () =>
      calculateOverallDisciplineProgress({
        plans: planHistory,
        allDailyGoals,
        goalDurationWeeks,
      }),
    [planHistory, allDailyGoals, goalDurationWeeks]
  );

  const weeklyExercises = useMemo(
    () => calculateCompletedExercisesByWeekday(planHistory, weekdayScope),
    [planHistory, weekdayScope]
  );

  const yAxisMax = useMemo(() => {
    const maxVal = Math.max(...weeklyExercises.days.map((d) => d.completedExercises), 0);
    return maxVal > 0 ? Math.max(4, Math.ceil(maxVal * 1.2)) : 4;
  }, [weeklyExercises.days]);

  let disciplineSummaryText =
    'Bắt đầu tuần kỷ luật đầu tiên bằng cách tạo lịch tập tuần hoặc hoàn thành một mục tiêu nhỏ hằng ngày.';
  if (metrics.disciplinedWeeksCount >= metrics.targetWeeks) {
    disciplineSummaryText =
      'Bạn đã hoàn thành đủ số tuần duy trì kỷ luật của lộ trình mục tiêu! Hãy đặt mục tiêu tiếp theo để tiếp tục nâng cấp bản thân.';
  } else if (metrics.averageWorkoutCompletionRate >= 75 && metrics.disciplinedWeeksCount > 0) {
    disciplineSummaryText =
      'Độ ổn định rất tốt! Tỷ lệ duy trì lịch tập trung bình đang ở mức cao, tiếp tục giữ nhịp qua từng tuần.';
  } else if (metrics.hasAnyActivity) {
    disciplineSummaryText =
      'Bạn đang xây dựng nền tảng kỷ luật cá nhân. Duy trì check-in đều đặn mỗi tuần để thấy rõ sự tiến bộ dài hạn.';
  }

  return (
    <SurfaceCard ariaLabel="Bảng điều khiển tiến độ kỷ luật tổng thể">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0 mt-0.5">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span>Tổng quan phát triển cá nhân</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">Lộ trình {metrics.targetWeeks} tuần</span>
              {metrics.totalPlansCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">{metrics.totalPlansCount} lịch tuần</span>
                </>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Tiến độ kỷ luật tổng thể
            </h2>
          </div>
        </div>

        {onGoToPlan && metrics.totalPlansCount > 0 && (
          <Button variant="secondary" size="md" onClick={onGoToPlan}>
            <span>Mở lịch tập tuần</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800 py-4 border-b border-slate-100 dark:border-slate-800 gap-3 sm:gap-0">
        <div className="sm:pr-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Số tuần đã duy trì kỷ luật</p>
          <p className="mt-1 text-xl sm:text-2xl font-mono-num font-bold text-teal-700 dark:text-teal-400">
            {metrics.disciplinedWeeksCount}/{metrics.targetWeeks} tuần
          </p>
          <p className="mt-0.5 text-xs font-mono-num text-slate-500 dark:text-slate-400">
            Chuỗi {metrics.consecutiveDisciplinedWeeks} tuần liên tiếp · Đạt {metrics.goalWeekProgressPercent}%
          </p>
        </div>

        <div className="pt-3 sm:pt-0 sm:px-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tỷ lệ hoàn thành bài tập trung bình
          </p>
          <p className="mt-1 text-xl sm:text-2xl font-mono-num font-bold text-slate-900 dark:text-slate-100">
            {metrics.averageWorkoutCompletionRate}%
          </p>
          <p className="mt-0.5 text-xs font-mono-num text-slate-500 dark:text-slate-400">
            {metrics.totalCheckedInWorkoutDays}/{metrics.totalPlannedWorkoutDays} ngày tập chính đã check-in
          </p>
        </div>

        <div className="pt-3 sm:pt-0 sm:pl-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Mục tiêu nhỏ đã hoàn thành</p>
          <p className="mt-1 text-xl sm:text-2xl font-mono-num font-bold text-slate-900 dark:text-slate-100">
            {metrics.completedDailyGoalsCount} mục tiêu
          </p>
          <p className="mt-0.5 text-xs font-mono-num text-slate-500 dark:text-slate-400">
            {metrics.dailyGoalCompletionRate}% mục tiêu đã đặt · Chuỗi {metrics.currentDailyStreak} ngày
          </p>
        </div>
      </div>

      <div className="pt-4 space-y-5">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Tiến độ hoàn thành lộ trình {metrics.targetWeeks} tuần
            </span>
            <span className="font-mono-num font-semibold text-teal-700 dark:text-teal-400">
              {metrics.goalWeekProgressPercent}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Tỷ lệ số tuần đã duy trì kỷ luật so với lộ trình mục tiêu"
            aria-valuenow={metrics.goalWeekProgressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-[#1A2430] overflow-hidden"
          >
            <div
              className="h-full w-full origin-left rounded-full bg-teal-600 dark:bg-teal-500 transition-transform duration-200 ease-out"
              style={{ transform: `scaleX(${metrics.goalWeekProgressPercent / 100})` }}
            />
          </div>
        </div>

        {planHistory.length > 0 ? (
          <>
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 mb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Số bài tập hoàn thành theo từng ngày trong tuần
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    <span className="font-mono-num text-slate-700 dark:text-slate-200 font-medium">
                      {weeklyExercises.totalCompletedExercises}/{weeklyExercises.totalPlannedExercises} bài tập
                    </span>
                    {weeklyExercises.peakDay ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">
                          Cao điểm: {weeklyExercises.peakDay.fullLabel} ({weeklyExercises.peakDay.completedExercises} bài)
                        </span>
                      </>
                    ) : (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Chưa có buổi tập nào được check-in</span>
                      </>
                    )}
                  </div>
                </div>

                {planHistory.length > 1 && (
                  <SegmentedControl<WeekdayChartScope>
                    ariaLabel="Phạm vi thống kê bài tập theo thứ trong tuần"
                    value={weekdayScope}
                    onChange={setWeekdayScope}
                    options={[
                      { value: 'latest', label: 'Tuần gần nhất' },
                      { value: 'all', label: `Tất cả (${planHistory.length} lịch)` },
                    ]}
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1 mb-2 text-[11px] text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-xs bg-teal-600 dark:bg-teal-500 inline-block"
                    aria-hidden="true"
                  />
                  <span>Bài tập trong buổi đã check-in</span>
                </span>
                {weeklyExercises.peakDay && (
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-xs bg-teal-800 dark:bg-teal-300 inline-block"
                      aria-hidden="true"
                    />
                    <span>Ngày nỗ lực cao nhất</span>
                  </span>
                )}
              </div>

              <div
                className="h-[188px] w-full"
                aria-label="Biểu đồ cột số lượng bài tập hoàn thành theo từng ngày trong tuần từ Thứ 2 đến Chủ nhật"
              >
                <ResponsiveContainer width="100%" height={188} minWidth={0}>
                  <BarChart
                    data={weeklyExercises.days}
                    margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                    barSize={30}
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
                      domain={[0, yAxisMax]}
                      tick={{ fontSize: 11, fill: chartPalette.axisTickMuted }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      content={<WeekdayExercisesTooltip scope={weekdayScope} />}
                      cursor={{ fill: chartPalette.cursorFill }}
                    />
                    <Bar
                      dataKey="completedExercises"
                      name="Bài tập hoàn thành"
                      radius={[6, 6, 0, 0]}
                      background={{ fill: chartPalette.barTrackFill, radius: 6 }}
                    >
                      {weeklyExercises.days.map((entry) => {
                        const isPeak =
                          weeklyExercises.peakDay !== null &&
                          entry.dayIndex === weeklyExercises.peakDay.dayIndex &&
                          entry.completedExercises > 0;
                        const fill = isPeak
                          ? chartPalette.barPeak
                          : entry.completedExercises > 0
                            ? chartPalette.barPrimary
                            : chartPalette.barEmpty;
                        return <Cell key={`weekday-cell-${entry.dayIndex}`} fill={fill} />;
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {weeklyExercises.totalCompletedExercises === 0 && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Hãy check-in buổi tập đầu tiên tại tab Hôm nay hoặc Lịch tập tuần để các cột nỗ lực theo ngày được cập nhật.
                </p>
              )}
            </div>

            {metrics.planTrend.length > 0 && (
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Tỷ lệ check-in ngày tập chính qua các lịch tuần (%)
                  </p>
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                    <span
                      className="w-2.5 h-2.5 rounded-xs bg-teal-600 dark:bg-teal-500 inline-block"
                      aria-hidden="true"
                    />
                    <span>Tỷ lệ check-in (%)</span>
                  </span>
                </div>
                <div className="h-[156px] w-full">
                  <ResponsiveContainer width="100%" height={156} minWidth={0}>
                    <BarChart
                      data={metrics.planTrend}
                      margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                      barSize={28}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke={chartPalette.gridStroke}
                      />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 12, fill: chartPalette.axisTickMuted }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        domain={[0, 100]}
                        tick={{ fontSize: 11, fill: chartPalette.axisTickMuted }}
                        axisLine={false}
                        tickLine={false}
                        unit="%"
                      />
                      <Tooltip
                        content={<PlanTrendTooltip />}
                        cursor={{ fill: chartPalette.cursorFill }}
                      />
                      <Bar
                        dataKey="completionRate"
                        name="Tỷ lệ check-in"
                        fill={chartPalette.barPrimary}
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </>
        ) : (
          <EmptyState
            title="Chưa có dữ liệu lịch tập tuần"
            description="Hãy hoàn tất thiết lập mục tiêu bên dưới và tạo lịch Tuần 1 để theo dõi biểu đồ bài tập hoàn thành theo từng ngày trong tuần."
          />
        )}

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            {disciplineSummaryText}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Lưu ý đo lường: Số bài tập theo ngày và tỷ lệ hoàn thành trung bình được tổng hợp từ các ngày tập chính đã check-in (ghi nhận ở cấp buổi/ngày, chưa theo dõi hoàn thành từng hiệp lẻ).
          </p>
        </div>
      </div>
    </SurfaceCard>
  );
}
