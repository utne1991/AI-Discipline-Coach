import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Link2,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  buildYouTubeNoCookieEmbedUrl,
  buildYouTubeSearchUrl,
  parseYouTubeVideoId,
  resolveEffectiveVideoId,
  resolveExerciseGuide,
  saveCustomExerciseVideoId,
  type ExerciseAnimationType,
} from '../lib/exerciseGuideCatalog.ts';
import {
  isVoiceCoachSupported,
  speakVietnameseCue,
  stopVoiceCoach,
} from '../lib/voiceCoach.ts';
import type { SportOption, WorkoutExercise } from '../shared/types.ts';
import { BottomSheet, Button, SegmentedControl } from './ui/DesignSystem.tsx';

interface ExerciseGuideSheetProps {
  open: boolean;
  onClose: () => void;
  exercise: WorkoutExercise | null;
  sport?: SportOption;
  initialTab?: GuideTab;
}

type GuideTab = 'visual' | 'video';
type VisualMode = 'photo' | 'diagram';

/**
 * Interactive 2-phase biomechanical SVG posture diagram (0 KB video cost, instant offline).
 * Toggles smoothly between Phase A (Chuẩn bị) and Phase B (Thực hiện) every 1.6s.
 */
export function BiomechanicsPostureDiagram({
  type,
  compact = false,
}: {
  type: ExerciseAnimationType;
  compact?: boolean;
}) {
  const [phaseB, setPhaseB] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      setPhaseB((prev) => !prev);
    }, 1600);
    return () => window.clearInterval(id);
  }, [type]);

  const phaseLabel = phaseB ? 'Nhịp 2 · Thực hiện' : 'Nhịp 1 · Chuẩn bị';

  return (
    <div
      className={`relative w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-slate-50 to-teal-50/40 dark:from-[#121A23] dark:to-teal-950/30 overflow-hidden flex flex-col items-center justify-center ${
        compact ? 'aspect-[4/3] p-3' : 'aspect-[4/3] p-4'
      }`}
    >
      <div className="absolute top-3 left-3 flex items-center gap-2 text-[11px] font-semibold text-teal-800 dark:text-teal-300">
        <span>Sơ đồ tư thế 2 nhịp</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono-num">{phaseLabel}</span>
      </div>

      <svg
        viewBox="0 0 320 200"
        className="w-full h-full max-h-[190px]"
        role="img"
        aria-label={`Minh họa chuyển động hai nhịp cho nhóm động tác ${type}`}
      >
        {/* Floor guide line */}
        <line
          x1="28"
          y1="172"
          x2="292"
          y2="172"
          stroke="currentColor"
          className="text-slate-300 dark:text-slate-700"
          strokeWidth="2"
          strokeDasharray="4 4"
        />

        {type === 'squat' && (
          <g className="transition-all duration-700 ease-in-out">
            {/* Spine alignment dotted vertical */}
            <line
              x1="158"
              y1="38"
              x2="158"
              y2="170"
              stroke="#0f766e"
              strokeOpacity="0.25"
              strokeWidth="1.5"
              strokeDasharray="3 3"
            />
            {/* Head */}
            <circle
              cx={phaseB ? 152 : 160}
              cy={phaseB ? 66 : 44}
              r="12"
              fill="#0d9488"
            />
            {/* Torso */}
            <line
              x1={phaseB ? 150 : 160}
              y1={phaseB ? 78 : 56}
              x2={phaseB ? 128 : 158}
              y2={phaseB ? 120 : 108}
              stroke="#0f766e"
              strokeWidth="7"
              strokeLinecap="round"
            />
            {/* Arms forward for balance */}
            <line
              x1={phaseB ? 146 : 160}
              y1={phaseB ? 86 : 68}
              x2={phaseB ? 196 : 182}
              y2={phaseB ? 88 : 98}
              stroke="#14b8a6"
              strokeWidth="5"
              strokeLinecap="round"
            />
            {/* Upper leg (hip -> knee) */}
            <line
              x1={phaseB ? 128 : 158}
              y1={phaseB ? 120 : 108}
              x2={phaseB ? 174 : 166}
              y2={phaseB ? 126 : 140}
              stroke="#0f766e"
              strokeWidth="7"
              strokeLinecap="round"
            />
            {/* Lower leg (knee -> ankle) */}
            <line
              x1={phaseB ? 174 : 166}
              y1={phaseB ? 126 : 140}
              x2="160"
              y2="170"
              stroke="#0f766e"
              strokeWidth="7"
              strokeLinecap="round"
            />
            {/* Joint highlight dots */}
            <circle cx={phaseB ? 128 : 158} cy={phaseB ? 120 : 108} r="4.5" fill="#f59e0b" />
            <circle cx={phaseB ? 174 : 166} cy={phaseB ? 126 : 140} r="4.5" fill="#2dd4bf" />
          </g>
        )}

        {type === 'pushup' && (
          <g className="transition-all duration-700 ease-in-out">
            {/* Straight alignment guide */}
            <line
              x1="78"
              y1="168"
              x2="236"
              y2={phaseB ? 132 : 96}
              stroke="#0f766e"
              strokeWidth="7"
              strokeLinecap="round"
            />
            {/* Head */}
            <circle cx="246" cy={phaseB ? 126 : 88} r="11" fill="#0d9488" />
            {/* Supporting arm */}
            <line
              x1="226"
              y1={phaseB ? 134 : 100}
              x2={phaseB ? 210 : 226}
              y2={phaseB ? 152 : 136}
              stroke="#14b8a6"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <line
              x1={phaseB ? 210 : 226}
              y1={phaseB ? 152 : 136}
              x2="226"
              y2="170"
              stroke="#14b8a6"
              strokeWidth="6"
              strokeLinecap="round"
            />
            {/* Core joint check */}
            <circle cx="156" cy={phaseB ? 150 : 132} r="4.5" fill="#f59e0b" />
          </g>
        )}

        {type === 'plank' && (
          <g className="transition-all duration-700 ease-in-out">
            {/* Straight body line */}
            <line
              x1="72"
              y1="168"
              x2="232"
              y2="122"
              stroke="#0f766e"
              strokeWidth="7"
              strokeLinecap="round"
            />
            {/* Head */}
            <circle cx="246" cy="118" r="11" fill="#0d9488" />
            {/* Forearm on floor */}
            <line x1="224" y1="126" x2="224" y2="168" stroke="#14b8a6" strokeWidth="6" strokeLinecap="round" />
            <line x1="224" y1="168" x2="252" y2="168" stroke="#14b8a6" strokeWidth="6" strokeLinecap="round" />
            {/* Core breathing pulse indicator */}
            <circle
              cx="154"
              cy="144"
              r={phaseB ? 11 : 7}
              fill="#2dd4bf"
              fillOpacity="0.28"
              stroke="#0d9488"
              strokeWidth="2"
            />
          </g>
        )}

        {type === 'row' && (
          <g className="transition-all duration-700 ease-in-out">
            {/* Torso slight hinge */}
            <line x1="128" y1="122" x2="152" y2="70" stroke="#0f766e" strokeWidth="7" strokeLinecap="round" />
            <circle cx="160" cy="54" r="11" fill="#0d9488" />
            {/* Legs */}
            <line x1="128" y1="122" x2="172" y2="126" stroke="#0f766e" strokeWidth="7" strokeLinecap="round" />
            <line x1="172" y1="126" x2="172" y2="170" stroke="#0f766e" strokeWidth="7" strokeLinecap="round" />
            {/* Pulling arm */}
            <line
              x1="150"
              y1="78"
              x2={phaseB ? 124 : 186}
              y2={phaseB ? 104 : 96}
              stroke="#14b8a6"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <line
              x1={phaseB ? 124 : 186}
              y1={phaseB ? 104 : 96}
              x2={phaseB ? 156 : 228}
              y2="98"
              stroke="#14b8a6"
              strokeWidth="6"
              strokeLinecap="round"
            />
            {/* Resistance line */}
            <line
              x1={phaseB ? 156 : 228}
              y1="98"
              x2="282"
              y2="98"
              stroke="#f59e0b"
              strokeWidth="3"
              strokeDasharray="5 3"
            />
            <circle cx={phaseB ? 124 : 186} cy={phaseB ? 104 : 96} r="4.5" fill="#f59e0b" />
          </g>
        )}

        {type === 'running' && (
          <g className="transition-all duration-700 ease-in-out">
            {/* Head */}
            <circle cx="166" cy="48" r="11" fill="#0d9488" />
            {/* Slight forward lean torso */}
            <line x1="162" y1="60" x2="152" y2="110" stroke="#0f766e" strokeWidth="7" strokeLinecap="round" />
            {/* Arms */}
            <line
              x1="159"
              y1="72"
              x2={phaseB ? 136 : 182}
              y2={phaseB ? 92 : 90}
              stroke="#14b8a6"
              strokeWidth="5.5"
              strokeLinecap="round"
            />
            <line
              x1={phaseB ? 136 : 182}
              y1={phaseB ? 92 : 90}
              x2={phaseB ? 154 : 196}
              y2={phaseB ? 100 : 76}
              stroke="#14b8a6"
              strokeWidth="5.5"
              strokeLinecap="round"
            />
            {/* Front leg */}
            <line
              x1="152"
              y1="110"
              x2={phaseB ? 186 : 168}
              y2={phaseB ? 130 : 140}
              stroke="#0f766e"
              strokeWidth="7"
              strokeLinecap="round"
            />
            <line
              x1={phaseB ? 186 : 168}
              y1={phaseB ? 130 : 140}
              x2={phaseB ? 176 : 160}
              y2={phaseB ? 168 : 170}
              stroke="#0f766e"
              strokeWidth="7"
              strokeLinecap="round"
            />
            {/* Back leg */}
            <line
              x1="152"
              y1="110"
              x2={phaseB ? 124 : 138}
              y2={phaseB ? 138 : 144}
              stroke="#64748b"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <line
              x1={phaseB ? 124 : 138}
              y1={phaseB ? 138 : 144}
              x2={phaseB ? 102 : 124}
              y2={phaseB ? 154 : 166}
              stroke="#64748b"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <circle cx={phaseB ? 176 : 160} cy="168" r="4.5" fill="#f59e0b" />
          </g>
        )}

        {type === 'mobility' && (
          <g className="transition-all duration-700 ease-in-out">
            {/* Seated / reaching gentle stretch */}
            <circle cx={phaseB ? 178 : 156} cy={phaseB ? 74 : 58} r="11" fill="#0d9488" />
            <line
              x1="142"
              y1="140"
              x2={phaseB ? 172 : 156}
              y2={phaseB ? 86 : 70}
              stroke="#0f766e"
              strokeWidth="7"
              strokeLinecap="round"
            />
            {/* Legs extended */}
            <line x1="142" y1="140" x2="232" y2="168" stroke="#0f766e" strokeWidth="7" strokeLinecap="round" />
            {/* Reaching arm */}
            <line
              x1={phaseB ? 168 : 156}
              y1={phaseB ? 92 : 80}
              x2={phaseB ? 220 : 190}
              y2={phaseB ? 136 : 112}
              stroke="#14b8a6"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <circle cx={phaseB ? 220 : 190} cy={phaseB ? 136 : 112} r="4.5" fill="#f59e0b" />
          </g>
        )}
      </svg>

      <div className="absolute bottom-2.5 right-3 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
        <span className={`w-2 h-2 rounded-full ${!phaseB ? 'bg-teal-600' : 'bg-slate-300 dark:bg-slate-700'}`} />
        <span className={`w-2 h-2 rounded-full ${phaseB ? 'bg-teal-600' : 'bg-slate-300 dark:bg-slate-700'}`} />
      </div>
    </div>
  );
}

export function ExerciseGuideSheet({
  open,
  onClose,
  exercise,
  sport,
  initialTab = 'visual',
}: ExerciseGuideSheetProps) {
  const [activeTab, setActiveTab] = useState<GuideTab>(initialTab);
  const [visualMode, setVisualMode] = useState<VisualMode>('photo');
  const [imgFailed, setImgFailed] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [customUrlInput, setCustomUrlInput] = useState('');
  const [customUrlError, setCustomUrlError] = useState<string | null>(null);
  const [customVideoVersion, setCustomVideoVersion] = useState(0);

  const guide = useMemo(
    () => (exercise ? resolveExerciseGuide(exercise.name, sport) : null),
    [exercise, sport]
  );

  const videoInfo = useMemo(() => {
    if (!exercise || !guide) return null;
    void customVideoVersion;
    return resolveEffectiveVideoId(exercise.name, guide);
  }, [exercise, guide, customVideoVersion]);

  useEffect(() => {
    if (!open) {
      stopVoiceCoach();
      setIsSpeaking(false);
      return;
    }
    setActiveTab(initialTab);
    setVisualMode('photo');
    setImgFailed(false);
    setCustomUrlError(null);
    setCustomUrlInput('');
  }, [open, exercise?.name, initialTab]);

  useEffect(() => {
    return () => {
      stopVoiceCoach();
    };
  }, []);

  if (!exercise || !guide || !videoInfo) {
    return null;
  }

  const handleToggleSpeech = () => {
    if (isSpeaking) {
      stopVoiceCoach();
      setIsSpeaking(false);
      return;
    }
    const speechText = `${exercise.name}. ${guide.breathingCue}. Bước 1: ${guide.steps[0]} Bước 2: ${guide.steps[1]} Bước 3: ${guide.steps[2]}`;
    const started = speakVietnameseCue(speechText, {
      onEnd: () => setIsSpeaking(false),
    });
    setIsSpeaking(started);
  };

  const handleSaveCustomVideo = () => {
    const parsedId = parseYouTubeVideoId(customUrlInput);
    if (!parsedId) {
      setCustomUrlError('Link YouTube chưa đúng định dạng (ví dụ: https://youtu.be/... hoặc youtube.com/watch?v=...).');
      return;
    }
    saveCustomExerciseVideoId(exercise.name, parsedId);
    setCustomVideoVersion((v) => v + 1);
    setCustomUrlInput('');
    setCustomUrlError(null);
  };

  const handleResetCustomVideo = () => {
    saveCustomExerciseVideoId(exercise.name, null);
    setCustomVideoVersion((v) => v + 1);
    setCustomUrlError(null);
  };

  const embedUrl = buildYouTubeNoCookieEmbedUrl(videoInfo.videoId);
  const searchUrl = buildYouTubeSearchUrl(`${exercise.name} kỹ thuật tập đúng`);

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        stopVoiceCoach();
        setIsSpeaking(false);
        onClose();
      }}
      title={exercise.name}
      subtitle={`${exercise.sets} · ${exercise.repsOrDuration} · Nghỉ ${exercise.restSeconds}s`}
      footer={
        <div className="flex items-center gap-2.5">
          {isVoiceCoachSupported() && (
            <Button
              variant="secondary"
              size="md"
              onClick={handleToggleSpeech}
              className="flex-1"
            >
              {isSpeaking ? (
                <>
                  <VolumeX className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  <span>Dừng giọng đọc</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <span>Nghe hướng dẫn Việt</span>
                </>
              )}
            </Button>
          )}
          <Button variant="primary" size="md" onClick={onClose} className="flex-1">
            <span>Đã hiểu kỹ thuật</span>
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <SegmentedControl<GuideTab>
          ariaLabel="Chọn chế độ xem hướng dẫn bài tập"
          value={activeTab}
          onChange={setActiveTab}
          fullWidth
          options={[
            { value: 'visual', label: 'Minh họa & Kỹ thuật' },
            { value: 'video', label: 'Video hướng dẫn', icon: <PlayCircle className="w-3.5 h-3.5" /> },
          ]}
        />

        {activeTab === 'visual' ? (
          <div className="space-y-4">
            {/* Layer 1: Studio Photo + Toggleable Animated 2-Phase SVG Diagram */}
            <div className="space-y-2">
              {visualMode === 'photo' && !imgFailed ? (
                <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <img
                    src={guide.imageUrl}
                    alt={guide.imageAlt}
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent p-3.5 text-white">
                    <p className="text-xs font-semibold">{guide.canonicalTitle}</p>
                    <p className="text-[11px] text-teal-200 mt-0.5">
                      Nhóm cơ: {guide.targetMuscles.join(' · ')}
                    </p>
                  </div>
                </div>
              ) : (
                <BiomechanicsPostureDiagram type={guide.animationType} />
              )}

              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {guide.tempoCue}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setVisualMode((prev) => (prev === 'photo' ? 'diagram' : 'photo'))
                  }
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {visualMode === 'photo' && !imgFailed
                    ? 'Xem sơ đồ 2 nhịp động'
                    : 'Xem ảnh tư thế mẫu'}
                </button>
              </div>
            </div>

            {/* Breathing & Exercise Note */}
            <div className="rounded-xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/70 px-3.5 py-2.5 text-xs text-teal-950 dark:text-teal-100 leading-relaxed">
              <strong className="font-semibold">Nhịp thở chuẩn: </strong>
              {guide.breathingCue}
              {exercise.note && (
                <p className="mt-1 text-teal-900/90 dark:text-teal-200/90">
                  <strong className="font-semibold">Lưu ý từ lịch tập: </strong>
                  {exercise.note}
                </p>
              )}
            </div>

            {/* 3 Step-by-step Form Cues */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span>3 bước thực hiện chuẩn kỹ thuật</span>
              </p>
              <ol className="space-y-2">
                {guide.steps.map((step, idx) => (
                  <li
                    key={step}
                    className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed"
                  >
                    <span className="font-mono-num font-bold text-teal-700 dark:text-teal-400 shrink-0">
                      0{idx + 1}.
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            {/* 3 Common Mistakes */}
            <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Lỗi sai phổ biến cần tránh</span>
              </p>
              <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed list-disc list-inside">
                {guide.commonMistakes.map((mistake) => (
                  <li key={mistake}>{mistake}</li>
                ))}
              </ul>
            </div>

            {/* Easier Joint-Friendly Variation */}
            <div className="rounded-xl bg-slate-50 dark:bg-[#16202B] border border-slate-200/80 dark:border-slate-800 px-3.5 py-3 text-xs text-slate-700 dark:text-slate-300 leading-relaxed flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              <span>
                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                  Biến thể nhẹ khớp hơn:{' '}
                </strong>
                {guide.easierVariation}
              </span>
            </div>
          </div>
        ) : (
          /* Layer 2: On-Demand Embedded YouTube No-Cookie Player ($0 hosting) */
          <div className="space-y-4">
            <div className="aspect-video w-full rounded-2xl overflow-hidden bg-slate-950 border border-slate-200 dark:border-slate-800">
              <iframe
                title={`Video hướng dẫn kỹ thuật: ${exercise.name}`}
                src={embedUrl}
                loading="lazy"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                <span>
                  {videoInfo.isCustom
                    ? 'Đang phát video YouTube bạn đã lưu riêng'
                    : 'Video nhúng chuẩn youtube-nocookie (không tốn dung lượng máy)'}
                </span>
              </span>
              <a
                href={searchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1"
              >
                <span>Tìm thêm trên YouTube</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <label
                htmlFor="custom-youtube-url"
                className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5"
              >
                <Link2 className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                <span>Hoặc gắn link YouTube hướng dẫn của riêng bạn / PT</span>
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="custom-youtube-url"
                  type="url"
                  value={customUrlInput}
                  onChange={(e) => {
                    setCustomUrlInput(e.target.value);
                    if (customUrlError) setCustomUrlError(null);
                  }}
                  placeholder="Dán link https://youtu.be/... hoặc youtube.com/watch?v=..."
                  className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#16202B] text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
                <Button variant="secondary" size="md" onClick={handleSaveCustomVideo}>
                  Lưu video
                </Button>
                {videoInfo.isCustom && (
                  <Button variant="ghost" size="md" onClick={handleResetCustomVideo}>
                    Về mặc định
                  </Button>
                )}
              </div>
              {customUrlError && (
                <p role="alert" className="text-xs text-rose-700 dark:text-rose-400">
                  {customUrlError}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
