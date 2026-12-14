import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Dumbbell,
  Play,
  PlayCircle,
  Search,
  Sparkles,
  Volume2,
  Youtube,
} from 'lucide-react';
import {
  getAllExerciseGuides,
  resolveExerciseGuide,
  type ExerciseGuideCategory,
  type ExerciseVisualGuide,
} from '../lib/exerciseGuideCatalog.ts';
import { DEFAULT_WRIST_REMINDER_PREFS } from '../lib/focusWorkoutTools.ts';
import { resolveTodayScheduledDay } from '../services/strategyEngineV2.ts';
import {
  SPORT_LABELS,
  type SportOption,
  type WorkoutDay,
  type WorkoutExercise,
  type WorkoutPlanData,
} from '../shared/types.ts';
import { BiomechanicsPostureDiagram, ExerciseGuideSheet } from './ExerciseGuideSheet.tsx';
import { GuidedWorkoutPlayer } from './GuidedWorkoutPlayer.tsx';
import { Button, SegmentedControl, SurfaceCard } from './ui/DesignSystem.tsx';

type CategoryFilter = 'all' | ExerciseGuideCategory;

const CATEGORY_FILTER_OPTIONS: Array<{ value: CategoryFilter; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'home_workout', label: 'Tại nhà' },
  { value: 'gym', label: 'Phòng Gym' },
  { value: 'running', label: 'Chạy bộ' },
  { value: 'recovery', label: 'Giãn cơ' },
];

const CATEGORY_DISPLAY_LABELS: Record<ExerciseGuideCategory, string> = {
  home_workout: 'Tập tại nhà',
  gym: 'Phòng Gym',
  running: 'Chạy bộ',
  recovery: 'Giãn cơ & Phục hồi',
};

interface ExerciseLibraryTabProps {
  plan: WorkoutPlanData | null;
  streakDays: number;
  onStartTodayWorkout: () => void;
  onGoToGoal: () => void;
}

function buildQuickDrillDay(guide: ExerciseVisualGuide): WorkoutDay {
  return {
    dayIndex: 1,
    dayLabel: 'Tập thử kỹ thuật',
    isRestDay: false,
    title: `Tập chuẩn kỹ thuật: ${guide.canonicalTitle}`,
    focusArea: guide.targetMuscles.join(' · '),
    estimatedMinutes: 8,
    intensity: 'Nhẹ',
    warmup: 'Xoay nhẹ khớp cổ tay, vai, hông và cổ chân trong 1–2 phút trước khi vào động tác.',
    cooldown: 'Thả lỏng cơ mục tiêu và hít thở sâu 4–6 nhịp sau khi hoàn thành.',
    safetyNote: guide.easierVariation,
    exercises: [
      {
        name: guide.canonicalTitle,
        sets: guide.defaultSets,
        repsOrDuration: guide.defaultReps,
        restSeconds: guide.defaultRestSeconds,
        note: guide.breathingCue,
      },
    ],
  };
}

export function ExerciseLibraryTab({
  plan,
  streakDays,
  onStartTodayWorkout,
  onGoToGoal,
}: ExerciseLibraryTabProps) {
  const allGuides = useMemo(() => getAllExerciseGuides(), []);
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [selectedGuideState, setSelectedGuideState] = useState<{
    exercise: WorkoutExercise;
    sport?: SportOption;
    initialTab: 'visual' | 'video';
  } | null>(null);
  const [quickDrillGuide, setQuickDrillGuide] = useState<ExerciseVisualGuide | null>(null);
  const [quickDrillCompleted, setQuickDrillCompleted] = useState(false);

  const todayWorkout = useMemo(() => {
    if (!plan) return null;
    const resolved = resolveTodayScheduledDay(plan.scheduleJson, plan.strategyV2);
    return (
      resolved.day ??
      plan.scheduleJson.find((d) => !d.isRestDay) ??
      null
    );
  }, [plan]);

  const filteredGuides = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allGuides.filter((guide) => {
      if (category !== 'all' && guide.category !== category) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        guide.canonicalTitle,
        ...guide.targetMuscles,
        CATEGORY_DISPLAY_LABELS[guide.category],
        guide.difficultyLabel,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [allGuides, category, searchQuery]);

  const openGuide = (
    exercise: WorkoutExercise,
    initialTab: 'visual' | 'video' = 'visual',
    sport?: SportOption
  ) => {
    setSelectedGuideState({ exercise, sport, initialTab });
  };

  if (quickDrillGuide) {
    const drillDay = buildQuickDrillDay(quickDrillGuide);
    const drillSport: SportOption = quickDrillGuide.sports[0] ?? 'home_workout';
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setQuickDrillGuide(null);
              setQuickDrillCompleted(false);
            }}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#121A23] text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-[#1A2430] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <span>Quay lại kho hướng dẫn</span>
          </button>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
            Chế độ tập thử kỹ thuật
          </span>
        </div>

        <GuidedWorkoutPlayer
          day={drillDay}
          sport={drillSport}
          streakDays={streakDays}
          isTodayCheckedIn={quickDrillCompleted}
          isCheckingIn={false}
          wristReminderPrefs={DEFAULT_WRIST_REMINDER_PREFS}
          onCheckInToday={async () => {
            setQuickDrillCompleted(true);
          }}
          onOpenExerciseGuide={(ex) => openGuide(ex, 'video', drillSport)}
          onExitFocusMode={() => {
            setQuickDrillGuide(null);
            setQuickDrillCompleted(false);
          }}
        />

        <ExerciseGuideSheet
          open={Boolean(selectedGuideState)}
          onClose={() => setSelectedGuideState(null)}
          exercise={selectedGuideState?.exercise ?? null}
          sport={selectedGuideState?.sport}
          initialTab={selectedGuideState?.initialTab}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Action-First Visual Coaching Banner (Not a dry report!) */}
      <section
        aria-label="Trung tâm hướng dẫn kỹ thuật tập luyện"
        className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A23] p-5 sm:p-7 space-y-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-teal-700 dark:text-teal-400">
              <span>{allGuides.length} bài tập chuẩn kỹ thuật</span>
              <span aria-hidden="true">·</span>
              <span>Ảnh mẫu &amp; sơ đồ 2 nhịp động</span>
              <span aria-hidden="true">·</span>
              <span>Video YouTube &amp; giọng đọc Việt</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
              Hướng dẫn tập luyện trực quan
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Chạm vào bất kỳ động tác nào bên dưới để xem ảnh tư thế mẫu, sơ đồ chuyển động 2 nhịp,
              video hướng dẫn chi tiết hoặc bấm <strong className="text-slate-900 dark:text-slate-100">Tập theo HLV</strong> để
              đếm hiệp và nghe hướng dẫn trực tiếp.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {plan ? (
              <Button variant="primary" size="lg" onClick={onStartTodayWorkout}>
                <PlayCircle className="w-4 h-4" />
                <span>Vào buổi tập hôm nay</span>
              </Button>
            ) : (
              <Button variant="primary" size="lg" onClick={onGoToGoal}>
                <Sparkles className="w-4 h-4" />
                <span>Tạo lộ trình tập riêng</span>
              </Button>
            )}
          </div>
        </div>

        {/* Today's Plan Exercises Quick Visual Strip */}
        {plan && todayWorkout && !todayWorkout.isRestDay && todayWorkout.exercises.length > 0 && (
          <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Bài tập trong buổi hôm nay ({SPORT_LABELS[plan.sport].label})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {todayWorkout.title} · Chạm để xem form chuẩn trước khi vào hiệp
                </p>
              </div>
              <button
                type="button"
                onClick={onStartTodayWorkout}
                className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Mở trình dẫn tập toàn màn hình</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {todayWorkout.exercises.slice(0, 6).map((ex, idx) => {
                const resolved = resolveExerciseGuide(ex.name, plan.sport);
                const imgKey = `today-${idx}-${resolved.id}`;
                return (
                  <button
                    key={`${ex.name}-${idx}`}
                    type="button"
                    onClick={() => openGuide(ex, 'visual', plan.sport)}
                    className="group flex items-center gap-3 p-2.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-[#16202B] hover:border-teal-600/60 dark:hover:border-teal-500/60 text-left transition-colors cursor-pointer"
                  >
                    <div className="relative w-20 h-16 rounded-xl overflow-hidden bg-slate-900 shrink-0">
                      {!failedImages[imgKey] ? (
                        <img
                          src={resolved.imageUrl}
                          alt={resolved.imageAlt}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [imgKey]: true }))
                          }
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-teal-950 text-teal-300">
                          <Dumbbell className="w-5 h-5" />
                        </div>
                      )}
                      <span className="absolute bottom-1 right-1 w-6 h-6 rounded-full bg-slate-950/75 text-white flex items-center justify-center">
                        <Play className="w-3 h-3 fill-current" />
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {ex.name}
                      </p>
                      <p className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400 mt-0.5">
                        {ex.sets} · {ex.repsOrDuration} · Nghỉ {ex.restSeconds}s
                      </p>
                      <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 mt-1">
                        Xem ảnh, sơ đồ &amp; video
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="overflow-x-auto pb-1 md:pb-0">
          <SegmentedControl<CategoryFilter>
            ariaLabel="Lọc bài tập theo bộ môn"
            value={category}
            onChange={setCategory}
            options={CATEGORY_FILTER_OPTIONS}
          />
        </div>

        <label className="relative block w-full md:w-72">
          <span className="sr-only">Tìm kiếm bài tập hoặc nhóm cơ</span>
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm Squat, Plank, Mông, Chạy bộ..."
            className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#121A23] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400"
          />
        </label>
      </div>

      {/* Visual Exercise Cards Grid */}
      {filteredGuides.length === 0 ? (
        <SurfaceCard className="text-center py-10 space-y-2">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Không tìm thấy động tác phù hợp với &ldquo;{searchQuery}&rdquo;
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Thử chọn mục Tất cả hoặc tìm theo nhóm cơ như Đùi, Mông, Lưng, Cơ lõi, Tim mạch.
          </p>
          <div className="pt-2">
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                setCategory('all');
                setSearchQuery('');
              }}
            >
              Xem toàn bộ kho bài tập
            </Button>
          </div>
        </SurfaceCard>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredGuides.map((guide) => {
            const exerciseStub: WorkoutExercise = {
              name: guide.canonicalTitle,
              sets: guide.defaultSets,
              repsOrDuration: guide.defaultReps,
              restSeconds: guide.defaultRestSeconds,
              note: guide.breathingCue,
            };
            const guideSport: SportOption = guide.sports[0] ?? 'home_workout';
            const imgFailed = Boolean(failedImages[guide.id]);

            return (
              <article
                key={guide.id}
                className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#121A23] overflow-hidden flex flex-col justify-between transition-colors"
              >
                <div>
                  {/* Clickable Visual Preview */}
                  <button
                    type="button"
                    onClick={() => openGuide(exerciseStub, 'visual', guideSport)}
                    className="group relative block w-full aspect-[4/3] bg-slate-900 overflow-hidden text-left cursor-pointer"
                  >
                    {!imgFailed ? (
                      <img
                        src={guide.imageUrl}
                        alt={guide.imageAlt}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [guide.id]: true }))
                        }
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    ) : (
                      <BiomechanicsPostureDiagram type={guide.animationType} compact />
                    )}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent p-4 text-white">
                      <p className="text-[11px] font-medium text-teal-200">
                        {CATEGORY_DISPLAY_LABELS[guide.category]} · {guide.difficultyLabel}
                      </p>
                      <h3 className="text-base font-bold leading-snug mt-0.5 text-balance">
                        {guide.canonicalTitle}
                      </h3>
                      <p className="text-[11px] text-slate-200 mt-0.5 truncate">
                        {guide.targetMuscles.join(' · ')}
                      </p>
                    </div>
                  </button>

                  {/* Concise Form Cue Preview */}
                  <div className="p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono-num text-slate-600 dark:text-slate-400">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {guide.defaultSets} · {guide.defaultReps}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Nghỉ {guide.defaultRestSeconds}s</span>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                      <strong className="font-semibold text-slate-800 dark:text-slate-200">
                        Nhịp chuẩn:{' '}
                      </strong>
                      {guide.tempoCue}
                    </p>

                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                      <strong className="font-semibold text-slate-800 dark:text-slate-200">
                        Bước đầu:{' '}
                      </strong>
                      {guide.steps[0]}
                    </p>
                  </div>
                </div>

                {/* Action Row */}
                <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openGuide(exerciseStub, 'visual', guideSport)}
                    className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#16202B] hover:bg-slate-100 dark:hover:bg-[#1D2A38] text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                    <span>Kỹ thuật</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openGuide(exerciseStub, 'video', guideSport)}
                    className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#16202B] hover:bg-slate-100 dark:hover:bg-[#1D2A38] text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <Youtube className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                    <span>Video</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setQuickDrillCompleted(false);
                      setQuickDrillGuide(guide);
                    }}
                    className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-teal-700 dark:bg-teal-600 hover:bg-teal-800 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <PlayCircle className="w-3.5 h-3.5" />
                    <span>Tập thử</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ExerciseGuideSheet
        open={Boolean(selectedGuideState)}
        onClose={() => setSelectedGuideState(null)}
        exercise={selectedGuideState?.exercise ?? null}
        sport={selectedGuideState?.sport}
        initialTab={selectedGuideState?.initialTab}
      />
    </div>
  );
}
