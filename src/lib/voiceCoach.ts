export function isVoiceCoachSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

export function stopVoiceCoach(): void {
  if (!isVoiceCoachSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore browser speech synthesis cancellation errors
  }
}

function pickVietnameseVoice(): SpeechSynthesisVoice | null {
  if (!isVoiceCoachSupported()) return null;
  try {
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;
    const exactVi = voices.find((v) => v.lang.toLowerCase().startsWith('vi'));
    return exactVi ?? null;
  } catch {
    return null;
  }
}

export function speakVietnameseCue(
  text: string,
  options?: {
    rate?: number;
    pitch?: number;
    interrupt?: boolean;
    onEnd?: () => void;
  }
): boolean {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned || !isVoiceCoachSupported()) {
    return false;
  }

  try {
    if (options?.interrupt !== false) {
      window.speechSynthesis.cancel();
    }
    const utterance = new window.SpeechSynthesisUtterance(cleaned);
    utterance.lang = 'vi-VN';
    utterance.rate = options?.rate ?? 1.0;
    utterance.pitch = options?.pitch ?? 1.0;
    const viVoice = pickVietnameseVoice();
    if (viVoice) {
      utterance.voice = viVoice;
    }
    if (options?.onEnd) {
      utterance.onend = options.onEnd;
      utterance.onerror = options.onEnd;
    }
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function buildExerciseIntroSpeech(params: {
  exerciseIndex: number;
  totalExercises: number;
  name: string;
  sets: string;
  repsOrDuration: string;
  breathingCue?: string;
}): string {
  const { exerciseIndex, totalExercises, name, sets, repsOrDuration, breathingCue } = params;
  const parts = [
    `Bài số ${exerciseIndex + 1} trên ${totalExercises}: ${name}.`,
    `Mục tiêu ${sets}, ${repsOrDuration}.`,
  ];
  if (breathingCue) {
    parts.push(breathingCue);
  }
  return parts.join(' ');
}

export function buildRestSpeech(restSeconds: number, nextExerciseName?: string): string {
  const base = `Hoàn thành hiệp tốt lắm! Nghỉ ${restSeconds} giây, hít thở sâu và thả lỏng vai.`;
  if (nextExerciseName) {
    return `${base} Chuẩn bị tiếp theo: ${nextExerciseName}.`;
  }
  return base;
}

export function buildCelebrationSpeech(workoutTitle: string, streakDays: number): string {
  const streakLine =
    streakDays > 0
      ? `Chuỗi kỷ luật của bạn đang ở mốc ${streakDays} ngày.`
      : 'Bạn vừa đặt viên gạch đầu tiên cho chuỗi kỷ luật mới.';
  return `Xuất sắc! Bạn đã hoàn thành buổi tập ${workoutTitle}. ${streakLine} Hãy uống nước và bấm check-in để lưu thành tích nhé.`;
}
