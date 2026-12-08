import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Bell,
  CalendarDays,
  Compass,
  ExternalLink,
  FolderOpen,
  HardDrive,
  LogOut,
  Maximize2,
  Monitor,
  Moon,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Target,
  UserRound,
} from 'lucide-react';
import {
  clearDriveAccessToken,
  formatGoogleAuthError,
  initDriveAuth,
  signInWithGoogleDrive,
  signOutGoogleDrive,
} from './lib/firebase.ts';
import {
  createEmptyDriveVaultState,
  deleteDriveFile,
  ensureDriveWorkspaceFolders,
  listDriveProgressImages,
  loadDriveVaultState,
  saveDriveVaultState,
  savePlanMarkdownToDrive,
  uploadDriveProgressImage,
  type DriveProgressImage,
  type DriveVaultState,
  type DriveWorkspaceFolders,
} from './lib/googleDriveStorage.ts';
import { buildClientBaselinePlan } from './lib/localPlanGenerator.ts';
import { GEMINI_WEB_APP_URL } from './lib/personalGeminiBridge.ts';
import { useTheme } from './contexts/ThemeContext.tsx';
import {
  AlertBanner,
  AppBootstrapSkeleton,
  BottomSheet,
  Button,
  SegmentedControl,
} from './components/ui/DesignSystem.tsx';
import type { ThemeMode } from './lib/theme.ts';
import {
  getBrowserTimezone,
  getCurrentHHMM,
  getLocalMinuteKey,
  getNotificationPermission,
  requestBrowserNotificationPermission,
  sendBrowserWorkoutNotification,
  type BrowserNotificationPermission,
} from './lib/browserReminder.ts';
import { DEFAULT_REMINDER_SETTINGS, type ReminderSettings } from './lib/firestoreReminder.ts';
import { getCurrentMonthKey, getTodayDateKey, type DailyGoalData } from './lib/dailyGoal.ts';
import {
  DEFAULT_SMARTWATCH_CONNECTION,
  sanitizeSmartwatchConnection,
  type SmartwatchConnectionData,
} from './lib/smartwatch.ts';
import { AuthGate } from './components/AuthGate.tsx';
import { TodayTab } from './components/TodayTab.tsx';
import { ProfileTab } from './components/ProfileTab.tsx';
import { GoalTab } from './components/GoalTab.tsx';
import { PlanTab } from './components/PlanTab.tsx';
import { DriveVaultPanel } from './components/DriveVaultPanel.tsx';
import { PersonalGeminiBridge } from './components/PersonalGeminiBridge.tsx';
import { buildDefaultGoalForSprint2 } from './services/strategyEngineV2.ts';
import {
  CONSENT_POLICY_VERSION,
  evaluateSafetyProfile,
  type ConsentRecord,
  type GoalData,
  type ProfileData,
  type WorkoutPlanData,
} from './shared/types.ts';

type AppTab = 'today' | 'plan' | 'goal' | 'profile';

const HERO_IMAGE_PATH = '/src/assets/images/hero_running_dawn_1796129436442.jpg';
const LOCAL_VAULT_STORAGE_KEY = 'adc_zero_server_local_vault_v1';

const DEFAULT_PROFILE: ProfileData = {
  fullName: '',
  age: 26,
  weightKg: 65,
  heightCm: 170,
  fitnessLevel: 'beginner',
  daysPerWeek: 3,
  equipment: 'none',
  healthLimitations: [],
  healthNotes: '',
};

const DEFAULT_GOAL: GoalData = buildDefaultGoalForSprint2({
  sport: 'home_workout',
  goalType: 'weight_loss',
  durationWeeks: 8,
});

const DEFAULT_CONSENT: ConsentRecord = {
  policyVersion: CONSENT_POLICY_VERSION,
  aiHealthDataConsent: false,
  guardianConsentConfirmed: false,
  medicalClearanceAcknowledged: false,
};

function readLocalVaultState(): DriveVaultState {
  try {
    const raw = window.localStorage.getItem(LOCAL_VAULT_STORAGE_KEY);
    if (!raw) return createEmptyDriveVaultState();
    const parsed = JSON.parse(raw) as Partial<DriveVaultState>;
    const fallback = createEmptyDriveVaultState();
    return {
      schemaVersion: parsed.schemaVersion ?? fallback.schemaVersion,
      updatedAt: parsed.updatedAt ?? fallback.updatedAt,
      profile: parsed.profile ?? null,
      goal: parsed.goal ?? null,
      consent: parsed.consent ?? fallback.consent,
      plans: Array.isArray(parsed.plans) ? parsed.plans : [],
      dailyGoals: Array.isArray(parsed.dailyGoals) ? parsed.dailyGoals : [],
      reminder: parsed.reminder ?? null,
      smartwatchConnection: parsed.smartwatchConnection ?? null,
    };
  } catch {
    return createEmptyDriveVaultState();
  }
}

function writeLocalVaultState(state: DriveVaultState): DriveVaultState {
  const next: DriveVaultState = { ...state, updatedAt: new Date().toISOString() };
  try {
    window.localStorage.setItem(LOCAL_VAULT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore private browsing quota limits
  }
  return next;
}

interface FeedbackState {
  type: 'success' | 'error';
  message: string;
  actionHref?: string;
  actionLabel?: string;
}

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [driveAccessToken, setDriveAccessToken] = useState<string | null>(null);
  const [isLocalOnlyMode, setIsLocalOnlyMode] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [driveFolders, setDriveFolders] = useState<DriveWorkspaceFolders | null>(null);
  const [driveImages, setDriveImages] = useState<DriveProgressImage[]>([]);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isRefreshingVault, setIsRefreshingVault] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | undefined>(undefined);

  const { mode: themeMode, setMode: setThemeMode, isDark } = useTheme();
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [isTodayFocusMode, setIsTodayFocusMode] = useState(false);
  const [isQuickSheetOpen, setIsQuickSheetOpen] = useState(false);
  const [isBootstrapping, setIsBootstrapping] = useState(false);

  const [savedProfile, setSavedProfile] = useState<ProfileData | null>(null);
  const [profileForm, setProfileForm] = useState<ProfileData>(DEFAULT_PROFILE);

  const [savedGoal, setSavedGoal] = useState<GoalData | null>(null);
  const [goalForm, setGoalForm] = useState<GoalData>(DEFAULT_GOAL);
  const [revisionReason, setRevisionReason] = useState<string>('');

  const [latestPlan, setLatestPlan] = useState<WorkoutPlanData | null>(null);
  const [planHistory, setPlanHistory] = useState<WorkoutPlanData[]>([]);
  const [consent, setConsent] = useState<ConsentRecord>(DEFAULT_CONSENT);
  const [isSavingConsent, setIsSavingConsent] = useState(false);

  const [dailyGoal, setDailyGoal] = useState<DailyGoalData | null>(null);
  const [monthlyDailyGoals, setMonthlyDailyGoals] = useState<DailyGoalData[]>([]);
  const [allDailyGoals, setAllDailyGoals] = useState<DailyGoalData[]>([]);
  const [smartwatchConnection, setSmartwatchConnection] =
    useState<SmartwatchConnectionData | null>(null);
  const [isSavingSmartwatch, setIsSavingSmartwatch] = useState(false);
  const [isSavingDailyGoal, setIsSavingDailyGoal] = useState(false);
  const [isTogglingDailyGoal, setIsTogglingDailyGoal] = useState(false);

  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSavingGoal, setIsSavingGoal] = useState(false);
  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false);
  const [togglingDayIndex, setTogglingDayIndex] = useState<number | null>(null);

  const [savedReminder, setSavedReminder] = useState<ReminderSettings | null>(null);
  const [reminderForm, setReminderForm] = useState<ReminderSettings>(() => ({
    ...DEFAULT_REMINDER_SETTINGS,
    timezone: getBrowserTimezone(),
  }));
  const [isSavingReminder, setIsSavingReminder] = useState(false);
  const [notificationPermission, setNotificationPermission] =
    useState<BrowserNotificationPermission>(() => getNotificationPermission());
  const [activeReminderBanner, setActiveReminderBanner] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const driveVaultSectionRef = useRef<HTMLDivElement | null>(null);

  const isDriveConnected = Boolean(driveAccessToken && driveFolders);
  const activeUid = firebaseUser?.uid ?? (isLocalOnlyMode ? 'local-device' : '');

  const applyVaultStateToUi = useCallback(
    (data: DriveVaultState, fallbackDisplayName?: string | null) => {
      if (data.profile) {
        setSavedProfile(data.profile);
        setProfileForm(data.profile);
      } else {
        setSavedProfile(null);
        setProfileForm({
          ...DEFAULT_PROFILE,
          fullName: fallbackDisplayName || '',
        });
      }

      if (data.goal) {
        setSavedGoal(data.goal);
        setGoalForm(data.goal);
      } else {
        setSavedGoal(null);
        setGoalForm(DEFAULT_GOAL);
      }

      setConsent(data.consent ?? DEFAULT_CONSENT);
      setSmartwatchConnection(data.smartwatchConnection ?? null);

      const sortedPlans = [...(data.plans ?? [])].sort((a, b) =>
        (b.createdAt || '').localeCompare(a.createdAt || '')
      );
      setPlanHistory(sortedPlans);
      setLatestPlan(sortedPlans[0] ?? null);

      const todayKey = getTodayDateKey();
      const monthPrefix = getCurrentMonthKey(new Date());
      const allGoals = [...(data.dailyGoals ?? [])].sort((a, b) =>
        b.dateKey.localeCompare(a.dateKey)
      );
      setAllDailyGoals(allGoals);
      setMonthlyDailyGoals(
        allGoals
          .filter((g) => g.dateKey.startsWith(monthPrefix))
          .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
      );
      setDailyGoal(allGoals.find((g) => g.dateKey === todayKey) ?? null);

      if (data.reminder) {
        setSavedReminder(data.reminder);
        setReminderForm(data.reminder);
      } else {
        setSavedReminder(null);
        setReminderForm({
          ...DEFAULT_REMINDER_SETTINGS,
          timezone: getBrowserTimezone(),
        });
      }

      setLastSyncedAt(data.updatedAt);

      if (sortedPlans.length > 0) {
        setActiveTab('today');
      } else if (data.profile) {
        setActiveTab('goal');
      } else {
        setActiveTab('profile');
      }
    },
    []
  );

  const buildCurrentVaultSnapshot = useCallback(
    (overrides: Partial<DriveVaultState> = {}): DriveVaultState => ({
      schemaVersion: '2026-drive-v1',
      updatedAt: new Date().toISOString(),
      profile: overrides.profile !== undefined ? overrides.profile : savedProfile,
      goal: overrides.goal !== undefined ? overrides.goal : savedGoal,
      consent: overrides.consent !== undefined ? overrides.consent : consent,
      plans: overrides.plans !== undefined ? overrides.plans : planHistory,
      dailyGoals: overrides.dailyGoals !== undefined ? overrides.dailyGoals : allDailyGoals,
      reminder: overrides.reminder !== undefined ? overrides.reminder : savedReminder,
      smartwatchConnection:
        overrides.smartwatchConnection !== undefined
          ? overrides.smartwatchConnection
          : smartwatchConnection,
    }),
    [
      savedProfile,
      savedGoal,
      consent,
      planHistory,
      allDailyGoals,
      savedReminder,
      smartwatchConnection,
    ]
  );

  const persistVault = useCallback(
    async (nextState: DriveVaultState): Promise<DriveVaultState> => {
      if (driveAccessToken && driveFolders) {
        const saved = await saveDriveVaultState(
          driveAccessToken,
          driveFolders.plansFolderId,
          nextState
        );
        setLastSyncedAt(saved.updatedAt);
        return saved;
      }
      const savedLocal = writeLocalVaultState(nextState);
      setLastSyncedAt(savedLocal.updatedAt);
      return savedLocal;
    },
    [driveAccessToken, driveFolders]
  );

  const bootstrapFromGoogleDrive = useCallback(
    async (user: User, accessToken: string) => {
      setIsBootstrapping(true);
      setFeedback(null);
      try {
        const folders = await ensureDriveWorkspaceFolders(accessToken);
        setDriveFolders(folders);

        const [vaultState, images] = await Promise.all([
          loadDriveVaultState(accessToken, folders.plansFolderId),
          listDriveProgressImages(accessToken, folders.imagesFolderId),
        ]);

        setDriveImages(images);
        applyVaultStateToUi(vaultState, user.displayName);
        setFeedback({
          type: 'success',
          message:
            'Đã tự động tạo & liên kết thư mục lưu trữ Kế hoạch và Hình ảnh trên Google Drive của bạn (ứng dụng không lưu dữ liệu khách hàng).',
          actionHref: folders.rootFolderUrl,
          actionLabel: 'Mở thư mục Drive ngay',
        });
      } catch (error) {
        setFeedback({
          type: 'error',
          message:
            error instanceof Error
              ? error.message
              : 'Không thể khởi tạo thư mục Google Drive. Vui lòng thử kết nối lại.',
        });
      } finally {
        setIsBootstrapping(false);
      }
    },
    [applyVaultStateToUi]
  );

  useEffect(() => {
    const unsubscribe = initDriveAuth({
      onAuthReady: ({ user, accessToken }) => {
        setFirebaseUser(user);
        setDriveAccessToken(accessToken);
        setAuthReady(true);
        setNotificationPermission(getNotificationPermission());

        if (user && accessToken) {
          setIsLocalOnlyMode(false);
          void bootstrapFromGoogleDrive(user, accessToken);
        } else if (!user) {
          setDriveFolders(null);
          setDriveImages([]);
        }
      },
    });
    return () => unsubscribe();
  }, [bootstrapFromGoogleDrive]);

  useEffect(() => {
    if (!activeUid || !savedReminder?.reminderEnabled) {
      return;
    }

    const checkAndNotify = () => {
      const now = new Date();
      if (getCurrentHHMM(now) !== savedReminder.reminderTime) {
        return;
      }
      const minuteKey = getLocalMinuteKey(now);
      const storageKey = `adc_reminder_sent_${activeUid}`;
      try {
        if (window.localStorage.getItem(storageKey) === minuteKey) {
          return;
        }
        window.localStorage.setItem(storageKey, minuteKey);
      } catch {
        // Ignore storage restrictions
      }

      const title = 'AI Discipline Coach — Đã đến giờ tập luyện!';
      const body = `Lịch nhắc hàng ngày lúc ${savedReminder.reminderTime}. Hãy mở tab Hôm nay để hoàn thành buổi tập.`;
      sendBrowserWorkoutNotification(title, body);
      setActiveReminderBanner(
        `Đã đến giờ tập luyện (${savedReminder.reminderTime})! Hãy kiểm tra nhiệm vụ hôm nay và check-in sau buổi tập.`
      );
    };

    checkAndNotify();
    const timerId = window.setInterval(checkAndNotify, 15_000);
    return () => window.clearInterval(timerId);
  }, [activeUid, savedReminder]);

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    setFeedback(null);
    try {
      const { user, accessToken } = await signInWithGoogleDrive();
      setFirebaseUser(user);
      setDriveAccessToken(accessToken);
      setIsLocalOnlyMode(false);
      await bootstrapFromGoogleDrive(user, accessToken);
    } catch (error) {
      const formatted = formatGoogleAuthError(error);
      setAuthError(formatted);
      setFeedback({ type: 'error', message: formatted });
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleContinueLocal = () => {
    setAuthError(null);
    setIsLocalOnlyMode(true);
    const localState = readLocalVaultState();
    applyVaultStateToUi(localState, null);
    setFeedback({
      type: 'success',
      message:
        'Đang sử dụng Chế độ Cục bộ trên trình duyệt (0 byte gửi lên máy chủ app). Bạn có thể kết nối Google Drive bất cứ lúc nào ở mục Hồ sơ.',
    });
  };

  const handleSignOut = async () => {
    clearDriveAccessToken();
    setDriveAccessToken(null);
    setDriveFolders(null);
    setDriveImages([]);
    setIsLocalOnlyMode(false);
    setFeedback(null);
    setConsent(DEFAULT_CONSENT);
    setSavedProfile(null);
    setSavedGoal(null);
    setLatestPlan(null);
    setPlanHistory([]);
    setDailyGoal(null);
    setMonthlyDailyGoals([]);
    setAllDailyGoals([]);
    setActiveTab('profile');
    try {
      await signOutGoogleDrive();
    } catch {
      // Already cleared local session
    }
  };

  const handleRefreshDriveVault = async () => {
    if (!driveAccessToken || !driveFolders) return;
    setIsRefreshingVault(true);
    setFeedback(null);
    try {
      const [vaultState, images] = await Promise.all([
        loadDriveVaultState(driveAccessToken, driveFolders.plansFolderId),
        listDriveProgressImages(driveAccessToken, driveFolders.imagesFolderId),
      ]);
      setDriveImages(images);
      applyVaultStateToUi(vaultState, firebaseUser?.displayName);
      setFeedback({
        type: 'success',
        message: 'Đã đồng bộ dữ liệu và hình ảnh mới nhất từ Google Drive của bạn.',
        actionHref: driveFolders.rootFolderUrl,
        actionLabel: 'Mở thư mục Drive',
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message:
          error instanceof Error ? error.message : 'Không thể làm mới kho Google Drive.',
      });
    } finally {
      setIsRefreshingVault(false);
    }
  };

  const handleUploadDriveImage = async (file: File) => {
    if (!driveAccessToken || !driveFolders) {
      setFeedback({
        type: 'error',
        message: 'Vui lòng kết nối Google Drive trước khi tải ảnh tiến độ lên thư mục riêng.',
      });
      return;
    }
    setIsUploadingImage(true);
    setFeedback(null);
    try {
      const uploaded = await uploadDriveProgressImage(
        driveAccessToken,
        driveFolders.imagesFolderId,
        file
      );
      setDriveImages((prev) => [uploaded, ...prev]);
      setFeedback({
        type: 'success',
        message: `Đã lưu ảnh "${uploaded.name}" thẳng vào thư mục Hinh anh tien do trên Google Drive của bạn.`,
        actionHref: driveFolders.imagesFolderUrl,
        actionLabel: 'Mở thư mục Hình ảnh',
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message:
          error instanceof Error ? error.message : 'Không thể tải ảnh lên Google Drive.',
      });
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleDeleteDriveImage = async (image: DriveProgressImage) => {
    if (!driveAccessToken) return;
    setFeedback(null);
    try {
      await deleteDriveFile(driveAccessToken, image.id);
      setDriveImages((prev) => prev.filter((item) => item.id !== image.id));
      setFeedback({
        type: 'success',
        message: `Đã xóa ảnh "${image.name}" khỏi Google Drive của bạn.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message:
          error instanceof Error ? error.message : 'Không thể xóa ảnh trên Google Drive.',
      });
    }
  };

  const hasUnsavedProfile = useMemo(() => {
    if (!savedProfile) return true;
    return (
      savedProfile.fullName !== profileForm.fullName ||
      savedProfile.age !== profileForm.age ||
      savedProfile.weightKg !== profileForm.weightKg ||
      savedProfile.heightCm !== profileForm.heightCm ||
      savedProfile.fitnessLevel !== profileForm.fitnessLevel ||
      savedProfile.daysPerWeek !== profileForm.daysPerWeek ||
      savedProfile.equipment !== profileForm.equipment ||
      savedProfile.healthNotes !== profileForm.healthNotes ||
      JSON.stringify(savedProfile.healthLimitations) !==
        JSON.stringify(profileForm.healthLimitations)
    );
  }, [savedProfile, profileForm]);

  const hasUnsavedGoal = useMemo(() => {
    if (!savedGoal) return true;
    return (
      savedGoal.sport !== goalForm.sport ||
      savedGoal.goalType !== goalForm.goalType ||
      savedGoal.durationWeeks !== goalForm.durationWeeks ||
      JSON.stringify(savedGoal.sports ?? [savedGoal.sport]) !==
        JSON.stringify(goalForm.sports ?? [goalForm.sport]) ||
      JSON.stringify(savedGoal.measurableGoal ?? null) !==
        JSON.stringify(goalForm.measurableGoal ?? null) ||
      JSON.stringify(savedGoal.schedulePreferences ?? null) !==
        JSON.stringify(goalForm.schedulePreferences ?? null)
    );
  }, [savedGoal, goalForm]);

  const hasUnsavedReminder = useMemo(() => {
    if (!savedReminder) return true;
    return (
      savedReminder.reminderEnabled !== reminderForm.reminderEnabled ||
      savedReminder.reminderTime !== reminderForm.reminderTime ||
      savedReminder.timezone !== reminderForm.timezone
    );
  }, [savedReminder, reminderForm]);

  const handleRequestNotificationPermission = async () => {
    const perm = await requestBrowserNotificationPermission();
    setNotificationPermission(perm);
    if (perm === 'granted') {
      setFeedback({
        type: 'success',
        message: 'Đã cấp quyền thông báo trình duyệt cho nhắc nhở hàng ngày.',
      });
    } else if (perm === 'denied') {
      setFeedback({
        type: 'error',
        message:
          'Trình duyệt đã từ chối quyền thông báo. Hệ thống sẽ vẫn nhắc trực tiếp trên trang khi mở.',
      });
    }
  };

  const handleSaveReminder = async () => {
    setIsSavingReminder(true);
    setFeedback(null);
    try {
      let currentPerm = getNotificationPermission();
      if (reminderForm.reminderEnabled && currentPerm === 'default') {
        currentPerm = await requestBrowserNotificationPermission();
        setNotificationPermission(currentPerm);
      }

      const nextReminder: ReminderSettings = {
        ...reminderForm,
        timezone: reminderForm.timezone || getBrowserTimezone(),
        updatedAt: new Date().toISOString(),
      };
      await persistVault(buildCurrentVaultSnapshot({ reminder: nextReminder }));
      setSavedReminder(nextReminder);
      setReminderForm(nextReminder);
      setFeedback({
        type: 'success',
        message: isDriveConnected
          ? `Đã lưu giờ nhắc (${nextReminder.reminderTime}) vào Google Drive của bạn.`
          : `Đã lưu giờ nhắc (${nextReminder.reminderTime}) trên trình duyệt của bạn.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message:
          error instanceof Error ? error.message : 'Không thể lưu cài đặt nhắc nhở.',
      });
    } finally {
      setIsSavingReminder(false);
    }
  };

  const handleTestReminder = () => {
    const title = 'AI Discipline Coach — Thông báo thử nghiệm';
    const body = `Nhắc nhở hàng ngày được đặt lúc ${reminderForm.reminderTime}. Kỷ luật tạo nên kết quả!`;
    const sentNative = sendBrowserWorkoutNotification(title, body);
    setActiveReminderBanner(
      sentNative
        ? `Đã gửi thông báo trình duyệt thử nghiệm cho khung giờ ${reminderForm.reminderTime}.`
        : `Nhắc nhở thử nghiệm (${reminderForm.reminderTime}): Đã đến giờ tập luyện!`
    );
  };

  const saveProfileInternal = async (): Promise<ProfileData | null> => {
    setIsSavingProfile(true);
    setFeedback(null);
    try {
      const nextProfile: ProfileData = {
        ...profileForm,
        updatedAt: new Date().toISOString(),
      };
      await persistVault(buildCurrentVaultSnapshot({ profile: nextProfile }));
      setSavedProfile(nextProfile);
      setProfileForm(nextProfile);
      setFeedback({
        type: 'success',
        message: isDriveConnected
          ? 'Đã lưu hồ sơ người dùng trực tiếp vào Google Drive của bạn.'
          : 'Đã lưu hồ sơ người dùng cục bộ trên thiết bị.',
        actionHref: driveFolders?.plansFolderUrl,
        actionLabel: driveFolders ? 'Mở thư mục Drive' : undefined,
      });
      return nextProfile;
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Không thể lưu hồ sơ.',
      });
      return null;
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleSaveAndContinueProfile = async () => {
    const saved = await saveProfileInternal();
    if (saved) {
      setActiveTab('goal');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const saveGoalInternal = async (): Promise<GoalData | null> => {
    setIsSavingGoal(true);
    setFeedback(null);
    try {
      const nextGoal: GoalData = {
        ...goalForm,
        updatedAt: new Date().toISOString(),
      };
      await persistVault(buildCurrentVaultSnapshot({ goal: nextGoal }));
      setSavedGoal(nextGoal);
      setGoalForm(nextGoal);
      setFeedback({
        type: 'success',
        message: isDriveConnected
          ? 'Đã lưu mục tiêu tập luyện vào Google Drive của bạn.'
          : 'Đã lưu mục tiêu tập luyện cục bộ trên thiết bị.',
      });
      return nextGoal;
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Không thể lưu mục tiêu.',
      });
      return null;
    } finally {
      setIsSavingGoal(false);
    }
  };

  const handleUpdateConsent = async (patch: Partial<ConsentRecord>) => {
    const next: ConsentRecord = {
      ...consent,
      ...patch,
      policyVersion: CONSENT_POLICY_VERSION,
      updatedAt: new Date().toISOString(),
    };
    setConsent(next);
    setIsSavingConsent(true);
    try {
      await persistVault(buildCurrentVaultSnapshot({ consent: next }));
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Không thể lưu trạng thái đồng ý.',
      });
    } finally {
      setIsSavingConsent(false);
    }
  };

  const isConsentCompleteForProfile = useMemo(() => {
    if (!consent.aiHealthDataConsent) return false;
    if (!savedProfile) return false;
    const safety = evaluateSafetyProfile({
      age: savedProfile.age,
      weightKg: savedProfile.weightKg,
      heightCm: savedProfile.heightCm,
      fitnessLevel: savedProfile.fitnessLevel,
      daysPerWeek: savedProfile.daysPerWeek,
      healthLimitations: savedProfile.healthLimitations,
      healthNotes: savedProfile.healthNotes,
    });
    if (safety.isMinor && !consent.guardianConsentConfirmed) return false;
    if (safety.requiresMedicalClearance && !consent.medicalClearanceAcknowledged) return false;
    return true;
  }, [consent, savedProfile]);

  const persistNewPlan = async (
    newPlan: WorkoutPlanData,
    successHeadline: string
  ) => {
    const nextPlans = [newPlan, ...planHistory.filter((p) => p.id !== newPlan.id)];
    await persistVault(buildCurrentVaultSnapshot({ plans: nextPlans }));

    let markdownLink: string | undefined = driveFolders?.plansFolderUrl;
    if (driveAccessToken && driveFolders) {
      const mdSaved = await savePlanMarkdownToDrive(
        driveAccessToken,
        driveFolders.plansFolderId,
        newPlan
      );
      markdownLink = driveFolders.plansFolderUrl || mdSaved.webViewLink;
    }

    setLatestPlan(newPlan);
    setPlanHistory(nextPlans);
    setRevisionReason('');
    setActiveTab('today');
    setFeedback({
      type: 'success',
      message: successHeadline,
      actionHref: markdownLink,
      actionLabel: driveFolders ? 'Mở thư mục Kế hoạch trên Drive' : undefined,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGeneratePlan = async () => {
    if (!consent.aiHealthDataConsent) {
      setFeedback({
        type: 'error',
        message:
          'Vui lòng đánh dấu đồng ý chia sẻ thông tin sức khỏe đã tối giản ở tab Mục tiêu.',
      });
      setActiveTab('goal');
      return;
    }
    setIsGeneratingPlan(true);
    setFeedback(null);
    try {
      let currentProfile = savedProfile;
      if (hasUnsavedProfile && profileForm.fullName.trim()) {
        currentProfile = await saveProfileInternal();
        if (!currentProfile) return;
      }
      if (!currentProfile) {
        setFeedback({
          type: 'error',
          message: 'Vui lòng hoàn thành và lưu Hồ sơ người dùng trước khi tạo lịch tập.',
        });
        setActiveTab('profile');
        return;
      }

      const safety = evaluateSafetyProfile({
        age: currentProfile.age,
        weightKg: currentProfile.weightKg,
        heightCm: currentProfile.heightCm,
        fitnessLevel: currentProfile.fitnessLevel,
        daysPerWeek: currentProfile.daysPerWeek,
        healthLimitations: currentProfile.healthLimitations,
        healthNotes: currentProfile.healthNotes,
      });
      if (safety.isMinor && !consent.guardianConsentConfirmed) {
        setFeedback({
          type: 'error',
          message:
            'Người dùng dưới 18 tuổi cần xác nhận có sự đồng ý và giám sát của phụ huynh / người giám hộ ở tab Mục tiêu.',
        });
        setActiveTab('goal');
        return;
      }
      if (safety.requiresMedicalClearance && !consent.medicalClearanceAcknowledged) {
        setFeedback({
          type: 'error',
          message:
            'Hồ sơ có yếu tố sức khỏe cần đánh giá chuyên môn. Vui lòng xác nhận khuyến nghị tham khảo ý kiến bác sĩ ở tab Mục tiêu.',
        });
        setActiveTab('goal');
        return;
      }

      let currentGoal = savedGoal;
      if (hasUnsavedGoal || !currentGoal) {
        currentGoal = await saveGoalInternal();
        if (!currentGoal) return;
      }

      const nextVersionNumber = planHistory.length + 1;
      const parentPlanId = latestPlan?.id ?? null;
      const effectiveRevisionReason =
        revisionReason.trim() ||
        (nextVersionNumber === 1
          ? 'Khởi tạo chiến lược kỷ luật đầu tiên'
          : `Cập nhật chiến lược phiên bản v${nextVersionNumber}`);

      // Build strategy 100% client-side (zero user data sent to any app server database)
      const generatedPlan = buildClientBaselinePlan(currentProfile, currentGoal, {
        versionNumber: nextVersionNumber,
        parentPlanId,
        revisionReason: effectiveRevisionReason,
      });

      await persistNewPlan(
        generatedPlan,
        isDriveConnected
          ? `Đã tạo chiến lược v${nextVersionNumber} và lưu trực tiếp vào thư mục Kế hoạch trên Google Drive của bạn.`
          : `Đã tạo chiến lược v${nextVersionNumber} cục bộ trên thiết bị.`
      );
    } catch (error) {
      setFeedback({
        type: 'error',
        message:
          error instanceof Error ? error.message : 'Không thể tạo chiến lược tập luyện.',
      });
    } finally {
      setIsGeneratingPlan(false);
    }
  };

  const handleImportPersonalGeminiPlan = async (importedPlan: WorkoutPlanData) => {
    setFeedback(null);
    try {
      await persistNewPlan(
        importedPlan,
        isDriveConnected
          ? `Đã kiểm định an toàn và lưu chiến lược v${importedPlan.versionNumber ?? 1} từ gemini.google.com vào Google Drive của bạn.`
          : `Đã kiểm định an toàn và nhập chiến lược v${importedPlan.versionNumber ?? 1} từ gemini.google.com.`
      );
    } catch (error) {
      setFeedback({
        type: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'Không thể lưu chiến lược nhập từ Gemini.',
      });
    }
  };

  const handleToggleDayComplete = async (planId: number, dayIndex: number) => {
    const targetPlan =
      (latestPlan && latestPlan.id === planId ? latestPlan : null) ??
      planHistory.find((p) => p.id === planId) ??
      null;
    if (!targetPlan) return;
    setTogglingDayIndex(dayIndex);
    setFeedback(null);
    try {
      const exists = targetPlan.completedDays.includes(dayIndex);
      const nextCompleted = exists
        ? targetPlan.completedDays.filter((d) => d !== dayIndex)
        : [...targetPlan.completedDays, dayIndex].sort((a, b) => a - b);
      const updated: WorkoutPlanData = { ...targetPlan, completedDays: nextCompleted };
      const nextPlans = planHistory.map((p) => (p.id === updated.id ? updated : p));

      await persistVault(buildCurrentVaultSnapshot({ plans: nextPlans }));
      if (latestPlan?.id === updated.id) {
        setLatestPlan(updated);
      }
      setPlanHistory(nextPlans);
    } catch (error) {
      setFeedback({
        type: 'error',
        message:
          error instanceof Error ? error.message : 'Không thể cập nhật tiến độ buổi tập.',
      });
    } finally {
      setTogglingDayIndex(null);
    }
  };

  const handleSaveDailyGoal = async (title: string): Promise<boolean> => {
    setIsSavingDailyGoal(true);
    setFeedback(null);
    try {
      const todayKey = getTodayDateKey();
      const preserveCompleted =
        dailyGoal && dailyGoal.dateKey === todayKey && dailyGoal.title === title
          ? dailyGoal.completed
          : false;
      const saved: DailyGoalData = {
        dateKey: todayKey,
        title,
        completed: preserveCompleted,
        updatedAt: new Date().toISOString(),
      };
      const nextAll = [
        ...allDailyGoals.filter((g) => g.dateKey !== saved.dateKey),
        saved,
      ].sort((a, b) => b.dateKey.localeCompare(a.dateKey));

      await persistVault(buildCurrentVaultSnapshot({ dailyGoals: nextAll }));

      const monthPrefix = getCurrentMonthKey(new Date());
      setDailyGoal(saved);
      setAllDailyGoals(nextAll);
      setMonthlyDailyGoals(
        nextAll
          .filter((g) => g.dateKey.startsWith(monthPrefix))
          .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
      );
      setFeedback({
        type: 'success',
        message: isDriveConnected
          ? 'Đã lưu mục tiêu nhỏ hôm nay vào Google Drive của bạn.'
          : 'Đã lưu mục tiêu nhỏ hôm nay cục bộ trên thiết bị.',
      });
      return true;
    } catch (error) {
      setFeedback({
        type: 'error',
        message:
          error instanceof Error ? error.message : 'Không thể lưu mục tiêu hôm nay.',
      });
      return false;
    } finally {
      setIsSavingDailyGoal(false);
    }
  };

  const handleToggleDailyGoal = async () => {
    if (!dailyGoal) return;
    setIsTogglingDailyGoal(true);
    setFeedback(null);
    try {
      const updated: DailyGoalData = {
        ...dailyGoal,
        completed: !dailyGoal.completed,
        updatedAt: new Date().toISOString(),
      };
      const nextAll = [
        ...allDailyGoals.filter((g) => g.dateKey !== updated.dateKey),
        updated,
      ].sort((a, b) => b.dateKey.localeCompare(a.dateKey));

      await persistVault(buildCurrentVaultSnapshot({ dailyGoals: nextAll }));

      const monthPrefix = getCurrentMonthKey(new Date());
      setDailyGoal(updated);
      setAllDailyGoals(nextAll);
      setMonthlyDailyGoals(
        nextAll
          .filter((g) => g.dateKey.startsWith(monthPrefix))
          .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
      );
      setFeedback({
        type: 'success',
        message: updated.completed
          ? 'Tuyệt vời! Bạn đã hoàn thành mục tiêu nhỏ hôm nay.'
          : 'Đã chuyển mục tiêu hôm nay về trạng thái đang thực hiện.',
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'Không thể cập nhật trạng thái mục tiêu hôm nay.',
      });
    } finally {
      setIsTogglingDailyGoal(false);
    }
  };

  const handleSaveSmartwatchConnection = async (
    input: Partial<SmartwatchConnectionData>
  ): Promise<boolean> => {
    setIsSavingSmartwatch(true);
    try {
      const nextConnection: SmartwatchConnectionData = {
        ...sanitizeSmartwatchConnection({
          ...(smartwatchConnection ?? DEFAULT_SMARTWATCH_CONNECTION),
          ...input,
        }),
        updatedAt: new Date().toISOString(),
      };
      await persistVault(
        buildCurrentVaultSnapshot({ smartwatchConnection: nextConnection })
      );
      setSmartwatchConnection(nextConnection);
      return true;
    } catch (error) {
      setFeedback({
        type: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'Không thể lưu cấu hình đồng hồ thông minh.',
      });
      return false;
    } finally {
      setIsSavingSmartwatch(false);
    }
  };

  const isSessionEntered = isLocalOnlyMode || Boolean(firebaseUser && driveAccessToken);

  const isFocusModeActive =
    isTodayFocusMode &&
    activeTab === 'today' &&
    isSessionEntered &&
    Boolean(latestPlan) &&
    !isBootstrapping;

  useEffect(() => {
    if (activeTab !== 'today' || !latestPlan || !isSessionEntered) {
      setIsTodayFocusMode(false);
    }
  }, [activeTab, latestPlan, isSessionEntered]);

  useEffect(() => {
    if (!isFocusModeActive) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsTodayFocusMode(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFocusModeActive]);

  const handleJumpToDriveVault = () => {
    setActiveTab('profile');
    window.setTimeout(() => {
      driveVaultSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F7F8] dark:bg-[#0B1117] text-slate-900 dark:text-slate-100 flex items-center justify-center px-4">
        <div className="text-sm text-slate-600 dark:text-slate-400 font-medium">
          Đang khởi tạo ứng dụng...
        </div>
      </div>
    );
  }

  if (!isSessionEntered) {
    return (
      <AuthGate
        heroImageUrl={HERO_IMAGE_PATH}
        onSignIn={handleSignIn}
        onContinueLocal={handleContinueLocal}
        isSigningIn={isSigningIn}
        errorMessage={authError}
      />
    );
  }

  return (
    <div
      className={`min-h-screen bg-[#F6F7F8] dark:bg-[#0B1117] text-slate-900 dark:text-slate-100 transition-colors duration-200 ${
        isFocusModeActive ? 'pb-28' : 'pb-24'
      }`}
    >
      {!isFocusModeActive && (
        <header className="sticky top-0 z-30 h-14 bg-white/90 dark:bg-[#0F1720]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 transition-colors duration-200">
          <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
              AI Discipline Coach
            </span>

            <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
              <button
                type="button"
                onClick={() => setActiveTab('today')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'today'
                    ? 'border-teal-700 dark:border-teal-400 text-teal-800 dark:text-teal-300 font-semibold'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('plan')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'plan'
                    ? 'border-teal-700 dark:border-teal-400 text-teal-800 dark:text-teal-300 font-semibold'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Lịch & Chiến lược
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('goal')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'goal'
                    ? 'border-teal-700 dark:border-teal-400 text-teal-800 dark:text-teal-300 font-semibold'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Mục tiêu & Gemini
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'profile'
                    ? 'border-teal-700 dark:border-teal-400 text-teal-800 dark:text-teal-300 font-semibold'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Hồ sơ & Drive
              </button>
            </nav>

            <button
              type="button"
              onClick={() => setIsQuickSheetOpen(true)}
              aria-label="Mở bảng cài đặt hiển thị, Google Drive và tài khoản"
              className="min-h-[44px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#121A23] hover:bg-slate-50 dark:hover:bg-[#1A2430] text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400"
            >
              {isDark ? (
                <Moon className="w-3.5 h-3.5 text-teal-400" />
              ) : (
                <SlidersHorizontal className="w-3.5 h-3.5 text-teal-700" />
              )}
              <span>Tùy chọn</span>
            </button>
          </div>
        </header>
      )}

      <main
        className={`max-w-6xl mx-auto px-4 sm:px-6 pb-6 space-y-5 ${
          isFocusModeActive ? 'pt-0' : 'pt-5'
        }`}
      >
        {!isFocusModeActive && activeReminderBanner && (
          <AlertBanner
            tone="success"
            onDismiss={() => setActiveReminderBanner(null)}
          >
            <div className="flex items-center gap-2">
              <Bell className="w-3.5 h-3.5 shrink-0" />
              <span>{activeReminderBanner}</span>
            </div>
          </AlertBanner>
        )}

        {feedback && (
          <AlertBanner
            tone={feedback.type === 'error' ? 'danger' : 'success'}
            onDismiss={() => setFeedback(null)}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <span>{feedback.message}</span>
              {feedback.actionHref && feedback.actionLabel && (
                <a
                  href={feedback.actionHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold underline underline-offset-2 whitespace-nowrap shrink-0"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>{feedback.actionLabel}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </AlertBanner>
        )}

        {isBootstrapping ? (
          <AppBootstrapSkeleton />
        ) : (
          <>
            {activeTab === 'today' && (
              <TodayTab
                uid={activeUid}
                plan={latestPlan}
                planHistory={planHistory}
                profile={savedProfile}
                goal={savedGoal}
                aiConsent={isConsentCompleteForProfile}
                isGenerating={isGeneratingPlan}
                togglingDayIndex={togglingDayIndex}
                dailyGoal={dailyGoal}
                monthlyDailyGoals={monthlyDailyGoals}
                allDailyGoals={allDailyGoals}
                isSavingDailyGoal={isSavingDailyGoal}
                isTogglingDailyGoal={isTogglingDailyGoal}
                onSaveDailyGoal={handleSaveDailyGoal}
                onToggleDailyGoal={handleToggleDailyGoal}
                onGeneratePlan={handleGeneratePlan}
                onToggleDayComplete={handleToggleDayComplete}
                onGoToPlan={() => setActiveTab('plan')}
                onGoToGoal={() => setActiveTab('goal')}
                onGoToProfile={() => setActiveTab('profile')}
                isFocusMode={isFocusModeActive}
                onToggleFocusMode={() => setIsTodayFocusMode((prev) => !prev)}
                driveFolders={driveFolders}
                isDriveConnected={isDriveConnected}
                driveImagesCount={driveImages.length}
                onOpenDriveVault={handleJumpToDriveVault}
                smartwatchConnection={smartwatchConnection}
                isSavingSmartwatch={isSavingSmartwatch}
                reminderTime={savedReminder?.reminderTime ?? reminderForm.reminderTime}
                onSaveSmartwatchConnection={handleSaveSmartwatchConnection}
                notificationPermission={notificationPermission}
                onRequestNotificationPermission={handleRequestNotificationPermission}
              />
            )}

            {activeTab === 'profile' && (
              <div className="space-y-5">
                <div ref={driveVaultSectionRef}>
                  <DriveVaultPanel
                    isDriveConnected={isDriveConnected}
                    isLocalOnlyMode={isLocalOnlyMode}
                    isConnectingDrive={isSigningIn}
                    folders={driveFolders}
                    images={driveImages}
                    accessToken={driveAccessToken}
                    isUploadingImage={isUploadingImage}
                    isRefreshingVault={isRefreshingVault}
                    lastSyncedAt={lastSyncedAt}
                    onConnectDrive={handleSignIn}
                    onRefreshVault={handleRefreshDriveVault}
                    onUploadImage={handleUploadDriveImage}
                    onDeleteImage={handleDeleteDriveImage}
                  />
                </div>

                <ProfileTab
                  form={profileForm}
                  onChange={setProfileForm}
                  onSave={async () => {
                    await saveProfileInternal();
                  }}
                  onSaveAndContinue={handleSaveAndContinueProfile}
                  isSaving={isSavingProfile}
                  hasUnsavedChanges={hasUnsavedProfile}
                  lastSavedAt={savedProfile?.updatedAt}
                  reminderForm={reminderForm}
                  onReminderChange={setReminderForm}
                  onSaveReminder={handleSaveReminder}
                  isSavingReminder={isSavingReminder}
                  hasUnsavedReminder={hasUnsavedReminder}
                  reminderSyncedAt={savedReminder?.updatedAt}
                  notificationPermission={notificationPermission}
                  onRequestNotificationPermission={handleRequestNotificationPermission}
                  onTestReminder={handleTestReminder}
                />
              </div>
            )}

            {activeTab === 'goal' && (
              <div className="space-y-5">
                <GoalTab
                  form={goalForm}
                  profile={savedProfile}
                  planHistory={planHistory}
                  allDailyGoals={allDailyGoals}
                  revisionReason={revisionReason}
                  onRevisionReasonChange={setRevisionReason}
                  onChange={setGoalForm}
                  onSaveGoal={async () => {
                    await saveGoalInternal();
                  }}
                  onSaveAndGeneratePlan={handleGeneratePlan}
                  isSavingGoal={isSavingGoal}
                  isGeneratingPlan={isGeneratingPlan}
                  hasProfileSaved={Boolean(savedProfile)}
                  consent={consent}
                  isSavingConsent={isSavingConsent}
                  onUpdateConsent={handleUpdateConsent}
                  onGoToProfile={() => setActiveTab('profile')}
                  onGoToPlan={() => setActiveTab('plan')}
                  hasUnsavedChanges={hasUnsavedGoal}
                  lastSavedAt={savedGoal?.updatedAt}
                />

                <PersonalGeminiBridge
                  profile={savedProfile}
                  goal={goalForm}
                  revisionReason={revisionReason}
                  nextVersionNumber={planHistory.length + 1}
                  parentPlanId={latestPlan?.id ?? null}
                  plansFolderUrl={driveFolders?.plansFolderUrl}
                  onImportPlan={handleImportPersonalGeminiPlan}
                  onGoToProfile={() => setActiveTab('profile')}
                />
              </div>
            )}

            {activeTab === 'plan' && (
              <PlanTab
                plan={latestPlan}
                planHistory={planHistory}
                profile={savedProfile}
                goal={savedGoal}
                isGenerating={isGeneratingPlan}
                togglingDayIndex={togglingDayIndex}
                aiConsent={isConsentCompleteForProfile}
                dailyGoal={dailyGoal}
                monthlyDailyGoals={monthlyDailyGoals}
                allDailyGoals={allDailyGoals}
                smartwatchConnection={smartwatchConnection}
                isSavingSmartwatch={isSavingSmartwatch}
                reminderTime={savedReminder?.reminderTime ?? reminderForm.reminderTime}
                isSavingDailyGoal={isSavingDailyGoal}
                isTogglingDailyGoal={isTogglingDailyGoal}
                onSaveDailyGoal={handleSaveDailyGoal}
                onToggleDailyGoal={handleToggleDailyGoal}
                onSaveSmartwatchConnection={handleSaveSmartwatchConnection}
                onGeneratePlan={handleGeneratePlan}
                onToggleDayComplete={handleToggleDayComplete}
                onGoToProfile={() => setActiveTab('profile')}
                onGoToGoal={() => setActiveTab('goal')}
              />
            )}
          </>
        )}
      </main>

      {!isFocusModeActive && (
        <nav
          aria-label="Điều hướng chính"
          className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0F1720]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe transition-colors duration-200"
        >
          <div className="max-w-6xl mx-auto grid grid-cols-4 h-16">
            <button
              type="button"
              onClick={() => setActiveTab('today')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                activeTab === 'today'
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Compass className="w-5 h-5" strokeWidth={activeTab === 'today' ? 2.4 : 1.8} />
              <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
                Hôm nay
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('plan')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                activeTab === 'plan'
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <CalendarDays className="w-5 h-5" strokeWidth={activeTab === 'plan' ? 2.4 : 1.8} />
              <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
                Chiến lược
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('goal')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                activeTab === 'goal'
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Target className="w-5 h-5" strokeWidth={activeTab === 'goal' ? 2.4 : 1.8} />
              <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
                Mục tiêu
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                activeTab === 'profile'
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <UserRound className="w-5 h-5" strokeWidth={activeTab === 'profile' ? 2.4 : 1.8} />
              <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
                Hồ sơ & Drive
              </span>
            </button>
          </div>
        </nav>
      )}

      <BottomSheet
        open={isQuickSheetOpen}
        onClose={() => setIsQuickSheetOpen(false)}
        title="Hiển thị, Google Drive & Gemini"
        subtitle={
          firebaseUser?.email
            ? `Google Drive · ${firebaseUser.email}`
            : 'Chế độ Cục bộ trên thiết bị · Không lưu máy chủ'
        }
        footer={
          <Button
            variant="secondary"
            size="lg"
            fullWidth
            onClick={() => {
              setIsQuickSheetOpen(false);
              void handleSignOut();
            }}
          >
            <LogOut className="w-4 h-4" />
            <span>{isLocalOnlyMode ? 'Quay lại màn hình đăng nhập' : 'Đăng xuất tài khoản'}</span>
          </Button>
        }
      >
        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Chế độ hiển thị (Sáng / Tối)
          </p>
          <SegmentedControl<ThemeMode>
            ariaLabel="Chọn chế độ giao diện Sáng, Tối hoặc theo hệ thống"
            value={themeMode}
            onChange={setThemeMode}
            fullWidth
            options={[
              { value: 'light', label: 'Sáng', icon: <Sun className="w-3.5 h-3.5" /> },
              { value: 'dark', label: 'Tối', icon: <Moon className="w-3.5 h-3.5" /> },
              { value: 'system', label: 'Hệ thống', icon: <Monitor className="w-3.5 h-3.5" /> },
            ]}
          />
        </div>

        {/* Google Drive & Personal Gemini Quick Links */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Lưu trữ Google Drive & Gemini của bạn
          </p>

          {isDriveConnected && driveFolders ? (
            <div className="grid grid-cols-1 gap-2">
              <a
                href={driveFolders.plansFolderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#16202B] text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center justify-between gap-2"
              >
                <span className="inline-flex items-center gap-2">
                  <FolderOpen className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <span>Mở thư mục Kế hoạch trên Drive</span>
                </span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
              </a>

              <a
                href={driveFolders.imagesFolderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#16202B] text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center justify-between gap-2"
              >
                <span className="inline-flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <span>Mở thư mục Hình ảnh ({driveImages.length} ảnh)</span>
                </span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
              </a>
            </div>
          ) : (
            <Button
              variant="primary"
              size="md"
              fullWidth
              disabled={isSigningIn}
              onClick={() => {
                setIsQuickSheetOpen(false);
                void handleSignIn();
              }}
            >
              <HardDrive className="w-4 h-4" />
              <span>Kết nối Google Drive ngay</span>
            </Button>
          )}

          <a
            href={GEMINI_WEB_APP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-teal-700/40 dark:border-teal-500/40 bg-teal-50/70 dark:bg-teal-950/40 text-xs font-semibold text-teal-900 dark:text-teal-200 flex items-center justify-between gap-2"
          >
            <span className="inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>Mở gemini.google.com cá nhân</span>
            </span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {latestPlan && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Thao tác nhanh buổi tập
            </p>
            <Button
              variant="secondary"
              size="lg"
              fullWidth
              onClick={() => {
                setIsQuickSheetOpen(false);
                setActiveTab('today');
                setIsTodayFocusMode(true);
              }}
            >
              <Maximize2 className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>Vào Chế độ tập trung ngay</span>
            </Button>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
