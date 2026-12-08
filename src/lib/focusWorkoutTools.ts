/**
 * Pure deterministic utilities & browser audio/notification helpers for Focus Mode:
 * - Customizable BPM Metronome & Tap-Tempo calculation
 * - Heart Rate Counter (BLE + Manual Tap Pulse) & Age-based Safe Heart Rate Zones
 * - Smartwatch Wrist Reminder mirroring (Web Notifications + Vibration + .ics alarm)
 */

export const METRONOME_MIN_BPM = 30;
export const METRONOME_MAX_BPM = 220;
export const DEFAULT_METRONOME_BPM = 60;

export interface MetronomePreset {
  id: string;
  label: string;
  bpm: number;
  beatsPerCycle: number;
  description: string;
}

export const METRONOME_PRESETS: MetronomePreset[] = [
  {
    id: 'breathing',
    label: 'Thở & Plank',
    bpm: 50,
    beatsPerCycle: 4,
    description: 'Nhịp chậm ổn định lõi & kiểm soát hơi thở',
  },
  {
    id: 'strength_control',
    label: 'Kiểm soát tạ',
    bpm: 60,
    beatsPerCycle: 4,
    description: '1 nhịp/giây · Hạ chậm 3 nhịp, phát lực 1 nhịp',
  },
  {
    id: 'bodyweight_tempo',
    label: 'Squat / Chống đẩy',
    bpm: 80,
    beatsPerCycle: 4,
    description: 'Giữ tốc độ động tác đều, không vội vàng',
  },
  {
    id: 'running_cadence',
    label: 'Guồng chân chạy',
    bpm: 170,
    beatsPerCycle: 2,
    description: 'Nhịp bước chạy bộ êm khớp (170 spm)',
  },
];

export function clampMetronomeBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return DEFAULT_METRONOME_BPM;
  return Math.max(METRONOME_MIN_BPM, Math.min(METRONOME_MAX_BPM, Math.round(bpm)));
}

export function bpmToIntervalMs(bpm: number): number {
  const safeBpm = clampMetronomeBpm(bpm);
  return Math.round(60000 / safeBpm);
}

/**
 * Computes BPM from an array of tap timestamps (ms).
 * Ignores stale gaps (> 2500ms) and uses median interval for stability against accidental jitter.
 */
export function calculateBpmFromTaps(
  tapTimestampsMs: number[],
  minBpm: number = METRONOME_MIN_BPM,
  maxBpm: number = METRONOME_MAX_BPM
): number | null {
  if (!Array.isArray(tapTimestampsMs) || tapTimestampsMs.length < 2) {
    return null;
  }

  const recent = tapTimestampsMs.slice(-8);
  const intervals: number[] = [];
  for (let i = 1; i < recent.length; i += 1) {
    const delta = recent[i] - recent[i - 1];
    if (Number.isFinite(delta) && delta >= 200 && delta <= 2500) {
      intervals.push(delta);
    }
  }

  if (intervals.length === 0) {
    return null;
  }

  const sorted = [...intervals].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const medianMs =
    sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;

  if (medianMs <= 0) return null;
  const rawBpm = Math.round(60000 / medianMs);
  return Math.max(minBpm, Math.min(maxBpm, rawBpm));
}

export type HeartRateZoneNumber = 1 | 2 | 3 | 4 | 5;

export interface HeartRateZoneEvaluation {
  bpm: number;
  estimatedMaxHr: number;
  percentOfMax: number;
  zone: HeartRateZoneNumber;
  zoneLabel: string;
  guidance: string;
  isAboveSafeThreshold: boolean;
  safeUpperBpm: number;
}

export function estimateMaxHeartRate(age: number): number {
  const safeAge = Number.isFinite(age) ? Math.max(10, Math.min(100, Math.round(age))) : 30;
  return Math.max(120, Math.min(210, 220 - safeAge));
}

/**
 * Evaluates a live heart rate reading against age-estimated max HR (220 - age)
 * and enforces a stricter upper cap when cautiousMode is enabled.
 */
export function evaluateHeartRateZone(
  bpm: number,
  age: number,
  cautiousMode: boolean
): HeartRateZoneEvaluation {
  const safeBpm = Math.max(30, Math.min(240, Math.round(bpm)));
  const estimatedMaxHr = estimateMaxHeartRate(age);
  const percentOfMax = Math.round((safeBpm / estimatedMaxHr) * 100);
  const safeUpperRatio = cautiousMode ? 0.75 : 0.9;
  const safeUpperBpm = Math.round(estimatedMaxHr * safeUpperRatio);

  let zone: HeartRateZoneNumber = 1;
  let zoneLabel = 'Vùng 1 · Phục hồi';
  let guidance = 'Nhịp tim nhẹ nhàng, phù hợp khởi động, thả lỏng và phục hồi.';

  if (percentOfMax >= 90) {
    zone = 5;
    zoneLabel = 'Vùng 5 · Tối đa';
    guidance = 'Cường độ rất cao. Chỉ duy trì ngắn hạn nếu bạn có nền tảng tốt; giảm tốc ngay nếu choáng hoặc hụt hơi.';
  } else if (percentOfMax >= 80) {
    zone = 4;
    zoneLabel = 'Vùng 4 · Ngưỡng kỵ khí';
    guidance = 'Nhịp tim cao. Tập trung kiểm soát nhịp thở và nghỉ đủ giữa hiệp.';
  } else if (percentOfMax >= 70) {
    zone = 3;
    zoneLabel = 'Vùng 3 · Hiếu khí';
    guidance = 'Phát triển sức bền tim mạch hiệu quả, giữ kỹ thuật ổn định.';
  } else if (percentOfMax >= 60) {
    zone = 2;
    zoneLabel = 'Vùng 2 · Bền bỉ & Đốt mỡ';
    guidance = 'Vùng lý tưởng xây nền kỷ luật dài hạn, vẫn có thể nói chuyện ngắn.';
  }

  return {
    bpm: safeBpm,
    estimatedMaxHr,
    percentOfMax,
    zone,
    zoneLabel,
    guidance,
    isAboveSafeThreshold: safeBpm > safeUpperBpm,
    safeUpperBpm,
  };
}

export interface WristReminderPreferences {
  enabled: boolean;
  notifyOnRestComplete: boolean;
  notifyOnIntervalComplete: boolean;
  notifyOnHighHeartRate: boolean;
  vibrateDevice: boolean;
}

export const DEFAULT_WRIST_REMINDER_PREFS: WristReminderPreferences = {
  enabled: true,
  notifyOnRestComplete: true,
  notifyOnIntervalComplete: true,
  notifyOnHighHeartRate: true,
  vibrateDevice: true,
};

/**
 * Plays a crisp, low-latency metronome tick using Web Audio API.
 * Beat 1 uses a higher accent tone so the user can feel rep phases without looking at the screen.
 */
export function playMetronomeClick(
  audioCtx: AudioContext | null,
  isAccentBeat: boolean,
  volume: number = 0.28
): void {
  if (!audioCtx) return;
  try {
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = isAccentBeat ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isAccentBeat ? 1120 : 760, now);

    const peakGain = Math.max(0.02, Math.min(0.6, volume));
    gain.gain.setValueAtTime(peakGain, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  } catch {
    // Ignore audio context autoplay or platform restrictions
  }
}

/**
 * Plays a two-tone completion chime when countdown or rest timer finishes.
 */
export function playTimerCompleteChime(audioCtx: AudioContext | null): void {
  if (!audioCtx) return;
  try {
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    const now = audioCtx.currentTime;
    const notes = [880, 1174.66];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.14;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.22, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  } catch {
    // Ignore audio playback errors
  }
}

export interface WristNotificationResult {
  delivered: boolean;
  reason?: string;
}

/**
 * Sends a high-priority local notification & haptic vibration designed to mirror directly
 * onto paired Apple Watch, Wear OS / Galaxy Watch, Garmin, and Mi Band smartwatches.
 */
export function sendSmartwatchWristReminder(params: {
  title: string;
  body: string;
  tag: string;
  vibrate?: boolean;
}): WristNotificationResult {
  if (params.vibrate !== false && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([120, 80, 160]);
    } catch {
      // Ignore vibration restrictions
    }
  }

  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return {
      delivered: false,
      reason: 'Trình duyệt này không hỗ trợ Notification API. Bạn vẫn có thể đồng bộ nhắc cổ tay qua tệp lịch .ics.',
    };
  }

  if (Notification.permission !== 'granted') {
    return {
      delivered: false,
      reason: 'Cần cấp quyền Thông báo trình duyệt để điện thoại phản chiếu nhắc nhở lên đồng hồ thông minh.',
    };
  }

  try {
    new Notification(params.title, {
      body: params.body,
      tag: params.tag,
      silent: false,
      requireInteraction: false,
    });
    return { delivered: true };
  } catch {
    return {
      delivered: false,
      reason: 'Trình duyệt đang chặn thông báo trong khung xem trước. Hãy mở ứng dụng trong tab riêng hoặc dùng lịch .ics cho đồng hồ.',
    };
  }
}
