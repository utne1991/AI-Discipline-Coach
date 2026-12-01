import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Bell,
  CalendarDays,
  Compass,
  LogOut,
  Maximize2,
  Monitor,
  Moon,
  SlidersHorizontal,
  Sun,
  Target,
  UserRound,
} from 'lucide-react';
import { auth, googleAuthProvider } from './lib/firebase.ts';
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
import {
  DEFAULT_REMINDER_SETTINGS,
  saveUserReminderSettings,
  subscribeUserReminderSettings,
  type ReminderSettings,
} from './lib/firestoreReminder.ts';
import { firestoreClientRepository } from './repositories/firestoreClientRepository.ts';
import { getTodayDateKey, type DailyGoalData } from './lib/dailyGoal.ts';
import type { SmartwatchConnectionData } from './lib/smartwatch.ts';
import { AuthGate } from './components/AuthGate.tsx';
import { TodayTab } from './components/TodayTab.tsx';
import { ProfileTab } from './components/ProfileTab.tsx';
import { GoalTab } from './components/GoalTab.tsx';
import { PlanTab } from './components/PlanTab.tsx';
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

const HERO_IMAGE_PATH = '/src/assets/images/coach_hero_athlete_1795513970914.jpg';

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

async function apiFetch<T>(url: string, user: User, options: RequestInit = {}): Promise<T> {
  const token = await user.getIdToken();
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers ?? {}),
    },
  });

  const payload = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(payload.error || 'Đã xảy ra lỗi khi kết nối máy chủ.');
  }
  return payload;
}

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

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

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const extractErrorMessage = (error: unknown, fallback: string): string => {
    if (!(error instanceof Error)) return fallback;
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed.error) return parsed.error;
    } catch {
      // Not JSON-formatted FirestoreErrorInfo
    }
    return error.message || fallback;
  };

  const loadBootstrap = useCallback(async (user: User) => {
    setIsBootstrapping(true);
    setFeedback(null);
    try {
      const data = await firestoreClientRepository.loadUserFitnessData(user.uid);

      if (data.profile) {
        setSavedProfile(data.profile);
        setProfileForm(data.profile);
      } else {
        setSavedProfile(null);
        setProfileForm({
          ...DEFAULT_PROFILE,
          fullName: user.displayName || '',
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
      setLatestPlan(data.latestPlan ?? null);
      setPlanHistory(data.allPlans ?? []);
      setDailyGoal(data.todayDailyGoal ?? null);
      setMonthlyDailyGoals(data.monthlyDailyGoals ?? []);
      setAllDailyGoals(data.allDailyGoals ?? []);

      if (data.latestPlan) {
        setActiveTab('today');
      } else if (data.profile) {
        setActiveTab('goal');
      } else {
        setActiveTab('profile');
      }
    } catch (error) {
      setFeedback({
        type: 'error',
        message: extractErrorMessage(error, 'Không thể tải dữ liệu đã lưu từ Firebase.'),
      });
    } finally {
      setIsBootstrapping(false);
    }
  }, []);

  useEffect(() => {
    let unsubscribeReminder: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (unsubscribeReminder) {
        unsubscribeReminder();
        unsubscribeReminder = null;
      }

      setFirebaseUser(user);
      setAuthReady(true);
      setNotificationPermission(getNotificationPermission());

      if (user) {
        void loadBootstrap(user);
        unsubscribeReminder = subscribeUserReminderSettings(
          user.uid,
          (settings) => {
            if (settings) {
              setSavedReminder(settings);
              setReminderForm(settings);
            } else {
              setSavedReminder(null);
              setReminderForm({
                ...DEFAULT_REMINDER_SETTINGS,
                timezone: getBrowserTimezone(),
              });
            }
          },
          (err) => {
            console.error('Failed to sync reminder settings from Firebase:', err);
            setFeedback({
              type: 'error',
              message: 'Không thể đồng bộ cài đặt nhắc nhở từ Firebase lúc này.',
            });
          }
        );
      } else {
        setSavedProfile(null);
        setSavedGoal(null);
        setLatestPlan(null);
        setPlanHistory([]);
        setDailyGoal(null);
        setMonthlyDailyGoals([]);
        setAllDailyGoals([]);
        setSmartwatchConnection(null);
        setSavedReminder(null);
        setReminderForm({
          ...DEFAULT_REMINDER_SETTINGS,
          timezone: getBrowserTimezone(),
        });
        setActiveReminderBanner(null);
        setConsent(DEFAULT_CONSENT);
        setActiveTab('profile');
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeReminder) {
        unsubscribeReminder();
      }
    };
  }, [loadBootstrap]);

  useEffect(() => {
    if (!firebaseUser || !savedReminder?.reminderEnabled) {
      return;
    }

    const checkAndNotify = () => {
      const now = new Date();
      if (getCurrentHHMM(now) !== savedReminder.reminderTime) {
        return;
      }
      const minuteKey = getLocalMinuteKey(now);
      const storageKey = `adc_reminder_sent_${firebaseUser.uid}`;
      try {
        if (window.localStorage.getItem(storageKey) === minuteKey) {
          return;
        }
        window.localStorage.setItem(storageKey, minuteKey);
      } catch {
        // Ignore storage restrictions in private browsing
      }

      const title = 'AI Discipline Coach — Đã đến giờ tập luyện!';
      const body = `Lịch nhắc hàng ngày lúc ${savedReminder.reminderTime}. Hãy mở kế hoạch Tuần 1 để hoàn thành buổi tập hôm nay.`;
      sendBrowserWorkoutNotification(title, body);
      setActiveReminderBanner(
        `Đã đến giờ tập luyện (${savedReminder.reminderTime})! Hãy kiểm tra Lịch tập tuần và đánh dấu hoàn thành sau buổi tập.`
      );
    };

    checkAndNotify();
    const timerId = window.setInterval(checkAndNotify, 15_000);
    return () => window.clearInterval(timerId);
  }, [firebaseUser, savedReminder]);

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Không thể đăng nhập bằng Google. Vui lòng thử lại.';
      setAuthError(message);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setFeedback(null);
    setConsent(DEFAULT_CONSENT);
    setActiveTab('profile');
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
        message: 'Trình duyệt đã từ chối quyền thông báo. Hệ thống sẽ vẫn nhắc trực tiếp trên trang khi mở.',
      });
    }
  };

  const handleSaveReminder = async () => {
    if (!firebaseUser) return;
    setIsSavingReminder(true);
    setFeedback(null);
    try {
      let currentPerm = getNotificationPermission();
      if (reminderForm.reminderEnabled && currentPerm === 'default') {
        currentPerm = await requestBrowserNotificationPermission();
        setNotificationPermission(currentPerm);
      }

      const saved = await saveUserReminderSettings(firebaseUser.uid, {
        ...reminderForm,
        timezone: reminderForm.timezone || getBrowserTimezone(),
      });
      setSavedReminder(saved);
      setReminderForm(saved);
      setFeedback({
        type: 'success',
        message: saved.reminderEnabled
          ? `Đã lưu giờ nhắc hàng ngày (${saved.reminderTime}) vào hồ sơ Firebase.`
          : 'Đã lưu trạng thái tắt nhắc nhở vào hồ sơ Firebase.',
      });
    } catch (error) {
      let message = 'Không thể lưu cài đặt nhắc nhở vào Firebase.';
      if (error instanceof Error) {
        try {
          const parsed = JSON.parse(error.message) as { error?: string };
          if (parsed.error) {
            message = `Không thể lưu vào Firebase: ${parsed.error}`;
          }
        } catch {
          message = error.message;
        }
      }
      setFeedback({ type: 'error', message });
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
    if (!firebaseUser) return null;
    setIsSavingProfile(true);
    setFeedback(null);
    try {
      const saved = await firestoreClientRepository.saveUserProfile(firebaseUser.uid, profileForm);
      setSavedProfile(saved);
      setProfileForm(saved);
      setFeedback({ type: 'success', message: 'Đã lưu hồ sơ người dùng vào Firebase.' });
      return saved;
    } catch (error) {
      setFeedback({
        type: 'error',
        message: extractErrorMessage(error, 'Không thể lưu hồ sơ.'),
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
    if (!firebaseUser) return null;
    setIsSavingGoal(true);
    setFeedback(null);
    try {
      const saved = await firestoreClientRepository.saveUserGoal(firebaseUser.uid, goalForm);
      setSavedGoal(saved);
      setGoalForm(saved);
      setFeedback({ type: 'success', message: 'Đã lưu mục tiêu tập luyện vào Firebase.' });
      return saved;
    } catch (error) {
      setFeedback({
        type: 'error',
        message: extractErrorMessage(error, 'Không thể lưu mục tiêu.'),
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
    };
    setConsent(next);
    if (!firebaseUser) return;

    setIsSavingConsent(true);
    try {
      const saved = await firestoreClientRepository.saveUserConsent(firebaseUser.uid, next);
      setConsent(saved);
    } catch (error) {
      setFeedback({
        type: 'error',
        message: extractErrorMessage(error, 'Không thể lưu trạng thái đồng ý vào Firebase.'),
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

  const handleGeneratePlan = async () => {
    if (!firebaseUser) return;
    if (!consent.aiHealthDataConsent) {
      setFeedback({
        type: 'error',
        message: 'Vui lòng đánh dấu đồng ý chia sẻ thông tin sức khỏe đã tối giản cho AI ở tab Mục tiêu.',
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
          message: 'Vui lòng hoàn thành và lưu Hồ sơ người dùng (M01) trước khi tạo lịch tập.',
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

      const res = await apiFetch<{ plan: WorkoutPlanData }>('/api/plans/generate', firebaseUser, {
        method: 'POST',
        body: JSON.stringify({
          aiConsent: consent.aiHealthDataConsent,
          guardianConsent: consent.guardianConsentConfirmed,
          medicalClearanceAcknowledged: consent.medicalClearanceAcknowledged,
          consentPolicyVersion: consent.policyVersion || CONSENT_POLICY_VERSION,
          profile: currentProfile,
          goal: currentGoal,
          versionNumber: nextVersionNumber,
          parentPlanId,
          revisionReason: effectiveRevisionReason,
        }),
      });

      const persistedPlan = await firestoreClientRepository.saveWorkoutPlan(firebaseUser.uid, {
        ...res.plan,
        versionNumber: res.plan.versionNumber ?? nextVersionNumber,
        parentPlanId: res.plan.parentPlanId ?? parentPlanId,
        revisionReason: res.plan.revisionReason || effectiveRevisionReason,
      });
      setLatestPlan(persistedPlan);
      setPlanHistory((prev) => [persistedPlan, ...prev.filter((p) => p.id !== persistedPlan.id)]);
      setRevisionReason('');
      setActiveTab('today');
      setFeedback({
        type: 'success',
        message: persistedPlan.cautiousMode
          ? `Đã tạo chiến lược v${persistedPlan.versionNumber ?? nextVersionNumber} theo Chế độ thận trọng và lưu vào Firebase.`
          : `Đã tạo và lưu chiến lược v${persistedPlan.versionNumber ?? nextVersionNumber} vào Firebase thành công.`,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: extractErrorMessage(error, 'Không thể tạo chiến lược tập luyện.'),
      });
    } finally {
      setIsGeneratingPlan(false);
    }
  };

  const handleToggleDayComplete = async (planId: number, dayIndex: number) => {
    if (!firebaseUser) return;
    const targetPlan =
      (latestPlan && latestPlan.id === planId ? latestPlan : null) ??
      planHistory.find((p) => p.id === planId) ??
      null;
    if (!targetPlan) return;
    setTogglingDayIndex(dayIndex);
    setFeedback(null);
    try {
      const updated = await firestoreClientRepository.togglePlanDay(
        firebaseUser.uid,
        targetPlan,
        dayIndex
      );
      if (latestPlan?.id === updated.id) {
        setLatestPlan(updated);
      }
      setPlanHistory((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    } catch (error) {
      setFeedback({
        type: 'error',
        message: extractErrorMessage(error, 'Không thể cập nhật tiến độ buổi tập.'),
      });
    } finally {
      setTogglingDayIndex(null);
    }
  };

  const handleSaveDailyGoal = async (title: string): Promise<boolean> => {
    if (!firebaseUser) return false;
    setIsSavingDailyGoal(true);
    setFeedback(null);
    try {
      const todayKey = getTodayDateKey();
      const preserveCompleted =
        dailyGoal && dailyGoal.dateKey === todayKey && dailyGoal.title === title
          ? dailyGoal.completed
          : false;
      const saved = await firestoreClientRepository.saveDailyGoal(firebaseUser.uid, {
        dateKey: todayKey,
        title,
        completed: preserveCompleted,
      });
      setDailyGoal(saved);
      setMonthlyDailyGoals((prev) =>
        [...prev.filter((g) => g.dateKey !== saved.dateKey), saved].sort((a, b) =>
          a.dateKey.localeCompare(b.dateKey)
        )
      );
      setAllDailyGoals((prev) =>
        [...prev.filter((g) => g.dateKey !== saved.dateKey), saved].sort((a, b) =>
          b.dateKey.localeCompare(a.dateKey)
        )
      );
      setFeedback({
        type: 'success',
        message: 'Đã lưu mục tiêu nhỏ hôm nay vào Firebase.',
      });
      return true;
    } catch (error) {
      setFeedback({
        type: 'error',
        message: extractErrorMessage(error, 'Không thể lưu mục tiêu hôm nay vào Firebase.'),
      });
      return false;
    } finally {
      setIsSavingDailyGoal(false);
    }
  };

  const handleToggleDailyGoal = async () => {
    if (!firebaseUser || !dailyGoal) return;
    setIsTogglingDailyGoal(true);
    setFeedback(null);
    try {
      const updated = await firestoreClientRepository.toggleDailyGoal(firebaseUser.uid, dailyGoal);
      setDailyGoal(updated);
      setMonthlyDailyGoals((prev) =>
        [...prev.filter((g) => g.dateKey !== updated.dateKey), updated].sort((a, b) =>
          a.dateKey.localeCompare(b.dateKey)
        )
      );
      setAllDailyGoals((prev) =>
        [...prev.filter((g) => g.dateKey !== updated.dateKey), updated].sort((a, b) =>
          b.dateKey.localeCompare(a.dateKey)
        )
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
        message: extractErrorMessage(error, 'Không thể cập nhật trạng thái mục tiêu hôm nay.'),
      });
    } finally {
      setIsTogglingDailyGoal(false);
    }
  };

  const handleSaveSmartwatchConnection = async (
    input: Partial<SmartwatchConnectionData>
  ): Promise<boolean> => {
    if (!firebaseUser) return false;
    setIsSavingSmartwatch(true);
    try {
      const saved = await firestoreClientRepository.saveSmartwatchConnection(
        firebaseUser.uid,
        input
      );
      setSmartwatchConnection(saved);
      return true;
    } catch (error) {
      setFeedback({
        type: 'error',
        message: extractErrorMessage(
          error,
          'Không thể lưu cấu hình đồng hồ thông minh vào Firebase.'
        ),
      });
      return false;
    } finally {
      setIsSavingSmartwatch(false);
    }
  };

  const isFocusModeActive =
    isTodayFocusMode &&
    activeTab === 'today' &&
    Boolean(firebaseUser) &&
    Boolean(latestPlan) &&
    !isBootstrapping;

  useEffect(() => {
    if (activeTab !== 'today' || !latestPlan || !firebaseUser) {
      setIsTodayFocusMode(false);
    }
  }, [activeTab, latestPlan, firebaseUser]);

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

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F7F8] dark:bg-[#0B1117] text-slate-900 dark:text-slate-100 flex items-center justify-center px-4">
        <div className="text-sm text-slate-600 dark:text-slate-400 font-medium">
          Đang khởi tạo ứng dụng...
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <AuthGate
        heroImageUrl={HERO_IMAGE_PATH}
        onSignIn={handleSignIn}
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
          <div className="max-w-4xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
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
                Mục tiêu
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
                Hồ sơ
              </button>
            </nav>

            <button
              type="button"
              onClick={() => setIsQuickSheetOpen(true)}
              aria-label="Mở bảng cài đặt hiển thị và tài khoản"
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
        className={`max-w-4xl mx-auto px-4 sm:px-6 pb-6 space-y-4 ${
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
            {feedback.message}
          </AlertBanner>
        )}

        {isBootstrapping ? (
          <AppBootstrapSkeleton />
        ) : (
          <>
            {activeTab === 'today' && (
              <TodayTab
                uid={firebaseUser.uid}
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
              />
            )}

            {activeTab === 'profile' && (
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
            )}

            {activeTab === 'goal' && (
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
          <div className="max-w-4xl mx-auto grid grid-cols-4 h-16">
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
                Hồ sơ
              </span>
            </button>
          </div>
        </nav>
      )}

      <BottomSheet
        open={isQuickSheetOpen}
        onClose={() => setIsQuickSheetOpen(false)}
        title="Hiển thị & Tùy chọn nhanh"
        subtitle={
          firebaseUser.email
            ? `Đang đăng nhập · ${firebaseUser.email}`
            : 'Cài đặt giao diện và thao tác nhanh trên di động'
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
            <span>Đăng xuất tài khoản</span>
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
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Tự động đồng bộ màu nền, độ tương phản văn bản và biểu đồ theo lựa chọn của bạn.
          </p>
        </div>

        {latestPlan && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Thao tác nhanh buổi tập
            </p>
            <Button
              variant="primary"
              size="lg"
              fullWidth
              onClick={() => {
                setIsQuickSheetOpen(false);
                setActiveTab('today');
                setIsTodayFocusMode(true);
              }}
            >
              <Maximize2 className="w-4 h-4" />
              <span>Vào Chế độ tập trung ngay</span>
            </Button>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
