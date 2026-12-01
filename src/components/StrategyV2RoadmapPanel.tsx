import { useState } from 'react';
import {
  Activity,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronDown,
  Compass,
  Flag,
  GitBranch,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import {
  SPORT_LABELS,
  TIME_SLOT_LABELS,
  type FeasibilityStatus,
  type StrategyV2Blueprint,
  type WorkoutPlanData,
} from '../shared/types.ts';
import { BottomSheet, Button, SurfaceCard } from './ui/DesignSystem.tsx';

interface StrategyV2RoadmapPanelProps {
  plan: WorkoutPlanData;
  planHistory: WorkoutPlanData[];
  inspectedPlanId: number;
  onSelectVersion: (planId: number) => void;
}

const FEASIBILITY_META: Record<
  FeasibilityStatus,
  { label: string; textClass: string; boxClass: string }
> = {
  feasible: {
    label: 'Khả thi tốt',
    textClass: 'text-teal-800 dark:text-teal-300',
    boxClass: 'bg-teal-50/70 dark:bg-teal-950/45 border-teal-200 dark:border-teal-800/70',
  },
  ambitious_adjust: {
    label: 'Tham vọng · Cần giãn tiến độ',
    textClass: 'text-amber-900 dark:text-amber-300',
    boxClass: 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/70',
  },
  caution_required: {
    label: 'Ưu tiên Chế độ thận trọng',
    textClass: 'text-rose-900 dark:text-rose-300',
    boxClass: 'bg-rose-50/80 dark:bg-rose-950/45 border-rose-200 dark:border-rose-800/70',
  },
};

function formatDateShort(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  const d = String(parsed.getDate()).padStart(2, '0');
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const y = parsed.getFullYear();
  return `${d}/${m}/${y}`;
}

export function StrategyV2RoadmapPanel({
  plan,
  planHistory,
  inspectedPlanId,
  onSelectVersion,
}: StrategyV2RoadmapPanelProps) {
  const [isVersionSheetOpen, setIsVersionSheetOpen] = useState(false);

  const strategy: StrategyV2Blueprint | undefined = plan.strategyV2;
  const activeSports =
    Array.isArray(plan.sports) && plan.sports.length > 0 ? plan.sports : [plan.sport];
  const sportsText = activeSports.map((s) => SPORT_LABELS[s]?.label ?? s).join(' + ');

  if (!strategy) {
    return (
      <SurfaceCard className="space-y-2">
        <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-bold text-sm">
          <Compass className="w-4 h-4 text-teal-700 dark:text-teal-400" />
          <h2>Chiến lược phiên bản cũ (Sprint 01)</h2>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Kế hoạch này được tạo trước khi nâng cấp Strategy Engine v2. Hãy nhấn &ldquo;Tạo phiên bản mới&rdquo; hoặc cập nhật mục tiêu ở tab Mục tiêu để sinh lộ trình đa giai đoạn, khối lượng theo từng môn và nhiệm vụ hằng ngày.
        </p>
      </SurfaceCard>
    );
  }

  const feasibilityMeta =
    FEASIBILITY_META[strategy.feasibility.status] ?? FEASIBILITY_META.feasible;

  return (
    <div className="space-y-4">
      {planHistory.length > 0 && (
        <SurfaceCard ariaLabel="Quản lý phiên bản kế hoạch" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2 min-w-0">
              <GitBranch className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Phiên bản kế hoạch & Lịch sử điều chỉnh
                </h2>
                <p className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                  Đang xem v{plan.versionNumber ?? 1} · {planHistory.length} phiên bản đã lưu
                </p>
              </div>
            </div>

            {planHistory.length > 1 && (
              <Button
                variant="secondary"
                size="md"
                onClick={() => setIsVersionSheetOpen(true)}
              >
                <span>Chọn phiên bản</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {planHistory.slice(0, 6).map((item, idx) => {
              const versionNum = item.versionNumber ?? planHistory.length - idx;
              const isSelected = item.id === inspectedPlanId;
              const isLatest = idx === 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectVersion(item.id)}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400 ${
                    isSelected
                      ? 'border-teal-700 dark:border-teal-500 bg-teal-50/80 dark:bg-teal-950/50 text-slate-900 dark:text-slate-100'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#16202B] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-mono-num font-bold">
                    <span>v{versionNum}</span>
                    {isLatest && (
                      <span className="text-[11px] font-sans font-semibold text-teal-700 dark:text-teal-400">
                        · Hiện hành
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num mt-0.5">
                    {formatDateShort(item.createdAt)}
                  </p>
                </button>
              );
            })}
          </div>

          {plan.revisionReason && (
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed pt-2 border-t border-slate-100 dark:border-slate-800">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Lý do phiên bản v{plan.versionNumber ?? 1}:{' '}
              </span>
              {plan.revisionReason}
            </p>
          )}
        </SurfaceCard>
      )}

      <SurfaceCard ariaLabel="Chiến lược tổng thể Strategy Engine v2" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span>Chiến lược đa giai đoạn</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">v{plan.versionNumber ?? 1}</span>
              <span aria-hidden="true">·</span>
              <span>{sportsText}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                {TIME_SLOT_LABELS[strategy.calendarContext.preferredTimeSlot]?.window ?? '18:00–20:00'} (
                {strategy.calendarContext.timezone})
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
              Bản đồ chiến lược toàn thời hạn ({plan.durationWeeks} tuần)
            </h2>
          </div>

          <div className="text-left sm:text-right shrink-0">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Điểm khả thi mục tiêu</p>
            <p className={`text-sm font-mono-num font-bold ${feasibilityMeta.textClass}`}>
              {strategy.feasibility.score}/100 · {feasibilityMeta.label}
            </p>
          </div>
        </div>

        {/* Q1 & Q2: Ultimate Goal & Current Position */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl bg-slate-50 dark:bg-[#1A2430] border border-slate-200/70 dark:border-slate-800 p-4 space-y-1.5">
            <p className="text-xs font-semibold text-teal-800 dark:text-teal-400">
              01. Mục tiêu cuối cùng
            </p>
            <p className="text-sm text-slate-900 dark:text-slate-100 font-medium leading-relaxed">
              {strategy.ultimateGoal}
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-[#1A2430] border border-slate-200/70 dark:border-slate-800 p-4 space-y-1.5">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              02. Bạn đang ở đâu hiện tại
            </p>
            <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
              {strategy.currentPosition}
            </p>
          </div>
        </div>

        <div className={`rounded-xl border p-3.5 text-xs leading-relaxed ${feasibilityMeta.boxClass}`}>
          <p className={`font-semibold ${feasibilityMeta.textClass}`}>
            Đánh giá khả thi ({strategy.feasibility.weeklyDeltaRequired})
          </p>
          <p className="mt-1 text-slate-800 dark:text-slate-200">{strategy.feasibility.rationale}</p>
          {strategy.feasibility.adjustments.length > 0 && (
            <ul className="mt-2 space-y-1 list-disc list-inside text-slate-700 dark:text-slate-300">
              {strategy.feasibility.adjustments.map((adj) => (
                <li key={adj}>{adj}</li>
              ))}
            </ul>
          )}
        </div>

        {/* Q3: Multi-phase roadmap + milestones */}
        <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <CalendarRange className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              03. Lộ trình từng giai đoạn & Cột mốc đo lường
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {strategy.phases.map((phase) => (
              <div
                key={phase.phaseNumber}
                className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#16202B] p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono-num font-bold text-teal-700 dark:text-teal-400">
                    Giai đoạn {phase.phaseNumber}
                  </span>
                  <span className="font-mono-num text-slate-500 dark:text-slate-400">
                    Tuần {phase.weekStart}–{phase.weekEnd}
                  </span>
                </div>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{phase.name}</p>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {phase.objective}
                </p>
                <p className="text-[11px] font-mono-num font-medium text-slate-700 dark:text-slate-300 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                  Khối lượng: {phase.weeklyVolumeTarget}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Cột mốc: {phase.milestone}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            {strategy.milestones.map((ms) => (
              <div
                key={`${ms.weekNumber}-${ms.title}`}
                className="p-3.5 bg-slate-50/50 dark:bg-[#1A2430]/60 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 text-xs"
              >
                <div className="flex items-start gap-2.5">
                  <Flag className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      <span className="font-mono-num text-teal-700 dark:text-teal-400 mr-1.5">
                        Tuần {ms.weekNumber}
                      </span>
                      {ms.title}
                    </p>
                    <p className="text-slate-600 dark:text-slate-300 mt-0.5">{ms.measurableCheck}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Tiêu chí đạt: {ms.passCriteria}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Q4: Volume allocation per sport */}
        <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              04. Phân bổ khối lượng tập luyện theo từng môn
            </h3>
          </div>

          <div className="overflow-x-auto border border-slate-200/80 dark:border-slate-800 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#1A2430] border-b border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                  <th scope="col" className="py-2.5 px-3 font-semibold">
                    Bộ môn
                  </th>
                  <th scope="col" className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    Tần suất
                  </th>
                  <th scope="col" className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    Khối lượng tuần
                  </th>
                  <th scope="col" className="py-2.5 px-3 font-semibold">
                    Phân bổ cường độ & Lý giải
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-[#121A23]">
                {strategy.volumeAllocation.map((vol) => (
                  <tr key={vol.sport}>
                    <td className="py-3 px-3 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap align-top">
                      {vol.sportLabel}
                    </td>
                    <td className="py-3 px-3 font-mono-num font-semibold text-teal-700 dark:text-teal-400 whitespace-nowrap align-top">
                      {vol.sessionsPerWeek} buổi/tuần
                    </td>
                    <td className="py-3 px-3 font-mono-num text-slate-800 dark:text-slate-200 whitespace-nowrap align-top">
                      <p className="font-semibold">{vol.volumeMetricLabel}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {vol.weeklyMinutes} phút/tuần
                      </p>
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300 align-top">
                      <p className="font-medium text-slate-800 dark:text-slate-200">
                        {vol.intensityDistribution}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {vol.rationale}
                      </p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Q5: Today's directive & daily commitments */}
        <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              05. Nhiệm vụ hôm nay & Cam kết hằng ngày từ chiến lược
            </h3>
          </div>
          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {strategy.todayDirective}
          </p>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {strategy.dailyCommitments.slice(0, 6).map((task) => (
              <li
                key={task.id}
                className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#1A2430]/70 p-3 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {task.title}
                  </span>
                  <span className="font-mono-num text-[11px] text-teal-700 dark:text-teal-400 shrink-0">
                    {task.estimatedMinutes}p
                  </span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{task.detail}</p>
              </li>
            ))}
          </ul>
        </div>

        {/* Q6 & Q7: Reassessment & Adjustment signals */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="rounded-xl bg-slate-50 dark:bg-[#1A2430] border border-slate-200/70 dark:border-slate-800 p-4 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
              <RefreshCw className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
              <span>06. Khi nào cần đánh giá lại?</span>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {strategy.reassessmentSchedule}
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-[#1A2430] border border-slate-200/70 dark:border-slate-800 p-4 space-y-1.5">
            <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
              07. Dữ liệu cần theo dõi để điều chỉnh
            </p>
            <ul className="space-y-1 list-disc list-inside text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {strategy.adjustmentSignals.map((sig) => (
                <li key={sig}>{sig}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Q8: Stop, recover, or consult a specialist */}
        <div className="rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/45 p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-rose-950 dark:text-rose-200">
            <ShieldAlert className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0" />
            <span>08. Khi nào cần dừng tập, phục hồi hoặc tham khảo chuyên gia?</span>
          </div>
          <ul className="space-y-1 list-disc list-inside text-xs text-rose-900 dark:text-rose-200/90 leading-relaxed">
            {strategy.stopAndEscalateCriteria.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </div>
      </SurfaceCard>

      {/* Mobile-friendly BottomSheet for full plan version history selection */}
      <BottomSheet
        open={isVersionSheetOpen}
        onClose={() => setIsVersionSheetOpen(false)}
        title="Chọn phiên bản chiến lược"
        subtitle="Xem lại lịch sử điều chỉnh và so sánh từng phiên bản đã lưu"
      >
        <div className="space-y-2">
          {planHistory.map((item, idx) => {
            const versionNum = item.versionNumber ?? planHistory.length - idx;
            const isSelected = item.id === inspectedPlanId;
            const isLatest = idx === 0;
            const itemSports =
              Array.isArray(item.sports) && item.sports.length > 0 ? item.sports : [item.sport];
            const itemSportsLabel = itemSports.map((s) => SPORT_LABELS[s]?.label ?? s).join(' + ');

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectVersion(item.id);
                  setIsVersionSheetOpen(false);
                }}
                className={`w-full min-h-[56px] p-3.5 rounded-xl border text-left transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                  isSelected
                    ? 'border-teal-700 dark:border-teal-500 bg-teal-50/80 dark:bg-teal-950/50'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#16202B] hover:bg-slate-50 dark:hover:bg-slate-800/80'
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs">
                    <span className="font-mono-num font-bold text-slate-900 dark:text-slate-100">
                      Phiên bản v{versionNum}
                    </span>
                    {isLatest && (
                      <span className="font-semibold text-teal-700 dark:text-teal-400">
                        · Hiện hành
                      </span>
                    )}
                    <span aria-hidden="true" className="text-slate-400">
                      ·
                    </span>
                    <span className="font-mono-num text-slate-500 dark:text-slate-400">
                      {formatDateShort(item.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {itemSportsLabel} · {item.durationWeeks} tuần
                  </p>
                  {item.revisionReason && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      {item.revisionReason}
                    </p>
                  )}
                </div>

                {isSelected && (
                  <Check className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                )}
              </button>
            );
          })}
        </div>
      </BottomSheet>
    </div>
  );
}
