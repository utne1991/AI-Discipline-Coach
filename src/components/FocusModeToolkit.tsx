import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  Bell,
  BellRing,
  Bluetooth,
  BluetoothConnected,
  CalendarPlus,
  Gauge,
  HeartPulse,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  Timer,
  Volume2,
  VolumeX,
  Watch,
} from 'lucide-react';
import type { BrowserNotificationPermission } from '../lib/browserReminder.ts';
import { downloadTextFile } from '../lib/csvExport.ts';
import { getTodayDateKey } from '../lib/dailyGoal.ts';
import {
  DEFAULT_METRONOME_BPM,
  METRONOME_MAX_BPM,
  METRONOME_MIN_BPM,
  METRONOME_PRESETS,
  bpmToIntervalMs,
  calculateBpmFromTaps,
  clampMetronomeBpm,
  evaluateHeartRateZone,
  playMetronomeClick,
  playTimerCompleteChime,
  sendSmartwatchWristReminder,
  type WristReminderPreferences,
} from '../lib/focusWorkoutTools.ts';
import {
  DEFAULT_SMARTWATCH_CONNECTION,
  buildWorkoutPlanIcs,
  connectBluetoothHeartRateWatch,
  formatElapsedDuration,
  isWebBluetoothSupported,
  type LiveBluetoothWatchHandle,
  type SmartwatchConnectionData,
} from '../lib/smartwatch.ts';
import type { ProfileData, WorkoutPlanData } from '../shared/types.ts';
import { AlertBanner, Button, SurfaceCard } from './ui/DesignSystem.tsx';

type ToolkitTab = 'metronome' | 'heart_rate' | 'smartwatch';
type TimerMode = 'countdown' | 'stopwatch';

const COUNTDOWN_PRESETS = [30, 45, 60, 90, 120];
const BEATS_OPTIONS = [2, 3, 4, 6];

export interface FocusModeToolkitProps {
  plan: WorkoutPlanData;
  profile: ProfileData | null;
  todayTitle: string;
  reminderTime?: string;
  smartwatchConnection: SmartwatchConnectionData | null;
  isSavingSmartwatch: boolean;
  onSaveSmartwatchConnection: (input: Partial<SmartwatchConnectionData>) => Promise<boolean>;
  notificationPermission: BrowserNotificationPermission;
  onRequestNotificationPermission: () => Promise<void>;
  wristReminderPrefs: WristReminderPreferences;
  onWristReminderPrefsChange: (next: WristReminderPreferences) => void;
  onLiveStatusSummaryChange?: (summary: {
    metronomeRunning: boolean;
    metronomeBpm: number;
    liveHeartRate: number | null;
    watchConnectedName: string | null;
  }) => void;
}

function HeartRateSparkline({ samples }: { samples: number[] }) {
  if (samples.length < 2) return null;
  const recent = samples.slice(-24);
  const minVal = Math.min(...recent) - 5;
  const maxVal = Math.max(...recent) + 5;
  const span = Math.max(10, maxVal - minVal);
  const width = 280;
  const height = 56;
  const points = recent
    .map((val, idx) => {
      const x = (idx / (recent.length - 1)) * width;
      const y = height - ((val - minVal) / span) * (height - 8) - 4;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="rounded-xl bg-slate-50 dark:bg-[#101820] border border-slate-200/80 dark:border-slate-800 px-3 py-2">
      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
        <span>Biểu đồ nhịp tim trực tiếp</span>
        <span className="font-mono-num">{recent.length} mẫu gần nhất</span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-14 overflow-visible"
        aria-label="Đồ thị nhịp tim trong phiên tập"
      >
        <polyline
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={points}
          className="text-rose-600 dark:text-rose-400"
        />
      </svg>
    </div>
  );
}

export function FocusModeToolkit({
  plan,
  profile,
  todayTitle,
  reminderTime,
  smartwatchConnection,
  isSavingSmartwatch,
  onSaveSmartwatchConnection,
  notificationPermission,
  onRequestNotificationPermission,
  wristReminderPrefs,
  onWristReminderPrefsChange,
  onLiveStatusSummaryChange,
}: FocusModeToolkitProps) {
  const [activeTab, setActiveTab] = useState<ToolkitTab>('metronome');

  // --- 1. Metronome & Tempo Timer State ---
  const [bpm, setBpm] = useState<number>(
    plan.sport === 'running' ? 170 : DEFAULT_METRONOME_BPM
  );
  const [beatsPerCycle, setBeatsPerCycle] = useState<number>(plan.sport === 'running' ? 2 : 4);
  const [isMetronomeRunning, setIsMetronomeRunning] = useState(false);
  const [currentBeat, setCurrentBeat] = useState<number>(0);
  const [completedCycles, setCompletedCycles] = useState<number>(0);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [vibrateBeats, setVibrateBeats] = useState<boolean>(false);
  const tapTempoTimestampsRef = useRef<number[]>([]);

  // Interval / Stopwatch Timer
  const [timerMode, setTimerMode] = useState<TimerMode>('countdown');
  const [countdownTargetSeconds, setCountdownTargetSeconds] = useState<number>(45);
  const [timerSeconds, setTimerSeconds] = useState<number>(45);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(false);

  // Shared Web Audio Context
  const audioCtxRef = useRef<AudioContext | null>(null);

  const ensureAudioContext = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    const AudioCtxCtor =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxCtor) return null;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtxCtor();
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  // Metronome scheduler loop
  const beatCounterRef = useRef<number>(0);
  useEffect(() => {
    if (!isMetronomeRunning) {
      return undefined;
    }

    const triggerBeat = () => {
      beatCounterRef.current += 1;
      const beatInCycle = ((beatCounterRef.current - 1) % beatsPerCycle) + 1;
      const isAccent = beatInCycle === 1;
      setCurrentBeat(beatInCycle);
      if (beatInCycle === beatsPerCycle) {
        setCompletedCycles((prev) => prev + 1);
      }

      if (soundEnabled) {
        playMetronomeClick(audioCtxRef.current, isAccent);
      }
      if (
        vibrateBeats &&
        typeof navigator !== 'undefined' &&
        typeof navigator.vibrate === 'function'
      ) {
        try {
          navigator.vibrate(isAccent ? 35 : 15);
        } catch {
          // Ignore unsupported vibrate
        }
      }
    };

    // Fire beat 1 immediately on start
    if (beatCounterRef.current === 0) {
      triggerBeat();
    }

    const intervalMs = bpmToIntervalMs(bpm);
    const id = window.setInterval(triggerBeat, intervalMs);
    return () => window.clearInterval(id);
  }, [isMetronomeRunning, bpm, beatsPerCycle, soundEnabled, vibrateBeats]);

  // Countdown / Stopwatch loop
  useEffect(() => {
    if (!isTimerRunning) return undefined;
    const id = window.setInterval(() => {
      setTimerSeconds((prev) => {
        if (timerMode === 'stopwatch') {
          return prev + 1;
        }
        if (prev <= 1) {
          setIsTimerRunning(false);
          if (soundEnabled) {
            playTimerCompleteChime(audioCtxRef.current);
          }
          if (wristReminderPrefs.enabled && wristReminderPrefs.notifyOnIntervalComplete) {
            sendSmartwatchWristReminder({
              title: 'AI Discipline Coach · Hết hiệp tập!',
              body: `Hoàn tất hiệp ${formatElapsedDuration(countdownTargetSeconds)} (${todayTitle}). Chuẩn bị nghỉ hoặc chuyển động tác tiếp theo.`,
              tag: `adc-focus-interval-${Date.now()}`,
              vibrate: wristReminderPrefs.vibrateDevice,
            });
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [
    isTimerRunning,
    timerMode,
    soundEnabled,
    countdownTargetSeconds,
    todayTitle,
    wristReminderPrefs.enabled,
    wristReminderPrefs.notifyOnIntervalComplete,
    wristReminderPrefs.vibrateDevice,
  ]);

  // --- 2. Heart Rate Counter & Smartwatch BLE State ---
  const bleHandleRef = useRef<LiveBluetoothWatchHandle | null>(null);
  const [isConnectingBle, setIsConnectingBle] = useState(false);
  const [bleConnectedName, setBleConnectedName] = useState<string | null>(null);
  const [bleBattery, setBleBattery] = useState<number | null>(
    smartwatchConnection && smartwatchConnection.lastBatteryPercent >= 0
      ? smartwatchConnection.lastBatteryPercent
      : null
  );
  const [liveHeartRate, setLiveHeartRate] = useState<number | null>(null);
  const [heartRateSource, setHeartRateSource] = useState<'ble' | 'manual' | null>(null);
  const [heartRateHistory, setHeartRateHistory] = useState<number[]>([]);
  const [manualTapTimestamps, setManualTapTimestamps] = useState<number[]>([]);
  const [watchFeedback, setWatchFeedback] = useState<{
    type: 'info' | 'success' | 'error';
    text: string;
  } | null>(null);

  const lastHighHrAlertAtRef = useRef<number>(0);
  const bleSupported = useMemo(() => isWebBluetoothSupported(), []);

  const userAge = profile?.age ?? 30;
  const hrEvaluation = useMemo(
    () =>
      liveHeartRate !== null
        ? evaluateHeartRateZone(liveHeartRate, userAge, plan.cautiousMode)
        : null,
    [liveHeartRate, userAge, plan.cautiousMode]
  );

  // Trigger smartwatch wrist alert if HR exceeds safe zone (rate-limited to once every 45s)
  useEffect(() => {
    if (!hrEvaluation || !hrEvaluation.isAboveSafeThreshold) return;
    if (!wristReminderPrefs.enabled || !wristReminderPrefs.notifyOnHighHeartRate) return;
    const now = Date.now();
    if (now - lastHighHrAlertAtRef.current < 45000) return;
    lastHighHrAlertAtRef.current = now;
    sendSmartwatchWristReminder({
      title: 'Cảnh báo nhịp tim vượt ngưỡng an toàn',
      body: `Nhịp tim hiện tại ${hrEvaluation.bpm} BPM (ngưỡng an toàn ${hrEvaluation.safeUpperBpm} BPM). Hãy giảm tốc độ và hít thở sâu.`,
      tag: 'adc-hr-safety-alert',
      vibrate: wristReminderPrefs.vibrateDevice,
    });
  }, [
    hrEvaluation,
    wristReminderPrefs.enabled,
    wristReminderPrefs.notifyOnHighHeartRate,
    wristReminderPrefs.vibrateDevice,
  ]);

  // Bubble live status summary up to Focus Mode sticky header
  useEffect(() => {
    onLiveStatusSummaryChange?.({
      metronomeRunning: isMetronomeRunning,
      metronomeBpm: bpm,
      liveHeartRate,
      watchConnectedName: bleConnectedName,
    });
  }, [
    isMetronomeRunning,
    bpm,
    liveHeartRate,
    bleConnectedName,
    onLiveStatusSummaryChange,
  ]);

  // Cleanup BLE & AudioContext on unmount
  useEffect(() => {
    return () => {
      if (bleHandleRef.current) {
        bleHandleRef.current.disconnect();
        bleHandleRef.current = null;
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const hrStats = useMemo(() => {
    if (heartRateHistory.length === 0) return null;
    const sum = heartRateHistory.reduce((acc, v) => acc + v, 0);
    return {
      avg: Math.round(sum / heartRateHistory.length),
      min: Math.min(...heartRateHistory),
      max: Math.max(...heartRateHistory),
    };
  }, [heartRateHistory]);

  const handleToggleMetronome = () => {
    if (isMetronomeRunning) {
      setIsMetronomeRunning(false);
      beatCounterRef.current = 0;
      setCurrentBeat(0);
    } else {
      ensureAudioContext();
      beatCounterRef.current = 0;
      setIsMetronomeRunning(true);
    }
  };

  const handleTapTempo = () => {
    ensureAudioContext();
    const now = Date.now();
    const filtered = tapTempoTimestampsRef.current.filter((t) => now - t < 2500);
    const next = [...filtered, now];
    tapTempoTimestampsRef.current = next;
    if (soundEnabled) {
      playMetronomeClick(audioCtxRef.current, true, 0.2);
    }
    const detected = calculateBpmFromTaps(next, METRONOME_MIN_BPM, METRONOME_MAX_BPM);
    if (detected !== null) {
      setBpm(detected);
    }
  };

  const handleManualPulseTap = () => {
    const now = Date.now();
    const recent = manualTapTimestamps.filter((t) => now - t < 2500);
    const next = [...recent, now];
    setManualTapTimestamps(next);
    if (
      wristReminderPrefs.vibrateDevice &&
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function'
    ) {
      try {
        navigator.vibrate(18);
      } catch {
        // Ignore vibrate error
      }
    }
    const measured = calculateBpmFromTaps(next, 40, 220);
    if (measured !== null && next.length >= 3) {
      setLiveHeartRate(measured);
      setHeartRateSource('manual');
      setHeartRateHistory((prev) => [...prev.slice(-59), measured]);
    }
  };

  const handleResetHeartRate = () => {
    setManualTapTimestamps([]);
    if (heartRateSource === 'manual') {
      setLiveHeartRate(null);
      setHeartRateSource(null);
    }
    setHeartRateHistory([]);
  };

  const handleConnectBleWatch = async () => {
    setIsConnectingBle(true);
    setWatchFeedback(null);
    try {
      const handle = await connectBluetoothHeartRateWatch({
        onHeartRate: (reading) => {
          setLiveHeartRate(reading);
          setHeartRateSource('ble');
          setHeartRateHistory((prev) => [...prev.slice(-119), reading]);
        },
        onDisconnected: () => {
          bleHandleRef.current = null;
          setBleConnectedName(null);
          setWatchFeedback({
            type: 'info',
            text: 'Đồng hồ Bluetooth vừa ngắt kết nối.',
          });
        },
      });
      bleHandleRef.current = handle;
      setBleConnectedName(handle.deviceName);
      if (handle.batteryPercent !== null) {
        setBleBattery(handle.batteryPercent);
      }
      await onSaveSmartwatchConnection({
        deviceName: handle.deviceName,
        platform: 'ble_heart_rate',
        lastConnectedAt: new Date().toISOString(),
        lastBatteryPercent:
          handle.batteryPercent !== null
            ? handle.batteryPercent
            : smartwatchConnection?.lastBatteryPercent ?? -1,
      });
      setWatchFeedback({
        type: 'success',
        text: `Đã kết nối trực tiếp với ${handle.deviceName}. Đang nhận nhịp tim thời gian thực.`,
      });
    } catch (error) {
      setWatchFeedback({
        type: 'error',
        text:
          error instanceof Error
            ? error.message
            : 'Không thể kết nối đồng hồ Bluetooth lúc này.',
      });
    } finally {
      setIsConnectingBle(false);
    }
  };

  const handleDisconnectBleWatch = async () => {
    if (bleHandleRef.current) {
      bleHandleRef.current.disconnect();
      bleHandleRef.current = null;
    }
    const lastBpm = liveHeartRate ?? smartwatchConnection?.lastHeartRateBpm ?? 0;
    setBleConnectedName(null);
    if (lastBpm >= 30) {
      await onSaveSmartwatchConnection({
        lastHeartRateBpm: lastBpm,
        totalSyncedSessions: (smartwatchConnection?.totalSyncedSessions ?? 0) + 1,
      });
    }
    setWatchFeedback({
      type: 'info',
      text: 'Đã ngắt kết nối đồng hồ và lưu chỉ số nhịp tim cuối cùng.',
    });
  };

  const handleExportWatchCalendarIcs = async () => {
    const icsContent = buildWorkoutPlanIcs(plan, {
      reminderTime: reminderTime ?? '07:00',
      includeAlarm: true,
    });
    const fileName = `ai-discipline-coach-watch-tuan-${plan.weekNumber}-${getTodayDateKey()}.ics`;
    downloadTextFile(icsContent, fileName, 'text/calendar;charset=utf-8');
    await onSaveSmartwatchConnection({
      autoSyncCalendar: true,
      lastConnectedAt: new Date().toISOString(),
    });
    setWatchFeedback({
      type: 'success',
      text: 'Đã tải tệp lịch .ics kèm báo thức nhắc cổ tay trước 15 phút. Mở tệp trên điện thoại để đồng bộ Apple Watch / Wear OS / Garmin.',
    });
  };

  const handleSendTestWristAlert = async () => {
    if (notificationPermission === 'default') {
      await onRequestNotificationPermission();
    }
    const result = sendSmartwatchWristReminder({
      title: `AI Discipline Coach · ${todayTitle}`,
      body: `Nhắc nhở từ chế độ tập trung (${bpm} BPM). Thông báo này sẽ tự động hiện trên đồng hồ đã ghép nối với điện thoại.`,
      tag: `adc-watch-test-${Date.now()}`,
      vibrate: wristReminderPrefs.vibrateDevice,
    });
    if (result.delivered) {
      setWatchFeedback({
        type: 'success',
        text: 'Đã gửi nhắc nhở thử! Nếu điện thoại đã bật phản chiếu thông báo sang Apple Watch / Galaxy Watch / Garmin, đồng hồ sẽ rung ngay.',
      });
    } else {
      setWatchFeedback({
        type: 'error',
        text: result.reason ?? 'Chưa thể gửi thông báo thử.',
      });
    }
  };

  const savedWatchName =
    bleConnectedName ?? smartwatchConnection?.deviceName ?? DEFAULT_SMARTWATCH_CONNECTION.deviceName;

  return (
    <SurfaceCard ariaLabel="Bộ công cụ Chế độ tập trung: Đếm nhịp, Nhịp tim và Đồng hồ thông minh" className="space-y-4">
      {/* Header + Live Compact Indicators */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Bảng điều khiển nhịp độ & đồng hồ
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Kiểm soát tốc độ động tác, đếm nhịp tim và nhận nhắc nhở trực tiếp trên cổ tay
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num">
          <span
            className={`inline-flex items-center gap-1.5 font-semibold ${
              isMetronomeRunning
                ? 'text-teal-700 dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Gauge className="w-3.5 h-3.5" />
            {bpm} BPM
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
          <span
            className={`inline-flex items-center gap-1.5 font-semibold ${
              liveHeartRate !== null
                ? hrEvaluation?.isAboveSafeThreshold
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-rose-600 dark:text-rose-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <HeartPulse className={`w-3.5 h-3.5 ${liveHeartRate !== null ? 'animate-pulse' : ''}`} />
            {liveHeartRate !== null ? `${liveHeartRate} bpm` : '-- bpm'}
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
          <span
            className={`inline-flex items-center gap-1.5 font-semibold ${
              bleConnectedName
                ? 'text-teal-700 dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Watch className="w-3.5 h-3.5" />
            {bleConnectedName ? 'Đã kết nối' : 'Chưa ghép BLE'}
          </span>
        </div>
      </div>

      {/* 3-Tab Segmented Switcher */}
      <div
        role="tablist"
        aria-label="Chọn công cụ hỗ trợ tập luyện"
        className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#101820] border border-slate-200/80 dark:border-slate-800"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'metronome'}
          onClick={() => setActiveTab('metronome')}
          className={`min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            activeTab === 'metronome'
              ? 'bg-white dark:bg-[#16202B] text-teal-800 dark:text-teal-300 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Gauge className="w-4 h-4 shrink-0" />
          <span className="truncate">Đếm nhịp</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'heart_rate'}
          onClick={() => setActiveTab('heart_rate')}
          className={`min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            activeTab === 'heart_rate'
              ? 'bg-white dark:bg-[#16202B] text-rose-700 dark:text-rose-300 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <HeartPulse className="w-4 h-4 shrink-0" />
          <span className="truncate">Nhịp tim</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'smartwatch'}
          onClick={() => setActiveTab('smartwatch')}
          className={`min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            activeTab === 'smartwatch'
              ? 'bg-white dark:bg-[#16202B] text-teal-800 dark:text-teal-300 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Watch className="w-4 h-4 shrink-0" />
          <span className="truncate">Đồng hồ</span>
        </button>
      </div>

      {/* PANEL 1: CUSTOMIZABLE BPM METRONOME + INTERVAL TIMER */}
      {activeTab === 'metronome' && (
        <div className="space-y-4 ds-fade-in">
          {/* BPM Hero Readout + Visual Beat Strip */}
          <div className="rounded-2xl bg-slate-50 dark:bg-[#101820] border border-slate-200/80 dark:border-slate-800 p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Nhịp kiểm soát động tác (Metronome)
                </p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-4xl font-mono-num font-bold tracking-tight text-slate-900 dark:text-slate-50">
                    {bpm}
                  </span>
                  <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                    BPM · {(60 / bpm).toFixed(2)}s/nhịp
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleMetronome}
                  className={`min-h-[48px] px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-all active:scale-[0.98] cursor-pointer ${
                    isMetronomeRunning
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-teal-700 dark:bg-teal-600 hover:bg-teal-800 dark:hover:bg-teal-500 text-white'
                  }`}
                >
                  {isMetronomeRunning ? (
                    <>
                      <Pause className="w-4 h-4" />
                      <span>Dừng nhịp</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" />
                      <span>Bật đếm nhịp</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleTapTempo}
                  className="min-h-[48px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#16202B] hover:bg-slate-100 dark:hover:bg-[#1E2A38] text-slate-800 dark:text-slate-100 text-xs font-semibold whitespace-nowrap cursor-pointer active:scale-[0.97]"
                >
                  Chạm bắt nhịp
                </button>
              </div>
            </div>

            {/* Visual Beat Indicator Dots */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2.5" aria-label="Đèn báo phách hiện tại">
                {Array.from({ length: beatsPerCycle }, (_, i) => {
                  const beatIndex = i + 1;
                  const isActive = isMetronomeRunning && currentBeat === beatIndex;
                  const isAccent = beatIndex === 1;
                  return (
                    <div
                      key={beatIndex}
                      className={`w-9 h-9 rounded-full font-mono-num text-xs font-bold flex items-center justify-center transition-transform duration-100 ${
                        isActive
                          ? isAccent
                            ? 'bg-teal-600 text-white scale-110 ring-4 ring-teal-500/25'
                            : 'bg-slate-800 dark:bg-teal-400 text-white dark:text-slate-950 scale-105'
                          : 'bg-white dark:bg-[#16202B] text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {beatIndex}
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 font-mono-num">
                <span>Chu kỳ: {completedCycles}</span>
                {completedCycles > 0 && (
                  <button
                    type="button"
                    onClick={() => setCompletedCycles(0)}
                    className="text-teal-700 dark:text-teal-400 hover:underline font-sans font-semibold cursor-pointer"
                  >
                    Đặt lại
                  </button>
                )}
              </div>
            </div>

            {/* Fine-Grained BPM Slider & +/- Controls */}
            <div className="space-y-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBpm((prev) => clampMetronomeBpm(prev - 5))}
                  aria-label="Giảm 5 BPM"
                  className="min-h-[44px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#16202B] text-slate-800 dark:text-slate-100 text-xs font-mono-num font-semibold cursor-pointer"
                >
                  -5
                </button>
                <button
                  type="button"
                  onClick={() => setBpm((prev) => clampMetronomeBpm(prev - 1))}
                  aria-label="Giảm 1 BPM"
                  className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#16202B] text-slate-800 dark:text-slate-100 inline-flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  type="range"
                  min={METRONOME_MIN_BPM}
                  max={METRONOME_MAX_BPM}
                  step={1}
                  value={bpm}
                  onChange={(e) => setBpm(clampMetronomeBpm(Number(e.target.value)))}
                  aria-label="Thanh trượt điều chỉnh nhịp BPM"
                  className="flex-1 accent-teal-700 dark:accent-teal-400 h-2 cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => setBpm((prev) => clampMetronomeBpm(prev + 1))}
                  aria-label="Tăng 1 BPM"
                  className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#16202B] text-slate-800 dark:text-slate-100 inline-flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setBpm((prev) => clampMetronomeBpm(prev + 5))}
                  aria-label="Tăng 5 BPM"
                  className="min-h-[44px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#16202B] text-slate-800 dark:text-slate-100 text-xs font-mono-num font-semibold cursor-pointer"
                >
                  +5
                </button>
              </div>

              {/* Beats per cycle + Sound/Vibrate Toggles */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">Số phách:</span>
                  {BEATS_OPTIONS.map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => {
                        setBeatsPerCycle(count);
                        beatCounterRef.current = 0;
                        setCurrentBeat(0);
                      }}
                      className={`min-h-[36px] min-w-[36px] rounded-lg text-xs font-mono-num font-semibold border transition-colors cursor-pointer ${
                        beatsPerCycle === count
                          ? 'bg-teal-700 dark:bg-teal-600 text-white border-teal-700 dark:border-teal-600'
                          : 'bg-white dark:bg-[#16202B] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {count}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSoundEnabled((prev) => !prev)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer ${
                      soundEnabled
                        ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-300 dark:border-teal-800 text-teal-800 dark:text-teal-300'
                        : 'bg-white dark:bg-[#16202B] border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                    <span>{soundEnabled ? 'Âm thanh bật' : 'Tắt tiếng'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setVibrateBeats((prev) => !prev)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer ${
                      vibrateBeats
                        ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-300 dark:border-teal-800 text-teal-800 dark:text-teal-300'
                        : 'bg-white dark:bg-[#16202B] border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <span>{vibrateBeats ? 'Rung bật' : 'Rung tắt'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Sport / Movement Tempo Presets */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              {METRONOME_PRESETS.map((preset) => {
                const isSelected = bpm === preset.bpm && beatsPerCycle === preset.beatsPerCycle;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setBpm(preset.bpm);
                      setBeatsPerCycle(preset.beatsPerCycle);
                      beatCounterRef.current = 0;
                    }}
                    className={`text-left rounded-xl p-2.5 border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-400 dark:border-teal-700'
                        : 'bg-white dark:bg-[#16202B] border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {preset.label}
                    </p>
                    <p className="text-[11px] font-mono-num text-teal-700 dark:text-teal-400 font-semibold mt-0.5">
                      {preset.bpm} BPM · {preset.beatsPerCycle} phách
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Integrated Set / Interval Timer (Countdown & Stopwatch) */}
          <div className="rounded-2xl bg-white dark:bg-[#16202B] border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Timer className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Đồng hồ hiệp tập (Timer / Stopwatch)
                </p>
              </div>
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#101820] p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setTimerMode('countdown');
                    setIsTimerRunning(false);
                    setTimerSeconds(countdownTargetSeconds);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                    timerMode === 'countdown'
                      ? 'bg-white dark:bg-[#1A2430] text-slate-900 dark:text-slate-100 shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Đếm ngược
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerMode('stopwatch');
                    setIsTimerRunning(false);
                    setTimerSeconds(0);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                    timerMode === 'stopwatch'
                      ? 'bg-white dark:bg-[#1A2430] text-slate-900 dark:text-slate-100 shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Bấm giờ
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <p className="text-3xl font-mono-num font-bold tracking-tight text-slate-900 dark:text-slate-50">
                {formatElapsedDuration(timerSeconds)}
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant={isTimerRunning ? 'secondary' : 'primary'}
                  size="md"
                  onClick={() => {
                    ensureAudioContext();
                    if (timerMode === 'countdown' && timerSeconds === 0) {
                      setTimerSeconds(countdownTargetSeconds);
                    }
                    setIsTimerRunning((prev) => !prev);
                  }}
                >
                  {isTimerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  <span>{isTimerRunning ? 'Tạm dừng' : 'Bắt đầu'}</span>
                </Button>

                <button
                  type="button"
                  onClick={() => {
                    setIsTimerRunning(false);
                    setTimerSeconds(timerMode === 'countdown' ? countdownTargetSeconds : 0);
                  }}
                  aria-label="Đặt lại đồng hồ hiệp tập"
                  className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#101820] text-slate-700 dark:text-slate-200 inline-flex items-center justify-center cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {timerMode === 'countdown' && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {COUNTDOWN_PRESETS.map((secs) => (
                  <button
                    key={secs}
                    type="button"
                    onClick={() => {
                      setCountdownTargetSeconds(secs);
                      setTimerSeconds(secs);
                      setIsTimerRunning(false);
                    }}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-mono-num font-semibold border cursor-pointer ${
                      countdownTargetSeconds === secs
                        ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-400 dark:border-teal-700 text-teal-800 dark:text-teal-300'
                        : 'bg-slate-50 dark:bg-[#101820] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {secs}s
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PANEL 2: LIVE HEART RATE COUNTER (BLE + MANUAL TAP PULSE) */}
      {activeTab === 'heart_rate' && (
        <div className="space-y-4 ds-fade-in">
          <div className="rounded-2xl bg-slate-50 dark:bg-[#101820] border border-slate-200/80 dark:border-slate-800 p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {heartRateSource === 'ble'
                    ? `Đang đo trực tiếp từ ${bleConnectedName ?? 'Đồng hồ Bluetooth'}`
                    : heartRateSource === 'manual'
                      ? 'Đo thủ công qua chạm nhịp mạch cổ tay/cổ'
                      : 'Chưa có dữ liệu nhịp tim trong phiên này'}
                </p>
                <div className="flex items-baseline gap-2.5 mt-1">
                  <HeartPulse
                    className={`w-7 h-7 text-rose-600 dark:text-rose-400 ${
                      liveHeartRate !== null ? 'animate-pulse' : 'opacity-40'
                    }`}
                  />
                  <span className="text-4xl font-mono-num font-bold tracking-tight text-slate-900 dark:text-slate-50">
                    {liveHeartRate !== null ? liveHeartRate : '--'}
                  </span>
                  <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                    BPM
                  </span>
                </div>
                {hrEvaluation && (
                  <p
                    className={`text-xs font-semibold mt-1.5 ${
                      hrEvaluation.isAboveSafeThreshold
                        ? 'text-rose-700 dark:text-rose-400'
                        : 'text-teal-700 dark:text-teal-400'
                    }`}
                  >
                    {hrEvaluation.zoneLabel} · {hrEvaluation.percentOfMax}% HR tối đa ước tính ({hrEvaluation.estimatedMaxHr} bpm)
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleManualPulseTap}
                  className="min-h-[52px] px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 active:scale-[0.96] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-all cursor-pointer"
                >
                  <HeartPulse className="w-4 h-4" />
                  <span>
                    Chạm theo nhịp tim
                    {manualTapTimestamps.length > 0 && manualTapTimestamps.length < 3
                      ? ` (${manualTapTimestamps.length}/3)`
                      : ''}
                  </span>
                </button>

                {bleConnectedName ? (
                  <Button variant="secondary" size="md" onClick={handleDisconnectBleWatch}>
                    <BluetoothConnected className="w-4 h-4 text-teal-600" />
                    <span>Ngắt BLE</span>
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={handleConnectBleWatch}
                    disabled={isConnectingBle || !bleSupported}
                  >
                    <Bluetooth className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                    <span>{isConnectingBle ? 'Đang tìm...' : 'Đo từ đồng hồ BLE'}</span>
                  </Button>
                )}
              </div>
            </div>

            {hrEvaluation?.isAboveSafeThreshold && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs text-rose-900 dark:text-rose-200 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Cảnh báo vượt ngưỡng an toàn ({hrEvaluation.safeUpperBpm} BPM): </strong>
                  {plan.cautiousMode
                    ? 'Chế độ thận trọng đang bật (giới hạn <= 75% HR tối đa). Hãy giảm tốc độ, đi bộ thả lỏng và thở chậm.'
                    : 'Nhịp tim đang rất cao. Hãy nghỉ ngắn và theo dõi cảm giác cơ thể.'}
                </span>
              </div>
            )}

            {hrEvaluation && !hrEvaluation.isAboveSafeThreshold && (
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {hrEvaluation.guidance}
              </p>
            )}

            {/* Session Min / Avg / Max Stats */}
            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-200/70 dark:border-slate-800">
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Trung bình phiên</p>
                <p className="text-base font-mono-num font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  {hrStats ? `${hrStats.avg} bpm` : '--'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Cao nhất phiên</p>
                <p className="text-base font-mono-num font-bold text-rose-600 dark:text-rose-400 mt-0.5">
                  {hrStats ? `${hrStats.max} bpm` : '--'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Ngưỡng an toàn</p>
                <p className="text-base font-mono-num font-bold text-teal-700 dark:text-teal-400 mt-0.5">
                  &le; {evaluateHeartRateZone(100, userAge, plan.cautiousMode).safeUpperBpm} bpm
                </p>
              </div>
            </div>

            <HeartRateSparkline samples={heartRateHistory} />

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                Mẹo đo tay: đặt 2 ngón tay lên cổ tay hoặc cổ, chạm nút đỏ đều theo mỗi nhịp đập ít nhất 3 lần.
              </span>
              {heartRateHistory.length > 0 && (
                <button
                  type="button"
                  onClick={handleResetHeartRate}
                  className="text-teal-700 dark:text-teal-400 hover:underline font-semibold cursor-pointer"
                >
                  Xóa dữ liệu phiên
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PANEL 3: SMARTWATCH CONNECTION & WRIST REMINDERS */}
      {activeTab === 'smartwatch' && (
        <div className="space-y-4 ds-fade-in">
          {watchFeedback && (
            <AlertBanner
              tone={
                watchFeedback.type === 'error'
                  ? 'danger'
                  : watchFeedback.type === 'success'
                    ? 'success'
                    : 'info'
              }
            >
              {watchFeedback.text}
            </AlertBanner>
          )}

          {/* Direct Smartwatch Connection Strip */}
          <div className="rounded-2xl bg-slate-50 dark:bg-[#101820] border border-slate-200/80 dark:border-slate-800 p-4 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Watch className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {savedWatchName}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <span className={bleConnectedName ? 'text-teal-700 dark:text-teal-400 font-semibold' : ''}>
                    {bleConnectedName ? 'Đang kết nối Bluetooth HR' : 'Sẵn sàng kết nối Bluetooth / Lịch .ics'}
                  </span>
                  {bleBattery !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono-num">
                        <BatteryCharging className="w-3.5 h-3.5 text-teal-600" />
                        Pin {bleBattery}%
                      </span>
                    </>
                  )}
                  {smartwatchConnection && smartwatchConnection.lastHeartRateBpm > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">
                        HR gần nhất: {smartwatchConnection.lastHeartRateBpm} bpm
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {bleConnectedName ? (
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={handleDisconnectBleWatch}
                    disabled={isSavingSmartwatch}
                  >
                    <BluetoothConnected className="w-4 h-4 text-teal-600" />
                    <span>Ngắt kết nối</span>
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="md"
                    onClick={handleConnectBleWatch}
                    disabled={isConnectingBle || !bleSupported}
                  >
                    <Bluetooth className="w-4 h-4" />
                    <span>{isConnectingBle ? 'Đang kết nối...' : 'Kết nối đồng hồ BLE'}</span>
                  </Button>
                )}

                <Button
                  variant="secondary"
                  size="md"
                  onClick={handleExportWatchCalendarIcs}
                  disabled={isSavingSmartwatch}
                >
                  <CalendarPlus className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <span>Đồng bộ lịch (.ics)</span>
                </Button>
              </div>
            </div>

            {!bleSupported && (
              <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                Trình duyệt hiện tại không bật Web Bluetooth (Safari/iOS không hỗ trợ Web Bluetooth). Bạn vẫn nhận được đầy đủ nhắc nhở trên Apple Watch / Galaxy Watch qua <strong>Đồng bộ lịch (.ics)</strong> và <strong>Phản chiếu thông báo</strong> bên dưới.
              </p>
            )}
          </div>

          {/* Wrist Reminder Mirroring Settings */}
          <div className="rounded-2xl bg-white dark:bg-[#16202B] border border-slate-200/80 dark:border-slate-800 p-4 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <BellRing className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <div>
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                    Nhắc nhở hiện trên đồng hồ thông minh
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Tự động phản chiếu thông báo & rung lên Apple Watch, Wear OS, Garmin khi ghép nối điện thoại
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {notificationPermission !== 'granted' && (
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={onRequestNotificationPermission}
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>Bật quyền thông báo</span>
                  </Button>
                )}
                <Button variant="secondary" size="md" onClick={handleSendTestWristAlert}>
                  <Activity className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                  <span>Gửi thử lên đồng hồ</span>
                </Button>
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              <label className="py-2.5 flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-xs sm:text-sm text-slate-800 dark:text-slate-200">
                  Nhắc trên đồng hồ khi <strong>hết giờ nghỉ giữa hiệp</strong>
                </span>
                <input
                  type="checkbox"
                  checked={wristReminderPrefs.enabled && wristReminderPrefs.notifyOnRestComplete}
                  onChange={(e) =>
                    onWristReminderPrefsChange({
                      ...wristReminderPrefs,
                      enabled: true,
                      notifyOnRestComplete: e.target.checked,
                    })
                  }
                  className="w-5 h-5 accent-teal-700 dark:accent-teal-500 rounded cursor-pointer"
                />
              </label>

              <label className="py-2.5 flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-xs sm:text-sm text-slate-800 dark:text-slate-200">
                  Nhắc trên đồng hồ khi <strong>hoàn tất đồng hồ đếm ngược hiệp tập</strong>
                </span>
                <input
                  type="checkbox"
                  checked={wristReminderPrefs.enabled && wristReminderPrefs.notifyOnIntervalComplete}
                  onChange={(e) =>
                    onWristReminderPrefsChange({
                      ...wristReminderPrefs,
                      enabled: true,
                      notifyOnIntervalComplete: e.target.checked,
                    })
                  }
                  className="w-5 h-5 accent-teal-700 dark:accent-teal-500 rounded cursor-pointer"
                />
              </label>

              <label className="py-2.5 flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-xs sm:text-sm text-slate-800 dark:text-slate-200">
                  Cảnh báo rung cổ tay khi <strong>nhịp tim vượt ngưỡng an toàn</strong>
                </span>
                <input
                  type="checkbox"
                  checked={wristReminderPrefs.enabled && wristReminderPrefs.notifyOnHighHeartRate}
                  onChange={(e) =>
                    onWristReminderPrefsChange({
                      ...wristReminderPrefs,
                      enabled: true,
                      notifyOnHighHeartRate: e.target.checked,
                    })
                  }
                  className="w-5 h-5 accent-teal-700 dark:accent-teal-500 rounded cursor-pointer"
                />
              </label>

              <label className="py-2.5 flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-xs sm:text-sm text-slate-800 dark:text-slate-200">
                  Kèm tín hiệu rung trên thiết bị (Haptic)
                </span>
                <input
                  type="checkbox"
                  checked={wristReminderPrefs.vibrateDevice}
                  onChange={(e) =>
                    onWristReminderPrefsChange({
                      ...wristReminderPrefs,
                      vibrateDevice: e.target.checked,
                    })
                  }
                  className="w-5 h-5 accent-teal-700 dark:accent-teal-500 rounded cursor-pointer"
                />
              </label>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
              Để thông báo hiển thị trực tiếp trên cổ tay: mở ứng dụng <strong>Watch (iOS)</strong>, <strong>Galaxy Wearable</strong> hoặc <strong>Garmin Connect</strong> trên điện thoại và bật phản chiếu thông báo từ trình duyệt / Lịch.
            </p>
          </div>
        </div>
      )}
    </SurfaceCard>
  );
}
