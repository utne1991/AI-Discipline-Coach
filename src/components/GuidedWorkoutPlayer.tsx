import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Flame,
  Pause,
  Play,
  PlayCircle,
  RotateCcw,
  Share2,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { downloadTextFile } from '../lib/csvExport.ts';
import { resolveExerciseGuide } from '../lib/exerciseGuideCatalog.ts';
import {
  sendSmartwatchWristReminder,
  type WristReminderPreferences,
} from '../lib/focusWorkoutTools.ts';
import {
  buildCelebrationSpeech,
  buildExerciseIntroSpeech,
  buildRestSpeech,
  isVoiceCoachSupported,
  speakVietnameseCue,
  stopVoiceCoach,
} from '../lib/voiceCoach.ts';
import {
  SPORT_LABELS,
  type SportOption,
  type WorkoutDay,
  type WorkoutExercise,
} from '../shared/types.ts';
import { BiomechanicsPostureDiagram } from './ExerciseGuideSheet.tsx';
import { Button, SurfaceCard } from './ui/DesignSystem.tsx';

type PlayerStage = 'warmup' | 'exercise' | 'rest' | 'cooldown' | 'celebration';

interface GuidedWorkoutPlayerProps {
  day: WorkoutDay;
  sport: SportOption;
  streakDays: number;
  isTodayCheckedIn: boolean;
  isCheckingIn: boolean;
  wristReminderPrefs: WristReminderPreferences;
  onCheckInToday: () => Promise<void>;
  onOpenExerciseGuide: (exercise: WorkoutExercise) => void;
  onExitFocusMode?: () => void;
}

function parseTargetSets(setsLabel: string): number {
  const match = setsLabel.match(/\d+/);
  if (!match) return 3;
  const parsed = Number(match[0]);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(8, parsed);
}

function formatSec(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function buildAchievementSvg(params: {
  workoutTitle: string;
  sportLabel: string;
  minutes: number;
  streakDays: number;
  dateLabel: string;
}): string {
  const esc = (v: string) =>
    v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="900" height="520" viewBox="0 0 900 520">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="55%" stop-color="#134e4a"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
  </defs>
  <rect width="900" height="520" rx="32" fill="url(#bg)"/>
  <text x="56" y="78" fill="#5eead4" font-family="system-ui, sans-serif" font-size="22" font-weight="700">AI DISCIPLINE COACH · THÀNH TÍCH KỶ LUẬT</text>
  <text x="56" y="138" fill="#ffffff" font-family="system-ui, sans-serif" font-size="40" font-weight="800">${esc(params.workoutTitle.slice(0, 42))}</text>
  <text x="56" y="182" fill="#cbd5e1" font-family="system-ui, sans-serif" font-size="22">${esc(params.sportLabel)} · ${esc(params.dateLabel)}</text>
  <rect x="56" y="230" width="245" height="150" rx="20" fill="rgba(255,255,255,0.08)" stroke="rgba(94,234,212,0.35)"/>
  <text x="82" y="274" fill="#99f6e4" font-family="system-ui, sans-serif" font-size="18" font-weight="600">CHUỖI KỶ LUẬT</text>
  <text x="82" y="340" fill="#ffffff" font-family="monospace" font-size="52" font-weight="800">${params.streakDays} ngày</text>
  <rect x="328" y="230" width="245" height="150" rx="20" fill="rgba(255,255,255,0.08)" stroke="rgba(94,234,212,0.35)"/>
  <text x="354" y="274" fill="#99f6e4" font-family="system-ui, sans-serif" font-size="18" font-weight="600">THỜI LƯỢNG BUỔI TẬP</text>
  <text x="354" y="340" fill="#2dd4bf" font-family="monospace" font-size="52" font-weight="800">${params.minutes}p</text>
  <rect x="600" y="230" width="245" height="150" rx="20" fill="rgba(255,255,255,0.08)" stroke="rgba(94,234,212,0.35)"/>
  <text x="626" y="274" fill="#99f6e4" font-family="system-ui, sans-serif" font-size="18" font-weight="600">TRẠNG THÁI</text>
  <text x="626" y="336" fill="#ffffff" font-family="system-ui, sans-serif" font-size="34" font-weight="800">HOÀN THÀNH</text>
  <text x="56" y="458" fill="#94a3b8" font-family="system-ui, sans-serif" font-size="20">Kỷ luật tạo nên kết quả · Không bỏ cuộc hôm nay!</text>
</svg>`;
}

export function GuidedWorkoutPlayer({
  day,
  sport,
  streakDays,
  isTodayCheckedIn,
  isCheckingIn,
  wristReminderPrefs,
  onCheckInToday,
  onOpenExerciseGuide,
  onExitFocusMode,
}: GuidedWorkoutPlayerProps) {
  const exercises = day.exercises ?? [];
  const hasExercises = !day.isRestDay && exercises.length > 0;

  const [stage, setStage] = useState<PlayerStage>(hasExercises ? 'warmup' : 'cooldown');
  const [exerciseIdx, setExerciseIdx] = useState(0);
  const [currentSet, setCurrentSet] = useState(1);
  const [restSecondsLeft, setRestSecondsLeft] = useState(45);
  const [restTotalSeconds, setRestTotalSeconds] = useState(45);
  const [restRunning, setRestRunning] = useState(false);
  const [visualMode, setVisualMode] = useState<'photo' | 'diagram'>('photo');
  const [imgFailed, setImgFailed] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(() => isVoiceCoachSupported());
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const currentExercise: WorkoutExercise | null = exercises[exerciseIdx] ?? null;
  const targetSets = currentExercise ? parseTargetSets(currentExercise.sets) : 1;
  const currentGuide = useMemo(
    () => (currentExercise ? resolveExerciseGuide(currentExercise.name, sport) : null),
    [currentExercise, sport]
  );

  // Elapsed session stopwatch
  useEffect(() => {
    if (stage === 'celebration') return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [stage]);

  // Reset image error when exercise changes
  useEffect(() => {
    setImgFailed(false);
  }, [exerciseIdx]);

  // Cleanup voice coach on unmount
  useEffect(() => {
    return () => {
      stopVoiceCoach();
    };
  }, []);

  // Announce stage transitions via Vietnamese Voice Coach when enabled
  useEffect(() => {
    if (!voiceEnabled) return;

    if (stage === 'warmup') {
      speakVietnameseCue(
        `Chào mừng bạn vào buổi tập ${day.title}. Bắt đầu khởi động nhẹ nhàng: ${day.warmup}`
      );
    } else if (stage === 'exercise' && currentExercise) {
      speakVietnameseCue(
        buildExerciseIntroSpeech({
          exerciseIndex: exerciseIdx,
          totalExercises: exercises.length,
          name: currentExercise.name,
          sets: `Hiệp ${currentSet} trên ${targetSets}`,
          repsOrDuration: currentExercise.repsOrDuration,
          breathingCue: currentSet === 1 ? currentGuide?.breathingCue : undefined,
        })
      );
    } else if (stage === 'cooldown') {
      speakVietnameseCue(
        `Rất tốt! Chuyển sang thả lỏng và giãn cơ cuối buổi: ${day.cooldown}`
      );
    } else if (stage === 'celebration') {
      speakVietnameseCue(buildCelebrationSpeech(day.title, Math.max(1, streakDays)));
    }
  }, [
    stage,
    exerciseIdx,
    currentSet,
    voiceEnabled,
    day.title,
    day.warmup,
    day.cooldown,
    currentExercise,
    exercises.length,
    targetSets,
    currentGuide?.breathingCue,
    streakDays,
  ]);

  // Rest countdown ticker + 3-2-1 voice countdown + wrist notification
  useEffect(() => {
    if (stage !== 'rest' || !restRunning) return;
    if (restSecondsLeft <= 0) {
      setRestRunning(false);
      return;
    }

    const id = window.setInterval(() => {
      setRestSecondsLeft((prev) => {
        const next = prev - 1;
        if (voiceEnabled && (next === 3 || next === 2 || next === 1)) {
          speakVietnameseCue(`${next}`);
        }
        if (next <= 0) {
          if (wristReminderPrefs.enabled && wristReminderPrefs.notifyOnRestComplete) {
            sendSmartwatchWristReminder({
              title: 'Hết giờ nghỉ · Vào hiệp tiếp theo!',
              body: currentExercise
                ? `Sẵn sàng tiếp tục: ${currentExercise.name}`
                : 'Sẵn sàng vào hiệp tiếp theo!',
              tag: `adc-guided-rest-${Date.now()}`,
              vibrate: wristReminderPrefs.vibrateDevice,
            });
          }
          if (voiceEnabled) {
            speakVietnameseCue('Hết giờ nghỉ! Bắt đầu hiệp tiếp theo.');
          }
          setRestRunning(false);
          setStage('exercise');
          return 0;
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(id);
  }, [
    stage,
    restRunning,
    restSecondsLeft,
    voiceEnabled,
    wristReminderPrefs.enabled,
    wristReminderPrefs.notifyOnRestComplete,
    wristReminderPrefs.vibrateDevice,
    currentExercise,
  ]);

  const totalSteps = exercises.length + 2; // warmup + exercises + cooldown
  const completedSteps =
    stage === 'warmup'
      ? 0
      : stage === 'exercise' || stage === 'rest'
        ? 1 + exerciseIdx
        : stage === 'cooldown'
          ? 1 + exercises.length
          : totalSteps;
  const progressPercent = Math.min(100, Math.round((completedSteps / Math.max(1, totalSteps)) * 100));

  const advanceAfterSet = () => {
    if (!currentExercise) {
      setStage('cooldown');
      return;
    }

    const isLastSetOfExercise = currentSet >= targetSets;
    const isLastExercise = exerciseIdx >= exercises.length - 1;

    if (isLastSetOfExercise && isLastExercise) {
      setStage('cooldown');
      return;
    }

    const nextRestSec = Math.max(15, Math.min(180, currentExercise.restSeconds || 45));
    let nextLabel = currentExercise.name;

    if (isLastSetOfExercise) {
      const nextEx = exercises[exerciseIdx + 1];
      setExerciseIdx((prev) => prev + 1);
      setCurrentSet(1);
      nextLabel = nextEx?.name ?? currentExercise.name;
    } else {
      setCurrentSet((prev) => prev + 1);
      nextLabel = `${currentExercise.name} · Hiệp ${currentSet + 1}/${targetSets}`;
    }

    setRestTotalSeconds(nextRestSec);
    setRestSecondsLeft(nextRestSec);
    setRestRunning(true);
    setStage('rest');

    if (voiceEnabled) {
      speakVietnameseCue(buildRestSpeech(nextRestSec, nextLabel));
    }
  };

  const handleJumpExercise = (delta: -1 | 1) => {
    const nextIdx = exerciseIdx + delta;
    if (nextIdx < 0) {
      setStage('warmup');
      return;
    }
    if (nextIdx >= exercises.length) {
      setStage('cooldown');
      return;
    }
    setExerciseIdx(nextIdx);
    setCurrentSet(1);
    setRestRunning(false);
    setStage('exercise');
  };

  const sportLabel = SPORT_LABELS[sport]?.label ?? sport;
  const displayedMinutes = Math.max(
    1,
    Math.round(elapsedSeconds / 60) || day.estimatedMinutes || 20
  );
  const effectiveStreak = isTodayCheckedIn ? Math.max(1, streakDays) : streakDays + 1;

  const shareText = `🔥 Tôi vừa hoàn thành buổi tập "${day.title}" (${displayedMinutes} phút · ${sportLabel}) trên AI Discipline Coach! Chuỗi kỷ luật: ${effectiveStreak} ngày. Cùng tập luyện giữ nhịp nhé!`;

  const handleShareAchievement = async () => {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: 'Thành tích kỷ luật · AI Discipline Coach',
          text: shareText,
        });
        setShareFeedback('Đã mở bảng chia sẻ thành tích!');
        return;
      }
      await navigator.clipboard.writeText(shareText);
      setShareFeedback('Đã sao chép lời chia sẻ thành tích — bạn có thể dán ngay vào Zalo / Facebook!');
    } catch {
      try {
        await navigator.clipboard.writeText(shareText);
        setShareFeedback('Đã sao chép lời chia sẻ thành tích vào bộ nhớ tạm!');
      } catch {
        setShareFeedback('Hãy chụp màn hình thẻ thành tích này để chia sẻ với bạn bè nhé!');
      }
    }
  };

  const handleDownloadCard = () => {
    const todayStr = new Date().toLocaleDateString('vi-VN');
    const svg = buildAchievementSvg({
      workoutTitle: day.title,
      sportLabel,
      minutes: displayedMinutes,
      streakDays: effectiveStreak,
      dateLabel: todayStr,
    });
    downloadTextFile(
      svg,
      `thanh-tich-ky-luat-${new Date().toISOString().slice(0, 10)}.svg`,
      'image/svg+xml;charset=utf-8'
    );
    setShareFeedback('Đã tải thẻ thành tích (.svg) về máy của bạn.');
  };

  return (
    <div className="space-y-4">
      {/* Compact Session Progress & Voice Toggle Bar */}
      <SurfaceCard ariaLabel="Tiến độ phiên dẫn tập" className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-teal-700 dark:text-teal-400">
                Dẫn tập trực quan
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{formatSec(elapsedSeconds)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{progressPercent}%</span>
            </div>
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate mt-0.5">
              {day.title}
            </p>
          </div>

          {isVoiceCoachSupported() && (
            <button
              type="button"
              onClick={() => {
                setVoiceEnabled((prev) => {
                  const next = !prev;
                  if (!next) stopVoiceCoach();
                  return next;
                });
              }}
              aria-pressed={voiceEnabled}
              className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                voiceEnabled
                  ? 'border-teal-600/50 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-200'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#16202B] text-slate-600 dark:text-slate-400'
              }`}
            >
              {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <span>{voiceEnabled ? 'Giọng Việt: Bật' : 'Giọng Việt: Tắt'}</span>
            </button>
          )}
        </div>

        <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-teal-600 dark:bg-teal-500 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </SurfaceCard>

      {/* STAGE 1: WARMUP */}
      {stage === 'warmup' && (
        <SurfaceCard ariaLabel="Bước khởi động" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
              Bước 1 · Khởi động làm nóng khớp
            </span>
            <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
              ~5 phút
            </span>
          </div>

          <BiomechanicsPostureDiagram type="mobility" compact />

          <div className="space-y-1.5">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
              Làm nóng toàn thân trước khi vào bài chính
            </h2>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {day.warmup}
            </p>
          </div>

          <div className="pt-2 flex items-center justify-between gap-3">
            <Button
              variant="primary"
              size="lg"
              fullWidth
              onClick={() => {
                setExerciseIdx(0);
                setCurrentSet(1);
                setStage(hasExercises ? 'exercise' : 'cooldown');
              }}
            >
              <span>Đã khởi động xong · Vào bài đầu tiên</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </SurfaceCard>
      )}

      {/* STAGE 2: ACTIVE EXERCISE (1 EXERCISE PER SCREEN) */}
      {stage === 'exercise' && currentExercise && currentGuide && (
        <SurfaceCard ariaLabel="Bài tập đang thực hiện" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-teal-700 dark:text-teal-400">
              <span className="font-mono-num">
                Bài {exerciseIdx + 1}/{exercises.length}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                Hiệp {currentSet}/{targetSets}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleJumpExercise(-1)}
                aria-label="Quay lại bài trước"
                className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleJumpExercise(1)}
                aria-label="Chuyển sang bài tiếp theo"
                className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Visual Guide Preview: Photo or 2-Phase Animated SVG */}
          <div className="space-y-2">
            {visualMode === 'photo' && !imgFailed ? (
              <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 dark:border-slate-800">
                <img
                  src={currentGuide.imageUrl}
                  alt={currentGuide.imageAlt}
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent p-3.5 flex items-end justify-between gap-2 text-white">
                  <div className="min-w-0">
                    <p className="text-[11px] text-teal-200 font-medium">
                      {currentGuide.targetMuscles.join(' · ')}
                    </p>
                    <p className="text-xs font-semibold truncate">{currentGuide.tempoCue}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenExerciseGuide(currentExercise)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-xs border border-white/25 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <PlayCircle className="w-3.5 h-3.5 text-teal-300" />
                    <span>Video & Chi tiết</span>
                  </button>
                </div>
              </div>
            ) : (
              <BiomechanicsPostureDiagram type={currentGuide.animationType} compact />
            )}

            <div className="flex items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() =>
                  setVisualMode((prev) => (prev === 'photo' ? 'diagram' : 'photo'))
                }
                className="font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
              >
                {visualMode === 'photo' && !imgFailed
                  ? 'Chuyển sang sơ đồ chuyển động 2 nhịp'
                  : 'Chuyển sang ảnh tư thế mẫu'}
              </button>
              <button
                type="button"
                onClick={() => onOpenExerciseGuide(currentExercise)}
                className="font-semibold text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer"
              >
                Xem lỗi sai & Video →
              </button>
            </div>
          </div>

          {/* Exercise Headline + Set/Rep Big Metric */}
          <div className="space-y-2 pt-1">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              {currentExercise.name}
            </h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-mono-num font-bold text-teal-700 dark:text-teal-400">
              <span>{currentExercise.repsOrDuration}</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <span>Hiệp {currentSet}/{targetSets}</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <span className="text-slate-600 dark:text-slate-300 font-medium">
                Nghỉ {currentExercise.restSeconds}s
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {currentExercise.note || currentGuide.steps[0]}
            </p>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
            <Button variant="primary" size="lg" fullWidth onClick={advanceAfterSet}>
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {currentSet >= targetSets && exerciseIdx >= exercises.length - 1
                  ? 'Hoàn thành bài cuối · Sang giãn cơ'
                  : currentSet >= targetSets
                    ? `Xong bài này · Nghỉ ${currentExercise.restSeconds}s`
                    : `Xong hiệp ${currentSet}/${targetSets} · Nghỉ ${currentExercise.restSeconds}s`}
              </span>
            </Button>
          </div>
        </SurfaceCard>
      )}

      {/* STAGE 3: REST COUNTDOWN BETWEEN SETS */}
      {stage === 'rest' && (
        <SurfaceCard ariaLabel="Nghỉ giữa hiệp" className="space-y-5 text-center py-6">
          <p className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
            Nghỉ phục hồi nhịp thở
          </p>

          <div className="relative w-44 h-44 mx-auto flex items-center justify-center">
            <svg className="w-44 h-44 -rotate-90" viewBox="0 0 160 160" aria-hidden="true">
              <circle
                cx="80"
                cy="80"
                r="68"
                fill="none"
                stroke="currentColor"
                className="text-slate-200 dark:text-slate-800"
                strokeWidth="10"
              />
              <circle
                cx="80"
                cy="80"
                r="68"
                fill="none"
                stroke="#0d9488"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 68}
                strokeDashoffset={
                  2 * Math.PI * 68 * (1 - restSecondsLeft / Math.max(1, restTotalSeconds))
                }
                className="transition-all duration-500"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-4xl font-mono-num font-bold text-slate-900 dark:text-slate-100">
                {formatSec(restSecondsLeft)}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Hít mũi · Thở miệng chậm
              </span>
            </div>
          </div>

          {currentExercise && (
            <div className="rounded-xl bg-slate-50 dark:bg-[#16202B] border border-slate-200/80 dark:border-slate-800 px-4 py-3 text-left">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Tiếp theo ngay sau giờ nghỉ
              </p>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                {currentExercise.name} · Hiệp {currentSet}/{targetSets}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <Button
              variant="secondary"
              size="md"
              onClick={() => setRestRunning((r) => !r)}
            >
              {restRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{restRunning ? 'Tạm dừng' : 'Tiếp tục'}</span>
            </Button>

            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                setRestSecondsLeft((s) => s + 15);
                setRestTotalSeconds((t) => t + 15);
              }}
            >
              <RotateCcw className="w-4 h-4" />
              <span>+15 giây</span>
            </Button>

            <Button
              variant="primary"
              size="md"
              onClick={() => {
                setRestRunning(false);
                setStage('exercise');
              }}
            >
              <SkipForward className="w-4 h-4" />
              <span>Bỏ qua nghỉ · Tập tiếp</span>
            </Button>
          </div>
        </SurfaceCard>
      )}

      {/* STAGE 4: COOLDOWN */}
      {stage === 'cooldown' && (
        <SurfaceCard ariaLabel="Giãn cơ cuối buổi" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
              Bước cuối · Thả lỏng & Hạ nhịp tim
            </span>
            <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
              ~4 phút
            </span>
          </div>

          <BiomechanicsPostureDiagram type="mobility" compact />

          <div className="space-y-1.5">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
              Giãn cơ tĩnh & hít thở sâu
            </h2>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {day.cooldown}
            </p>
          </div>

          <Button
            variant="primary"
            size="lg"
            fullWidth
            onClick={() => setStage('celebration')}
          >
            <Award className="w-4 h-4" />
            <span>Hoàn tất buổi tập · Xem thành tích</span>
          </Button>
        </SurfaceCard>
      )}

      {/* STAGE 5: CELEBRATION & SHAREABLE DISCIPLINE CARD */}
      {stage === 'celebration' && (
        <div className="space-y-4">
          <section
            aria-label="Chúc mừng hoàn thành buổi tập"
            className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 text-white p-6 sm:p-8 border border-teal-800/60 space-y-5"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-teal-300 uppercase tracking-wider">
              <Sparkles className="w-4 h-4" />
              <span>Hoàn thành buổi tập kỷ luật!</span>
            </div>

            <div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                Xuất sắc! Bạn đã giữ đúng lời hứa hôm nay
              </h2>
              <p className="text-sm text-slate-200 mt-1.5">
                {day.title} · {sportLabel}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2">
              <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5">
                <p className="text-[11px] text-teal-200 flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5" />
                  <span>Chuỗi ngày</span>
                </p>
                <p className="text-xl sm:text-2xl font-mono-num font-bold mt-1">
                  {effectiveStreak} ngày
                </p>
              </div>
              <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5">
                <p className="text-[11px] text-teal-200">Thời lượng</p>
                <p className="text-xl sm:text-2xl font-mono-num font-bold text-teal-300 mt-1">
                  {displayedMinutes}p
                </p>
              </div>
              <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5">
                <p className="text-[11px] text-teal-200">Số bài</p>
                <p className="text-xl sm:text-2xl font-mono-num font-bold mt-1">
                  {exercises.length} bài
                </p>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <Button
                variant="primary"
                size="lg"
                fullWidth
                disabled={isCheckingIn}
                onClick={async () => {
                  if (!isTodayCheckedIn) {
                    await onCheckInToday();
                  }
                }}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {isTodayCheckedIn
                    ? 'Đã lưu Check-in hôm nay & Đồng bộ Nhóm bạn'
                    : isCheckingIn
                      ? 'Đang lưu Check-in...'
                      : 'Lưu Check-in hôm nay & Báo tin Nhóm bạn'}
                </span>
              </Button>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleShareAchievement}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  {typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? (
                    <Share2 className="w-4 h-4 text-teal-300" />
                  ) : (
                    <Copy className="w-4 h-4 text-teal-300" />
                  )}
                  <span>Chia sẻ Zalo / Facebook</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadCard}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Download className="w-4 h-4 text-teal-300" />
                  <span>Tải thẻ thành tích (.svg)</span>
                </button>
              </div>

              {shareFeedback && (
                <p className="text-xs text-teal-200 text-center pt-1">{shareFeedback}</p>
              )}
            </div>
          </section>

          {onExitFocusMode && (
            <div className="flex justify-center">
              <Button variant="secondary" size="md" onClick={onExitFocusMode}>
                <span>Quay về màn hình Hôm nay</span>
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
