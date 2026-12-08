import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  BellRing,
  Bluetooth,
  BluetoothConnected,
  CalendarPlus,
  Download,
  FileSpreadsheet,
  HeartPulse,
  Play,
  Save,
  Square,
  Watch,
} from 'lucide-react';
import { sendSmartwatchWristReminder } from '../lib/focusWorkoutTools.ts';
import { getTodayDateKey, type DailyGoalData } from '../lib/dailyGoal.ts';
import {
  buildCombinedDisciplineCsv,
  buildDailyGoalsCsv,
  buildWorkoutHistoryCsv,
  downloadTextFile,
} from '../lib/csvExport.ts';
import {
  DEFAULT_SMARTWATCH_CONNECTION,
  SMARTWATCH_DEVICE_NAME_MAX,
  SMARTWATCH_PLATFORMS,
  SMARTWATCH_PLATFORM_LABELS,
  buildWorkoutPlanIcs,
  connectBluetoothHeartRateWatch,
  formatElapsedDuration,
  isWebBluetoothSupported,
  type LiveBluetoothWatchHandle,
  type SmartwatchConnectionData,
  type SmartwatchPlatform,
} from '../lib/smartwatch.ts';
import type { WorkoutPlanData } from '../shared/types.ts';
import { buildWorkoutHistoryEntries, formatShortVietnameseDate } from './PlanTab.tsx';
import { AlertBanner, Button, SurfaceCard } from './ui/DesignSystem.tsx';

interface SmartwatchSyncPanelProps {
  plan: WorkoutPlanData | null;
  reminderTime?: string;
  connection: SmartwatchConnectionData | null;
  isSaving: boolean;
  onSaveConnection: (input: Partial<SmartwatchConnectionData>) => Promise<boolean>;
}

const CONTROL_INPUT_CLASS =
  'w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1A2430] text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700 dark:focus:border-teal-400';

export function SmartwatchSyncPanel({
  plan,
  reminderTime,
  connection,
  isSaving,
  onSaveConnection,
}: SmartwatchSyncPanelProps) {
  const effectiveConfig = connection ?? DEFAULT_SMARTWATCH_CONNECTION;
  const [deviceName, setDeviceName] = useState<string>(effectiveConfig.deviceName);
  const [platform, setPlatform] = useState<SmartwatchPlatform>(effectiveConfig.platform);
  const [autoSyncCalendar, setAutoSyncCalendar] = useState<boolean>(
    effectiveConfig.autoSyncCalendar
  );

  const [isConnectingBle, setIsConnectingBle] = useState(false);
  const [bleConnectedName, setBleConnectedName] = useState<string | null>(null);
  const [liveHeartRate, setLiveHeartRate] = useState<number | null>(null);
  const [liveBattery, setLiveBattery] = useState<number | null>(
    effectiveConfig.lastBatteryPercent >= 0 ? effectiveConfig.lastBatteryPercent : null
  );
  const [isTrackingSession, setIsTrackingSession] = useState(false);
  const [sessionElapsedSeconds, setSessionElapsedSeconds] = useState(0);
  const [sessionHeartRates, setSessionHeartRates] = useState<number[]>([]);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'info' | 'success' | 'error';
    text: string;
  } | null>(null);

  const bleHandleRef = useRef<LiveBluetoothWatchHandle | null>(null);
  const isTrackingRef = useRef(false);
  const bleSupported = useMemo(() => isWebBluetoothSupported(), []);

  useEffect(() => {
    isTrackingRef.current = isTrackingSession;
  }, [isTrackingSession]);

  useEffect(() => {
    if (connection) {
      setDeviceName(connection.deviceName);
      setPlatform(connection.platform);
      setAutoSyncCalendar(connection.autoSyncCalendar);
      if (connection.lastBatteryPercent >= 0 && bleConnectedName === null) {
        setLiveBattery(connection.lastBatteryPercent);
      }
    }
  }, [
    connection?.deviceName,
    connection?.platform,
    connection?.autoSyncCalendar,
    connection?.lastBatteryPercent,
    bleConnectedName,
  ]);

  useEffect(() => {
    if (!isTrackingSession) return undefined;
    const timer = window.setInterval(() => {
      setSessionElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isTrackingSession]);

  useEffect(() => {
    return () => {
      if (bleHandleRef.current) {
        bleHandleRef.current.disconnect();
        bleHandleRef.current = null;
      }
    };
  }, []);

  const sessionAvgBpm = useMemo(() => {
    if (sessionHeartRates.length === 0) return null;
    const sum = sessionHeartRates.reduce((acc, v) => acc + v, 0);
    return Math.round(sum / sessionHeartRates.length);
  }, [sessionHeartRates]);

  const sessionMaxBpm = useMemo(() => {
    if (sessionHeartRates.length === 0) return null;
    return Math.max(...sessionHeartRates);
  }, [sessionHeartRates]);

  const handleConnectBle = async () => {
    setIsConnectingBle(true);
    setStatusMessage(null);
    try {
      const handle = await connectBluetoothHeartRateWatch({
        onHeartRate: (bpm) => {
          setLiveHeartRate(bpm);
          if (isTrackingRef.current) {
            setSessionHeartRates((prev) => [...prev.slice(-719), bpm]);
          }
        },
        onDisconnected: () => {
          bleHandleRef.current = null;
          setBleConnectedName(null);
          setIsTrackingSession(false);
          setStatusMessage({
            type: 'info',
            text: 'Đồng hồ Bluetooth đã ngắt kết nối.',
          });
        },
      });

      bleHandleRef.current = handle;
      setBleConnectedName(handle.deviceName);
      setDeviceName(handle.deviceName);
      setPlatform('ble_heart_rate');
      if (handle.batteryPercent !== null) {
        setLiveBattery(handle.batteryPercent);
      }

      await onSaveConnection({
        deviceName: handle.deviceName,
        platform: 'ble_heart_rate',
        autoSyncCalendar,
        lastConnectedAt: new Date().toISOString(),
        lastHeartRateBpm: effectiveConfig.lastHeartRateBpm,
        lastBatteryPercent:
          handle.batteryPercent !== null ? handle.batteryPercent : effectiveConfig.lastBatteryPercent,
        totalSyncedSessions: effectiveConfig.totalSyncedSessions,
      });

      setStatusMessage({
        type: 'success',
        text: `Đã kết nối trực tiếp với ${handle.deviceName}. Đang chờ tín hiệu nhịp tim trực tiếp từ đồng hồ.`,
      });
    } catch (error) {
      setStatusMessage({
        type: 'error',
        text:
          error instanceof Error
            ? error.message
            : 'Không thể kết nối Bluetooth với đồng hồ lúc này.',
      });
    } finally {
      setIsConnectingBle(false);
    }
  };

  const handleDisconnectBle = () => {
    if (bleHandleRef.current) {
      bleHandleRef.current.disconnect();
      bleHandleRef.current = null;
    }
    setBleConnectedName(null);
    setIsTrackingSession(false);
    setStatusMessage({
      type: 'info',
      text: 'Đã ngắt kết nối Bluetooth với đồng hồ.',
    });
  };

  const handleStartLiveTracking = () => {
    setSessionElapsedSeconds(0);
    setSessionHeartRates(liveHeartRate ? [liveHeartRate] : []);
    setIsTrackingSession(true);
    setStatusMessage({
      type: 'info',
      text: 'Đang theo dõi phiên tập trực tiếp từ đồng hồ của bạn.',
    });
  };

  const handleStopAndSaveSession = async () => {
    setIsTrackingSession(false);
    const recordedBpm = sessionAvgBpm ?? liveHeartRate ?? effectiveConfig.lastHeartRateBpm;
    const nextSessions = effectiveConfig.totalSyncedSessions + 1;
    const ok = await onSaveConnection({
      deviceName: bleConnectedName || deviceName,
      platform,
      autoSyncCalendar,
      lastConnectedAt: new Date().toISOString(),
      lastHeartRateBpm: recordedBpm,
      lastBatteryPercent: liveBattery !== null ? liveBattery : effectiveConfig.lastBatteryPercent,
      totalSyncedSessions: nextSessions,
    });
    if (ok) {
      const hrSummary = recordedBpm > 0 ? ` · Nhịp tim TB ${recordedBpm} BPM` : '';
      setStatusMessage({
        type: 'success',
        text: `Đã lưu phiên theo dõi (${formatElapsedDuration(sessionElapsedSeconds)}${hrSummary}) vào kho lưu trữ cá nhân.`,
      });
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    const ok = await onSaveConnection({
      deviceName,
      platform,
      autoSyncCalendar,
      lastConnectedAt: effectiveConfig.lastConnectedAt || new Date().toISOString(),
      lastHeartRateBpm: liveHeartRate ?? effectiveConfig.lastHeartRateBpm,
      lastBatteryPercent: liveBattery !== null ? liveBattery : effectiveConfig.lastBatteryPercent,
      totalSyncedSessions: effectiveConfig.totalSyncedSessions,
    });
    if (ok) {
      setStatusMessage({
        type: 'success',
        text: 'Đã lưu cấu hình kết nối đồng hồ thông minh vào kho lưu trữ cá nhân.',
      });
    }
  };

  const handleTestWristNotification = async () => {
    setStatusMessage(null);
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {
        // Ignore permission prompt error
      }
    }
    const result = sendSmartwatchWristReminder({
      title: `AI Discipline Coach · Nhắc nhở trên ${deviceName || 'Đồng hồ'}`,
      body: `Thông báo tập luyện thử lúc ${reminderTime || '07:00'}. Điện thoại sẽ tự phản chiếu nhắc nhở này lên cổ tay.`,
      tag: `adc-smartwatch-test-${Date.now()}`,
      vibrate: true,
    });
    setStatusMessage(
      result.delivered
        ? {
            type: 'success',
            text: 'Đã gửi thông báo thử! Kiểm tra cổ tay trên Apple Watch / Galaxy Watch / Garmin đã ghép nối với điện thoại.',
          }
        : {
            type: 'error',
            text: result.reason ?? 'Chưa thể gửi thông báo nhắc lên đồng hồ.',
          }
    );
  };

  const handleDownloadIcsSchedule = async () => {
    if (!plan) {
      setStatusMessage({
        type: 'error',
        text: 'Bạn cần tạo lịch tập Tuần 1 trước khi đồng bộ sang lịch đồng hồ (.ics).',
      });
      return;
    }
    const icsContent = buildWorkoutPlanIcs(plan, {
      reminderTime: reminderTime || '07:00',
      includeAlarm: autoSyncCalendar,
    });
    const todayKey = getTodayDateKey();
    const filename = `ai-discipline-coach-tuan-${plan.weekNumber}-${todayKey}.ics`;
    downloadTextFile(icsContent, filename, 'text/calendar;charset=utf-8');

    const nextSessions = effectiveConfig.totalSyncedSessions + 1;
    await onSaveConnection({
      deviceName,
      platform,
      autoSyncCalendar,
      lastConnectedAt: new Date().toISOString(),
      lastHeartRateBpm: liveHeartRate ?? effectiveConfig.lastHeartRateBpm,
      lastBatteryPercent: liveBattery !== null ? liveBattery : effectiveConfig.lastBatteryPercent,
      totalSyncedSessions: nextSessions,
    });

    setStatusMessage({
      type: 'success',
      text: `Đã xuất tệp lịch ${filename}. Mở tệp này trên iPhone/Android (Apple Calendar hoặc Google Calendar) để đồng bộ lịch tập và nhắc nhở xuống đồng hồ.`,
    });
  };

  const connectionStatusText = bleConnectedName
    ? `Đang kết nối trực tiếp · ${bleConnectedName}`
    : connection
      ? `Đã lưu · ${connection.deviceName}`
      : 'Chưa kết nối thiết bị';

  return (
    <SurfaceCard ariaLabel="Kết nối đồng hồ thông minh">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-start gap-2.5">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
              bleConnectedName
                ? 'bg-teal-600 text-white'
                : 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400'
            }`}
          >
            <Watch className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Smartwatch Sync · Bluetooth BLE & Lịch đồng hồ (.ics)
            </p>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Kết nối đồng hồ thông minh theo dõi lịch tập
            </h2>
          </div>
        </div>

        <p
          className={`text-xs font-semibold ${
            bleConnectedName
              ? 'text-teal-700 dark:text-teal-400'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {connectionStatusText}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800 py-4 border-b border-slate-100 dark:border-slate-800 gap-3 sm:gap-0">
        <div className="sm:pr-4">
          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <HeartPulse className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
            <span>Nhịp tim đo từ đồng hồ</span>
          </p>
          <p className="mt-1 text-xl font-mono-num font-bold text-slate-900 dark:text-slate-100">
            {liveHeartRate !== null
              ? `${liveHeartRate} BPM`
              : effectiveConfig.lastHeartRateBpm > 0
                ? `${effectiveConfig.lastHeartRateBpm} BPM`
                : 'Chưa đo'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {liveHeartRate !== null
              ? 'Tín hiệu trực tiếp qua Bluetooth BLE'
              : effectiveConfig.lastHeartRateBpm > 0
                ? 'Ghi nhận gần nhất từ đồng hồ'
                : 'Kết nối đồng hồ BLE HR để đo thực tế'}
          </p>
        </div>

        <div className="pt-3 sm:pt-0 sm:px-4">
          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <BatteryCharging className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
            <span>Pin thiết bị</span>
          </p>
          <p className="mt-1 text-xl font-mono-num font-bold text-slate-900 dark:text-slate-100">
            {liveBattery !== null ? `${liveBattery}%` : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {liveBattery !== null
              ? 'Đọc từ dịch vụ pin Bluetooth'
              : 'Hiển thị khi thiết bị hỗ trợ'}
          </p>
        </div>

        <div className="pt-3 sm:pt-0 sm:pl-4">
          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
            <span>Số lần đồng bộ lịch / phiên tập</span>
          </p>
          <p className="mt-1 text-xl font-mono-num font-bold text-teal-700 dark:text-teal-400">
            {effectiveConfig.totalSyncedSessions} lần
          </p>
          <p className="mt-0.5 text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
            {effectiveConfig.lastConnectedAt
              ? `Gần nhất: ${formatShortVietnameseDate(effectiveConfig.lastConnectedAt)}`
              : 'Chưa có lần đồng bộ nào'}
          </p>
        </div>
      </div>

      <div className="pt-4 space-y-4">
        <div className="flex flex-wrap items-center gap-2.5">
          {bleConnectedName ? (
            <>
              {!isTrackingSession ? (
                <Button variant="primary" size="md" onClick={handleStartLiveTracking}>
                  <Play className="w-4 h-4" />
                  <span>Bắt đầu theo dõi buổi tập</span>
                </Button>
              ) : (
                <Button
                  variant="danger"
                  size="md"
                  disabled={isSaving}
                  onClick={handleStopAndSaveSession}
                >
                  <Square className="w-4 h-4" />
                  <span>
                    Kết thúc & lưu phiên ({formatElapsedDuration(sessionElapsedSeconds)})
                  </span>
                </Button>
              )}

              <Button variant="secondary" size="md" onClick={handleDisconnectBle}>
                <BluetoothConnected className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span>Ngắt kết nối</span>
              </Button>
            </>
          ) : (
            <button
              type="button"
              disabled={isConnectingBle}
              onClick={handleConnectBle}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Bluetooth className="w-4 h-4" />
              <span>
                {isConnectingBle
                  ? 'Đang tìm đồng hồ Bluetooth...'
                  : 'Kết nối đồng hồ (Bluetooth BLE)'}
              </span>
            </button>
          )}

          <Button
            variant="primary"
            size="md"
            disabled={!plan || isSaving}
            onClick={handleDownloadIcsSchedule}
          >
            <CalendarPlus className="w-4 h-4" />
            <span>Đồng bộ lịch tập sang đồng hồ (.ics)</span>
          </Button>
        </div>

        {isTrackingSession && (
          <div className="rounded-xl bg-teal-50/70 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-teal-950 dark:text-teal-100">
            <div>
              <p className="font-semibold">Đang ghi nhận buổi tập trực tiếp từ {bleConnectedName}</p>
              <p className="text-teal-800 dark:text-teal-300 mt-0.5 font-mono-num">
                Thời gian: {formatElapsedDuration(sessionElapsedSeconds)}
                {sessionAvgBpm !== null ? ` · TB: ${sessionAvgBpm} BPM` : ''}
                {sessionMaxBpm !== null ? ` · Cao nhất: ${sessionMaxBpm} BPM` : ''}
              </p>
            </div>
          </div>
        )}

        {!bleSupported && (
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Trình duyệt hiện tại không bật Web Bluetooth API. Bạn vẫn có thể dùng nút{' '}
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Đồng bộ lịch tập sang đồng hồ (.ics)
            </span>{' '}
            để đưa toàn bộ 7 ngày tập vào Apple Watch, Galaxy Watch / Wear OS hoặc Garmin Calendar.
          </p>
        )}

        <form
          onSubmit={handleSaveSettings}
          className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="smartwatch-platform-select"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Loại đồng hồ / phương thức đồng bộ
              </label>
              <select
                id="smartwatch-platform-select"
                value={platform}
                onChange={(e) => setPlatform(e.target.value as SmartwatchPlatform)}
                className={CONTROL_INPUT_CLASS}
              >
                {SMARTWATCH_PLATFORMS.map((key) => (
                  <option key={key} value={key}>
                    {SMARTWATCH_PLATFORM_LABELS[key].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="smartwatch-device-name"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Tên thiết bị đồng hồ
              </label>
              <input
                id="smartwatch-device-name"
                type="text"
                maxLength={SMARTWATCH_DEVICE_NAME_MAX}
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                placeholder="Ví dụ: Garmin Forerunner 255 / Apple Watch"
                className={CONTROL_INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <label className="inline-flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none min-h-[36px]">
              <input
                type="checkbox"
                checked={autoSyncCalendar}
                onChange={(e) => setAutoSyncCalendar(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-teal-700 focus:ring-teal-600"
              />
              <span>
                Kèm nhắc nhở trước 15 phút trên cổ tay khi xuất lịch tập (giờ tập mặc định{' '}
                <span className="font-mono-num font-semibold">{reminderTime || '07:00'}</span>)
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="secondary" size="md" onClick={handleTestWristNotification}>
                <BellRing className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                <span>Gửi thử nhắc lên đồng hồ</span>
              </Button>
              <Button type="submit" variant="secondary" size="md" disabled={isSaving}>
                <Save className="w-3.5 h-3.5" />
                <span>{isSaving ? 'Đang lưu...' : 'Lưu thiết bị đồng hồ'}</span>
              </Button>
            </div>
          </div>
        </form>

        {statusMessage && (
          <AlertBanner
            tone={
              statusMessage.type === 'error'
                ? 'danger'
                : statusMessage.type === 'success'
                  ? 'success'
                  : 'info'
            }
          >
            {statusMessage.text}
          </AlertBanner>
        )}
      </div>
    </SurfaceCard>
  );
}

interface PersonalArchiveExportPanelProps {
  allDailyGoals: DailyGoalData[];
  planHistory: WorkoutPlanData[];
}

export function PersonalArchiveExportPanel({
  allDailyGoals,
  planHistory,
}: PersonalArchiveExportPanelProps) {
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const workoutEntries = useMemo(() => buildWorkoutHistoryEntries(planHistory), [planHistory]);

  const totalRecords = allDailyGoals.length + workoutEntries.length;

  const handleExportGoalsCsv = () => {
    const todayKey = getTodayDateKey();
    const filename = `ai-discipline-coach-muc-tieu-nho-${todayKey}.csv`;
    const csv = buildDailyGoalsCsv(allDailyGoals);
    downloadTextFile(csv, filename, 'text/csv;charset=utf-8');
    setExportNotice(
      `Đã tải xuống ${filename} (${allDailyGoals.length} bản ghi mục tiêu nhỏ, chuẩn UTF-8 hỗ trợ tiếng Việt trên Excel/Google Sheets).`
    );
  };

  const handleExportWorkoutsCsv = () => {
    const todayKey = getTodayDateKey();
    const filename = `ai-discipline-coach-nhat-ky-tap-luyen-${todayKey}.csv`;
    const csv = buildWorkoutHistoryCsv(workoutEntries);
    downloadTextFile(csv, filename, 'text/csv;charset=utf-8');
    setExportNotice(
      `Đã tải xuống ${filename} (${workoutEntries.length} ngày tập đã check-in, chuẩn UTF-8).`
    );
  };

  const handleExportCombinedCsv = () => {
    const todayKey = getTodayDateKey();
    const filename = `ai-discipline-coach-luu-tru-ca-nhan-${todayKey}.csv`;
    const csv = buildCombinedDisciplineCsv(allDailyGoals, workoutEntries);
    downloadTextFile(csv, filename, 'text/csv;charset=utf-8');
    setExportNotice(
      `Đã tải xuống ${filename} (tổng hợp ${allDailyGoals.length} mục tiêu nhỏ và ${workoutEntries.length} ngày tập đã check-in).`
    );
  };

  return (
    <SurfaceCard ariaLabel="Xuất dữ liệu lưu trữ cá nhân ra tệp CSV">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#1A2430] text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0 mt-0.5">
            <FileSpreadsheet className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Lưu trữ cá nhân · CSV UTF-8 (Excel / Google Sheets)
            </p>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Xuất dữ liệu mục tiêu nhỏ & nhật ký tập luyện
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-mono-num font-semibold text-teal-700 dark:text-teal-400">
            {allDailyGoals.length} mục tiêu nhỏ
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-num font-semibold text-slate-700 dark:text-slate-300">
            {workoutEntries.length} ngày tập đã check-in
          </span>
        </div>
      </div>

      <div className="pt-4 space-y-3">
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Tải về bản sao lưu cá nhân toàn bộ mục tiêu kỷ luật hằng ngày và lịch sử check-in tập luyện dưới định dạng CSV chuẩn UTF-8 để lưu trữ hoặc phân tích trên bảng tính.
        </p>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="primary"
            size="md"
            disabled={totalRecords === 0}
            onClick={handleExportCombinedCsv}
          >
            <Download className="w-4 h-4" />
            <span>Xuất CSV tổng hợp ({totalRecords})</span>
          </Button>

          <Button
            variant="secondary"
            size="md"
            disabled={allDailyGoals.length === 0}
            onClick={handleExportGoalsCsv}
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV mục tiêu nhỏ ({allDailyGoals.length})</span>
          </Button>

          <Button
            variant="secondary"
            size="md"
            disabled={workoutEntries.length === 0}
            onClick={handleExportWorkoutsCsv}
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV nhật ký tập luyện ({workoutEntries.length})</span>
          </Button>
        </div>

        {totalRecords === 0 && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Chưa có dữ liệu mục tiêu nhỏ hoặc ngày tập đã check-in để xuất. Hãy thêm mục tiêu hôm nay hoặc check-in một ngày tập trước.
          </p>
        )}

        {exportNotice && <AlertBanner tone="success">{exportNotice}</AlertBanner>}
      </div>
    </SurfaceCard>
  );
}
