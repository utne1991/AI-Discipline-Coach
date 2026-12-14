import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Bell,
  CalendarDays,
  ChevronDown,
  Compass,
  Dumbbell,
  ExternalLink,
  FolderOpen,
  HardDrive,
  LogOut,
  Maximize2,
  Monitor,
  Moon,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Target,
  UserRound,
  Users,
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
import {
  calculateDisciplineStreak,
  getCurrentMonthKey,
  getTodayDateKey,
  type DailyGoalData,
} from './lib/dailyGoal.ts';
import { sendSmartwatchWristReminder } from './lib/focusWorkoutTools.ts';
import {
  DEFAULT_SMARTWATCH_CONNECTION,
  sanitizeSmartwatchConnection,
  type SmartwatchConnectionData,
} from './lib/smartwatch.ts';
import {
  isValidInviteCode,
  normalizeInviteCode,
  readLocalDemoSquad,
  subscribeSquadDetails,
  subscribeSquadMembers,
  subscribeSquadNudges,
  subscribeUserSquadMemberships,
  syncMySquadProgress,
  type BuddySquadMemberRecord,
  type BuddySquadNudgeRecord,
  type BuddySquadRecord,
  type MemberProgressSnapshot,
  type UserSquadMembershipRecord,
} from './lib/buddySquadStore.ts';
import { AuthGate } from './components/AuthGate.tsx';
import { deleteAllUserDataInBrowser } from './lib/accountDataDeletionFirebase.ts';
import type { AccountDataDeletionReport } from './lib/accountDataDeletion.ts';
import { BuddySquadTab } from './components/BuddySquadTab.tsx';
import { ExerciseLibraryTab } from './components/ExerciseLibraryTab.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { PrivacyPolicyPage } from './components/PrivacyPolicyPage.tsx';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
import { TodayTab } from './components/TodayTab.tsx';
import { ProfileTab } from './components/ProfileTab.tsx';
import { GoalTab } from './components/GoalTab.tsx';
import { PlanTab } from './components/PlanTab.tsx';
import { DriveVaultPanel } from './components/DriveVaultPanel.tsx';
import { PersonalGeminiBridge } from './components/PersonalGeminiBridge.tsx';
import { buildDefaultGoalForSprint2 } from './services/strategyEngineV2.ts';
import {
  CONSENT_POLICY_VERSION,
  SPORT_LABELS,
  evaluateSafetyProfile,
  type ConsentRecord,
  type GoalData,
  type ProfileData,
  type WorkoutPlanData,
} from './shared/types.ts';

type AppTab = 'today' | 'guides' | 'plan' | 'buddies' | 'goal' | 'profile';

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
  onActionClick?: () => void;
}

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [driveAccessToken, setDriveAccessToken] = useState<string | null>(null);
  const [isLocalOnlyMode, setIsLocalOnlyMode] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [driveFolders, setDriveFolders] = useState<DriveWorkspaceFolders | null>(null);
  const [driveImages, setDriveImages] = useState<DriveProgressImage[]>([]);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isRefreshingVault, setIsRefreshingVault] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | undefined>(undefined);

  const { mode: themeMode, setMode: setThemeMode, isDark } = useTheme();
  const [isPrivacyRoute, setIsPrivacyRoute] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.location.pathname === '/privacy';
  });
  const [activeTab, setActiveTab] = useState<AppTab>(() => {
    if (typeof window === 'undefined') return 'today';
    const tabParam = new URLSearchParams(window.location.search).get('tab');
    if (
      tabParam === 'guides' ||
      tabParam === 'buddies' ||
      tabParam === 'plan' ||
      tabParam === 'goal' ||
      tabParam === 'profile'
    ) {
      return tabParam;
    }
    return 'today';
  });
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
  const [generationStageText, setGenerationStageText] = useState<string>('');
  const [showManualGeminiBridge, setShowManualGeminiBridge] = useState(false);
  const [togglingDayIndex, setTogglingDayIndex] = useState<number | null>(null);

  const [pendingJoinCode, setPendingJoinCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const code = normalizeInviteCode(
        new URLSearchParams(window.location.search).get('join') ?? ''
      );
      return isValidInviteCode(code) ? code : null;
    } catch {
      return null;
    }
  });
  const pendingJoinCodeRef = useRef<string | null>(pendingJoinCode);
  pendingJoinCodeRef.current = pendingJoinCode;

  const [squadMemberships, setSquadMemberships] = useState<UserSquadMembershipRecord[]>([]);
  const [activeSquadId, setActiveSquadId] = useState<string | null>(null);
  const [activeSquad, setActiveSquad] = useState<BuddySquadRecord | null>(null);
  const [squadMembers, setSquadMembers] = useState<BuddySquadMemberRecord[]>([]);
  const [squadNudges, setSquadNudges] = useState<BuddySquadNudgeRecord[]>([]);
  const seenNudgeIdsRef = useRef<Set<string>>(new Set());
  const hasLoadedInitialNudgesRef = useRef<boolean>(false);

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

      if (pendingJoinCodeRef.current) {
        setActiveTab('buddies');
      } else {
        // Always greet users on TodayTab — first-time users see the 30s 3-step visual wizard directly
        setActiveTab('today');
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

  // Real-time Firestore Buddy Squad subscriptions (zero-PII accountability metadata only)
  useEffect(() => {
    if (!firebaseUser || !driveAccessToken || isLocalOnlyMode) {
      setSquadMemberships([]);
      setActiveSquadId(null);
      setActiveSquad(null);
      setSquadMembers([]);
      setSquadNudges([]);
      return;
    }

    const unsub = subscribeUserSquadMemberships(
      firebaseUser.uid,
      (list) => {
        setSquadMemberships(list);
        setActiveSquadId((prev) => {
          if (prev && list.some((m) => m.squadId === prev)) {
            return prev;
          }
          return list[0]?.squadId ?? null;
        });
      },
      (err) => {
        console.warn('Buddy squad membership subscription warning:', err.message);
      }
    );

    return () => unsub();
  }, [firebaseUser, driveAccessToken, isLocalOnlyMode]);

  useEffect(() => {
    if (!firebaseUser || isLocalOnlyMode || !activeSquadId) {
      setActiveSquad(null);
      setSquadMembers([]);
      setSquadNudges([]);
      return;
    }

    hasLoadedInitialNudgesRef.current = false;
    seenNudgeIdsRef.current.clear();

    const unsubSquad = subscribeSquadDetails(activeSquadId, setActiveSquad);
    const unsubMembers = subscribeSquadMembers(activeSquadId, setSquadMembers);
    const unsubNudges = subscribeSquadNudges(activeSquadId, (list) => {
      setSquadNudges(list);

      if (!hasLoadedInitialNudgesRef.current) {
        for (const item of list) {
          seenNudgeIdsRef.current.add(item.id);
        }
        hasLoadedInitialNudgesRef.current = true;
        return;
      }

      for (const item of list) {
        if (!seenNudgeIdsRef.current.has(item.id)) {
          seenNudgeIdsRef.current.add(item.id);
          if (!item.read && item.toUid === firebaseUser.uid) {
            const title = `Lời nhắc từ đồng đội ${item.fromNickname}`;
            setActiveReminderBanner(`${item.fromNickname} nhắc bạn: "${item.message}"`);
            sendBrowserWorkoutNotification(title, item.message);
            if (smartwatchConnection?.autoSyncCalendar) {
              sendSmartwatchWristReminder({
                title,
                body: item.message,
                tag: `buddy-nudge-${item.id}`,
                vibrate: true,
              });
            }
          }
        }
      }
    });

    return () => {
      unsubSquad();
      unsubMembers();
      unsubNudges();
    };
  }, [firebaseUser, isLocalOnlyMode, activeSquadId, smartwatchConnection?.autoSyncCalendar]);

  const myBuddyProgress = useMemo<MemberProgressSnapshot>(() => {
    const todayKey = getTodayDateKey();
    const streak = calculateDisciplineStreak(allDailyGoals);
    const latestCompletedDaily = allDailyGoals.find((g) => g.completed);
    const sportKey = latestPlan?.sport ?? savedGoal?.sport ?? 'home_workout';
    const primarySportLabel = SPORT_LABELS[sportKey]?.label ?? 'Tập tại nhà';
    const lastCheckInDateKey =
      dailyGoal?.completed && dailyGoal.dateKey === todayKey
        ? todayKey
        : latestCompletedDaily?.dateKey ?? '';

    return {
      nickname: (savedProfile?.fullName || firebaseUser?.displayName || 'Bạn').trim() || 'Bạn',
      streakDays: streak.currentStreakDays,
      weeklyCheckIns: Math.min(7, latestPlan?.completedDays.length ?? 0),
      lastCheckInDateKey,
      primarySportLabel,
    };
  }, [allDailyGoals, dailyGoal, firebaseUser?.displayName, latestPlan, savedGoal?.sport, savedProfile?.fullName]);

  const buddySummary = useMemo(() => {
    const todayKey = getTodayDateKey();
    if (firebaseUser && !isLocalOnlyMode) {
      const checkedInToday = squadMembers.filter((m) => m.lastCheckInDateKey === todayKey).length;
      const unreadNudges = squadNudges.filter(
        (n) => !n.read && n.toUid === firebaseUser.uid
      ).length;
      return {
        squadName: activeSquad?.name ?? squadMemberships[0]?.squadName ?? null,
        checkedInToday,
        totalMembers: squadMembers.length,
        unreadNudges,
      };
    }

    const demo = readLocalDemoSquad();
    if (!demo) {
      return {
        squadName: null,
        checkedInToday: 0,
        totalMembers: 0,
        unreadNudges: 0,
      };
    }
    const checkedInToday = demo.members.filter((m) => m.lastCheckInDateKey === todayKey).length;
    const unreadNudges = demo.nudges.filter((n) => !n.read && n.toUid === 'local-me').length;
    return {
      squadName: demo.squad.name,
      checkedInToday,
      totalMembers: demo.members.length,
      unreadNudges,
    };
  }, [
    activeSquad?.name,
    activeTab,
    firebaseUser,
    isLocalOnlyMode,
    lastSyncedAt,
    squadMembers,
    squadMemberships,
    squadNudges,
  ]);

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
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
    setAuthNotice(null);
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
    setSquadMemberships([]);
    setActiveSquadId(null);
    setActiveSquad(null);
    setSquadMembers([]);
    setSquadNudges([]);
    setActiveTab('today');
    try {
      await signOutGoogleDrive();
    } catch {
      // Already cleared local session
    }
  };

  const handleDeleteAllData = async (): Promise<AccountDataDeletionReport> => {
    const report = await deleteAllUserDataInBrowser({
      firebaseUser,
      driveAccessToken,
      knownDriveRootFolderId: driveFolders?.rootFolderId ?? null,
    });
    if (report.ok) {
      await handleSignOut();
      setAuthNotice(
        'Toàn bộ dữ liệu của bạn trong AI Discipline Coach đã được xóa và bạn đã được đăng xuất. Tài khoản Google của bạn không bị ảnh hưởng.'
      );
    }
    return report;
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

  const callStatelessGeminiStrategy = async (params: {
    profile: ProfileData;
    goal: GoalData;
    consentRecord: ConsentRecord;
    versionNumber: number;
    parentPlanId: number | null;
    revisionReason: string;
  }): Promise<WorkoutPlanData> => {
    setGenerationStageText('Đang gửi thông số ẩn danh (không kèm họ tên) tới Gemini AI...');
    const stageTimer = window.setTimeout(() => {
      setGenerationStageText('Gemini AI đang thiết kế lộ trình & kiểm định an toàn độc lập...');
    }, 1800);

    try {
      // The Gemini route requires a verified Google account so anonymous callers
      // cannot spend the AI quota. Local-only mode falls back to the built-in baseline plan.
      if (!firebaseUser) {
        throw new Error(
          'Cần đăng nhập Google để dùng Gemini AI. Bạn vẫn có thể dùng bộ khung chuẩn nội bộ ngay trên thiết bị.'
        );
      }
      const idToken = await firebaseUser.getIdToken();

      // Zero-PII payload: explicitly omit fullName before sending to stateless API route
      const { fullName: _omittedName, ...minimizedProfile } = params.profile;
      const response = await fetch('/api/ai/strategy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          aiConsent: params.consentRecord.aiHealthDataConsent,
          guardianConsent: params.consentRecord.guardianConsentConfirmed,
          medicalClearanceAcknowledged: params.consentRecord.medicalClearanceAcknowledged,
          profile: minimizedProfile,
          goal: params.goal,
          versionNumber: params.versionNumber,
          parentPlanId: params.parentPlanId,
          revisionReason: params.revisionReason,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        plan?: WorkoutPlanData;
        error?: string;
      };

      if (!response.ok || !payload.plan) {
        throw new Error(
          payload.error ||
            'Không thể tạo chiến lược từ Gemini AI lúc này. Bạn có thể thử lại sau ít giây.'
        );
      }
      return payload.plan;
    } finally {
      window.clearTimeout(stageTimer);
    }
  };

  const handleGenerateOfflineFallbackPlan = async (
    currentProfile: ProfileData,
    currentGoal: GoalData,
    versionNumber: number,
    parentPlanId: number | null,
    effectiveRevisionReason: string
  ) => {
    setIsGeneratingPlan(true);
    setGenerationStageText('Đang tạo bộ khung chiến lược chuẩn nội bộ...');
    setFeedback(null);
    try {
      const baselinePlan = buildClientBaselinePlan(currentProfile, currentGoal, {
        versionNumber,
        parentPlanId,
        revisionReason: effectiveRevisionReason,
      });
      await persistNewPlan(
        baselinePlan,
        isDriveConnected
          ? `Đã tạo bộ khung chiến lược chuẩn nội bộ v${versionNumber} (đã kiểm định an toàn) và lưu vào Google Drive của bạn.`
          : `Đã tạo bộ khung chiến lược chuẩn nội bộ v${versionNumber} cục bộ trên thiết bị.`
      );
    } catch (error) {
      setFeedback({
        type: 'error',
        message:
          error instanceof Error ? error.message : 'Không thể tạo bộ khung chiến lược nội bộ.',
      });
    } finally {
      setIsGeneratingPlan(false);
      setGenerationStageText('');
    }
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

    let currentProfile = savedProfile;
    let currentGoal = savedGoal;
    const nextVersionNumber = planHistory.length + 1;
    const parentPlanId = latestPlan?.id ?? null;
    const effectiveRevisionReason =
      revisionReason.trim() ||
      (nextVersionNumber === 1
        ? 'Khởi tạo chiến lược kỷ luật đầu tiên bằng Gemini AI'
        : `Cập nhật chiến lược phiên bản v${nextVersionNumber}`);

    try {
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

      if (hasUnsavedGoal || !currentGoal) {
        currentGoal = await saveGoalInternal();
        if (!currentGoal) return;
      }

      // 1-tap stateless server-side Gemini AI generation (0 bytes persisted on server)
      const generatedPlan = await callStatelessGeminiStrategy({
        profile: currentProfile,
        goal: currentGoal,
        consentRecord: consent,
        versionNumber: nextVersionNumber,
        parentPlanId,
        revisionReason: effectiveRevisionReason,
      });

      await persistNewPlan(
        generatedPlan,
        isDriveConnected
          ? `Gemini AI đã tạo chiến lược v${nextVersionNumber} (đã kiểm định an toàn độc lập) và lưu thẳng vào Google Drive của bạn.`
          : `Gemini AI đã tạo chiến lược v${nextVersionNumber} (đã kiểm định an toàn độc lập) và lưu cục bộ trên thiết bị.`
      );
    } catch (error) {
      const capturedProfile = currentProfile;
      const capturedGoal = currentGoal;
      setFeedback({
        type: 'error',
        message:
          error instanceof Error ? error.message : 'Không thể tạo chiến lược tập luyện từ Gemini AI.',
        actionLabel:
          capturedProfile && capturedGoal ? 'Dùng bộ khung chuẩn nội bộ' : undefined,
        onActionClick:
          capturedProfile && capturedGoal
            ? () => {
                void handleGenerateOfflineFallbackPlan(
                  capturedProfile,
                  capturedGoal,
                  nextVersionNumber,
                  parentPlanId,
                  effectiveRevisionReason
                );
              }
            : undefined,
      });
    } finally {
      setIsGeneratingPlan(false);
      setGenerationStageText('');
    }
  };

  const handleQuickOnboardingComplete = async (payload: {
    profile: ProfileData;
    goal: GoalData;
    consent: ConsentRecord;
  }) => {
    setIsGeneratingPlan(true);
    setGenerationStageText('Đang lưu hồ sơ vào kho riêng của bạn...');
    setFeedback(null);

    const nextProfile: ProfileData = {
      ...payload.profile,
      updatedAt: new Date().toISOString(),
    };
    const nextGoal: GoalData = {
      ...payload.goal,
      updatedAt: new Date().toISOString(),
    };
    const nextConsent: ConsentRecord = {
      ...payload.consent,
      policyVersion: CONSENT_POLICY_VERSION,
      updatedAt: new Date().toISOString(),
    };

    try {
      await persistVault(
        buildCurrentVaultSnapshot({
          profile: nextProfile,
          goal: nextGoal,
          consent: nextConsent,
        })
      );
      setSavedProfile(nextProfile);
      setProfileForm(nextProfile);
      setSavedGoal(nextGoal);
      setGoalForm(nextGoal);
      setConsent(nextConsent);

      const generatedPlan = await callStatelessGeminiStrategy({
        profile: nextProfile,
        goal: nextGoal,
        consentRecord: nextConsent,
        versionNumber: planHistory.length + 1,
        parentPlanId: latestPlan?.id ?? null,
        revisionReason: 'Khởi tạo chiến lược kỷ luật 1 chạm từ Thiết lập nhanh 30 giây',
      });

      const nextPlans = [generatedPlan, ...planHistory.filter((p) => p.id !== generatedPlan.id)];
      await persistVault(
        buildCurrentVaultSnapshot({
          profile: nextProfile,
          goal: nextGoal,
          consent: nextConsent,
          plans: nextPlans,
        })
      );

      let markdownLink: string | undefined = driveFolders?.plansFolderUrl;
      if (driveAccessToken && driveFolders) {
        const mdSaved = await savePlanMarkdownToDrive(
          driveAccessToken,
          driveFolders.plansFolderId,
          generatedPlan
        );
        markdownLink = driveFolders.plansFolderUrl || mdSaved.webViewLink;
      }

      setLatestPlan(generatedPlan);
      setPlanHistory(nextPlans);
      setRevisionReason('');
      setActiveTab('today');
      setFeedback({
        type: 'success',
        message: isDriveConnected
          ? 'Gemini AI đã thiết kế xong lộ trình đầu tiên và lưu thẳng vào Google Drive riêng của bạn. Bắt đầu buổi tập ngay thôi!'
          : 'Gemini AI đã thiết kế xong lộ trình đầu tiên và lưu cục bộ trên thiết bị của bạn. Bắt đầu buổi tập ngay thôi!',
        actionHref: markdownLink,
        actionLabel: driveFolders ? 'Mở thư mục Kế hoạch trên Drive' : undefined,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      setFeedback({
        type: 'error',
        message:
          error instanceof Error
            ? `${error.message} (Hồ sơ và mục tiêu của bạn đã được lưu an toàn.)`
            : 'Không thể kết nối Gemini AI lúc này. Hồ sơ và mục tiêu của bạn đã được lưu an toàn.',
        actionLabel: 'Dùng bộ khung chuẩn nội bộ',
        onActionClick: () => {
          void handleGenerateOfflineFallbackPlan(
            nextProfile,
            nextGoal,
            planHistory.length + 1,
            latestPlan?.id ?? null,
            'Khởi tạo chiến lược chuẩn nội bộ từ Thiết lập nhanh 30 giây'
          );
        },
      });
    } finally {
      setIsGeneratingPlan(false);
      setGenerationStageText('');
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

      if (firebaseUser && !isLocalOnlyMode && squadMemberships.length > 0) {
        const isCheckingIn = !exists;
        void syncMySquadProgress(
          firebaseUser,
          squadMemberships.map((m) => m.squadId),
          {
            ...myBuddyProgress,
            weeklyCheckIns: Math.min(7, updated.completedDays.length),
            lastCheckInDateKey: isCheckingIn
              ? getTodayDateKey()
              : myBuddyProgress.lastCheckInDateKey,
          }
        );
      }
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

      if (firebaseUser && !isLocalOnlyMode && squadMemberships.length > 0) {
        const updatedStreak = calculateDisciplineStreak(nextAll);
        const latestCompleted = nextAll.find((g) => g.completed);
        void syncMySquadProgress(
          firebaseUser,
          squadMemberships.map((m) => m.squadId),
          {
            ...myBuddyProgress,
            streakDays: updatedStreak.currentStreakDays,
            lastCheckInDateKey: updated.completed
              ? updated.dateKey
              : latestCompleted?.dateKey ?? '',
          }
        );
      }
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

  useEffect(() => {
    const handlePopState = () => {
      setIsPrivacyRoute(window.location.pathname === '/privacy');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const openPrivacyPolicy = () => {
    if (typeof window !== 'undefined' && window.location.pathname !== '/privacy') {
      window.history.pushState({}, '', '/privacy');
    }
    setIsQuickSheetOpen(false);
    setIsPrivacyRoute(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closePrivacyPolicy = () => {
    if (typeof window !== 'undefined' && window.location.pathname === '/privacy') {
      window.history.pushState({}, '', '/');
    }
    setIsPrivacyRoute(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Public Privacy Policy route — always accessible without login for Google Play & user transparency
  if (isPrivacyRoute) {
    return (
      <>
        <PrivacyPolicyPage onBack={closePrivacyPolicy} />
        <OfflineIndicator />
      </>
    );
  }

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
      <>
        <AuthGate
          heroImageUrl={HERO_IMAGE_PATH}
          onSignIn={handleSignIn}
          onContinueLocal={handleContinueLocal}
          onOpenPrivacyPolicy={openPrivacyPolicy}
          isSigningIn={isSigningIn}
          errorMessage={authError}
          noticeMessage={authNotice}
        />
        <OfflineIndicator />
      </>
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
                onClick={() => setActiveTab('guides')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'guides'
                    ? 'border-teal-700 dark:border-teal-400 text-teal-800 dark:text-teal-300 font-semibold'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Hướng dẫn tập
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
                Lịch tập
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('buddies')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  activeTab === 'buddies'
                    ? 'border-teal-700 dark:border-teal-400 text-teal-800 dark:text-teal-300 font-semibold'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span>Bạn bè</span>
                {buddySummary.unreadNudges > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-md bg-amber-600 text-white text-[10px] font-bold">
                    {buddySummary.unreadNudges}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'profile' || activeTab === 'goal'
                    ? 'border-teal-700 dark:border-teal-400 text-teal-800 dark:text-teal-300 font-semibold'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Hồ sơ &amp; AI
              </button>
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              <PWAInstallButton variant="compact" />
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
              {feedback.actionHref && feedback.actionLabel ? (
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
              ) : feedback.onActionClick && feedback.actionLabel ? (
                <button
                  type="button"
                  onClick={feedback.onActionClick}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
                >
                  <span>{feedback.actionLabel}</span>
                </button>
              ) : null}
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
                initialProfileForm={profileForm}
                initialGoalForm={goalForm}
                consent={consent}
                aiConsent={isConsentCompleteForProfile}
                isGenerating={isGeneratingPlan}
                generationStageText={generationStageText}
                togglingDayIndex={togglingDayIndex}
                dailyGoal={dailyGoal}
                monthlyDailyGoals={monthlyDailyGoals}
                allDailyGoals={allDailyGoals}
                isSavingDailyGoal={isSavingDailyGoal}
                isTogglingDailyGoal={isTogglingDailyGoal}
                onSaveDailyGoal={handleSaveDailyGoal}
                onToggleDailyGoal={handleToggleDailyGoal}
                onGeneratePlan={handleGeneratePlan}
                onCompleteQuickOnboarding={handleQuickOnboardingComplete}
                onToggleDayComplete={handleToggleDayComplete}
                onGoToPlan={() => setActiveTab('plan')}
                onGoToGoal={() => setActiveTab('goal')}
                onGoToProfile={() => setActiveTab('profile')}
                onGoToGuides={() => setActiveTab('guides')}
                onGoToBuddies={() => setActiveTab('buddies')}
                buddySummary={buddySummary}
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

            {activeTab === 'guides' && (
              <ExerciseLibraryTab
                plan={latestPlan}
                streakDays={myBuddyProgress.streakDays}
                onStartTodayWorkout={() => {
                  setActiveTab('today');
                  if (latestPlan) {
                    setIsTodayFocusMode(true);
                  }
                }}
                onGoToGoal={() => setActiveTab('goal')}
              />
            )}

            {activeTab === 'buddies' && (
              <BuddySquadTab
                firebaseUser={firebaseUser}
                isLocalOnlyMode={isLocalOnlyMode}
                memberProgress={myBuddyProgress}
                memberships={squadMemberships}
                activeSquadId={activeSquadId}
                activeSquad={activeSquad}
                members={squadMembers}
                nudges={squadNudges}
                pendingJoinCode={pendingJoinCode}
                onSelectSquad={setActiveSquadId}
                onClearPendingJoinCode={() => {
                  setPendingJoinCode(null);
                  if (typeof window !== 'undefined' && window.location.search.includes('join=')) {
                    const url = new URL(window.location.href);
                    url.searchParams.delete('join');
                    window.history.replaceState({}, '', url.toString());
                  }
                }}
                onConnectGoogle={handleSignIn}
                onStartWorkoutToday={() => {
                  setActiveTab('today');
                  if (latestPlan) {
                    setIsTodayFocusMode(true);
                  }
                }}
              />
            )}

            {(activeTab === 'profile' || activeTab === 'goal') && (
              <div className="flex justify-start">
                <SegmentedControl<'profile' | 'goal'>
                  ariaLabel="Chuyển giữa Hồ sơ thể chất và Mục tiêu AI"
                  value={activeTab === 'goal' ? 'goal' : 'profile'}
                  onChange={(next) => setActiveTab(next)}
                  options={[
                    {
                      value: 'profile',
                      label: 'Hồ sơ & Drive',
                      icon: <UserRound className="w-3.5 h-3.5" />,
                    },
                    {
                      value: 'goal',
                      label: 'Mục tiêu & AI',
                      icon: <Target className="w-3.5 h-3.5" />,
                    },
                  ]}
                />
              </div>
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
                  onDeleteAllData={handleDeleteAllData}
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

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A23] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowManualGeminiBridge((prev) => !prev)}
                    aria-expanded={showManualGeminiBridge}
                    className="w-full min-h-[52px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#16202B] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Sparkles className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          Tùy chọn nâng cao: Dùng prompt thủ công với gemini.google.com cá nhân
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Mặc định nút "Tạo chiến lược AI" ở trên đã chạy tự động 1 chạm. Chỉ mở mục này nếu bạn muốn tự sao chép prompt sang tài khoản Gemini riêng.
                        </p>
                      </div>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-200 ${
                        showManualGeminiBridge ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {showManualGeminiBridge && (
                    <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800">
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
                </div>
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
          <div className="max-w-6xl mx-auto grid grid-cols-5 h-16">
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
              onClick={() => setActiveTab('guides')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                activeTab === 'guides'
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Dumbbell className="w-5 h-5" strokeWidth={activeTab === 'guides' ? 2.4 : 1.8} />
              <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
                Hướng dẫn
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
                Lịch tập
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('buddies')}
              className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                activeTab === 'buddies'
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <span className="relative">
                <Users className="w-5 h-5" strokeWidth={activeTab === 'buddies' ? 2.4 : 1.8} />
                {buddySummary.unreadNudges > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-md bg-amber-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {buddySummary.unreadNudges}
                  </span>
                )}
              </span>
              <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
                Bạn bè
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                activeTab === 'profile' || activeTab === 'goal'
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <UserRound
                className="w-5 h-5"
                strokeWidth={activeTab === 'profile' || activeTab === 'goal' ? 2.4 : 1.8}
              />
              <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
                Hồ sơ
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
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Ứng dụng &amp; Quyền riêng tư (PWA / Google Play)
          </p>
          <PWAInstallButton variant="full" />
          <a
            href="/privacy"
            onClick={(event) => {
              event.preventDefault();
              openPrivacyPolicy();
            }}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#16202B] text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center justify-between gap-2 hover:bg-slate-100 dark:hover:bg-[#1D2A38] transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>Chính sách quyền riêng tư &amp; Xóa dữ liệu</span>
            </span>
            <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
          </a>
        </div>
      </BottomSheet>

      <OfflineIndicator />
    </div>
  );
}
