import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Dumbbell,
  Flame,
  Footprints,
  Home,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  CONSENT_POLICY_VERSION,
  EQUIPMENT_LABELS,
  FITNESS_LEVEL_LABELS,
  GOAL_LABELS,
  HEALTH_LIMITATION_OPTIONS,
  SPORT_LABELS,
  TIME_SLOT_LABELS,
  evaluateSafetyProfile,
  type ConsentRecord,
  type EquipmentOption,
  type FitnessLevel,
  type GoalData,
  type GoalType,
  type PreferredTimeSlot,
  type ProfileData,
  type SportOption,
} from '../shared/types.ts';
import { buildDefaultGoalForSprint2, normalizeSportsList } from '../services/strategyEngineV2.ts';
import { AlertBanner, Button, SurfaceCard } from './ui/DesignSystem.tsx';

interface QuickOnboardingWizardProps {
  initialProfile: ProfileData;
  initialGoal: GoalData;
  initialConsent: ConsentRecord;
  isGenerating: boolean;
  generationStageText?: string;
  onCompleteOnboarding: (payload: {
    profile: ProfileData;
    goal: GoalData;
    consent: ConsentRecord;
  }) => Promise<void>;
  onOpenDetailedSetup: () => void;
}

const SPORT_CARDS: Array<{
  id: SportOption;
  title: string;
  desc: string;
  imageUrl: string;
  icon: typeof Footprints;
}> = [
  {
    id: 'home_workout',
    title: 'Tập tại nhà',
    desc: 'Không cần phòng gym, chỉ cần 2m² và 20–35 phút mỗi buổi.',
    imageUrl: '/src/assets/images/guide_squat_form_1796743315854.jpg',
    icon: Home,
  },
  {
    id: 'running',
    title: 'Chạy bộ',
    desc: 'Rèn nhịp tim Zone 2, sức bền và kỷ luật bước ra khỏi cửa.',
    imageUrl: '/src/assets/images/guide_running_stride_1796743429326.jpg',
    icon: Footprints,
  },
  {
    id: 'gym',
    title: 'Phòng gym',
    desc: 'Tăng sức mạnh toàn thân kiểm soát với máy và tạ vừa sức.',
    imageUrl: '/src/assets/images/guide_row_strength_1796743338762.jpg',
    icon: Dumbbell,
  },
];

const DURATION_OPTIONS = [4, 6, 8, 12];
const DAYS_OPTIONS = [2, 3, 4, 5, 6];
const TIME_SLOT_OPTIONS: PreferredTimeSlot[] = ['morning', 'noon', 'evening'];

export function QuickOnboardingWizard({
  initialProfile,
  initialGoal,
  initialConsent,
  isGenerating,
  generationStageText,
  onCompleteOnboarding,
  onOpenDetailedSetup,
}: QuickOnboardingWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [selectedSports, setSelectedSports] = useState<SportOption[]>(() =>
    normalizeSportsList(initialGoal.sport, initialGoal.sports)
  );
  const [goalType, setGoalType] = useState<GoalType>(initialGoal.goalType);
  const [durationWeeks, setDurationWeeks] = useState<number>(initialGoal.durationWeeks || 8);

  const [fullName, setFullName] = useState<string>(initialProfile.fullName || '');
  const [age, setAge] = useState<number>(initialProfile.age || 26);
  const [weightKg, setWeightKg] = useState<number>(initialProfile.weightKg || 65);
  const [heightCm, setHeightCm] = useState<number>(initialProfile.heightCm || 170);
  const [fitnessLevel, setFitnessLevel] = useState<FitnessLevel>(initialProfile.fitnessLevel);
  const [equipment, setEquipment] = useState<EquipmentOption>(initialProfile.equipment);
  const [healthLimitations, setHealthLimitations] = useState<string[]>(
    initialProfile.healthLimitations ?? []
  );

  const [daysPerWeek, setDaysPerWeek] = useState<number>(
    Math.max(2, Math.min(6, initialProfile.daysPerWeek || 3))
  );
  const [preferredTimeSlot, setPreferredTimeSlot] = useState<PreferredTimeSlot>(
    initialGoal.schedulePreferences?.preferredTimeSlot ?? 'evening'
  );
  const [minutesPerSessionBudget, setMinutesPerSessionBudget] = useState<number>(
    initialGoal.schedulePreferences?.minutesPerSessionBudget ?? 35
  );

  const [aiHealthDataConsent, setAiHealthDataConsent] = useState<boolean>(
    initialConsent.aiHealthDataConsent
  );
  const [guardianConsentConfirmed, setGuardianConsentConfirmed] = useState<boolean>(
    initialConsent.guardianConsentConfirmed
  );
  const [medicalClearanceAcknowledged, setMedicalClearanceAcknowledged] = useState<boolean>(
    initialConsent.medicalClearanceAcknowledged
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const safetyPreview = useMemo(
    () =>
      evaluateSafetyProfile({
        age: Number.isFinite(age) ? age : 26,
        weightKg: Number.isFinite(weightKg) ? weightKg : 65,
        heightCm: Number.isFinite(heightCm) ? heightCm : 170,
        fitnessLevel,
        daysPerWeek,
        healthLimitations,
        healthNotes: '',
      }),
    [age, weightKg, heightCm, fitnessLevel, daysPerWeek, healthLimitations]
  );

  const toggleSport = (sportId: SportOption) => {
    setSelectedSports((prev) => {
      if (prev.includes(sportId)) {
        if (prev.length === 1) return prev;
        return prev.filter((s) => s !== sportId);
      }
      return [...prev, sportId];
    });
    if (sportId === 'gym' && equipment === 'none') {
      setEquipment('gym');
    }
  };

  const toggleLimitation = (item: string) => {
    setHealthLimitations((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const handleNextFromStep2 = () => {
    if (!Number.isInteger(age) || age < 10 || age > 100) {
      setLocalError('Độ tuổi cần nằm trong khoảng 10 đến 100.');
      return;
    }
    if (!Number.isFinite(weightKg) || weightKg < 25 || weightKg > 250) {
      setLocalError('Cân nặng cần nằm trong khoảng 25 đến 250 kg.');
      return;
    }
    if (!Number.isFinite(heightCm) || heightCm < 100 || heightCm > 230) {
      setLocalError('Chiều cao cần nằm trong khoảng 100 đến 230 cm.');
      return;
    }
    setLocalError(null);
    setStep(3);
  };

  const handleFinish = async () => {
    if (!aiHealthDataConsent) {
      setLocalError(
        'Vui lòng tích chọn đồng ý gửi thông số thể chất đã ẩn danh (không kèm họ tên/email) để Gemini AI thiết kế lịch tập.'
      );
      return;
    }
    if (safetyPreview.isMinor && !guardianConsentConfirmed) {
      setLocalError(
        'Người dưới 18 tuổi bắt buộc có xác nhận đồng ý và giám sát của phụ huynh / người giám hộ.'
      );
      return;
    }
    if (safetyPreview.requiresMedicalClearance && !medicalClearanceAcknowledged) {
      setLocalError(
        'Vui lòng xác nhận đã nắm khuyến nghị tham khảo ý kiến bác sĩ / chuyên gia y tế trước khi tập.'
      );
      return;
    }
    setLocalError(null);

    const primarySport = selectedSports[0] ?? 'home_workout';
    const nextProfile: ProfileData = {
      ...initialProfile,
      fullName: fullName.trim() || initialProfile.fullName || 'Học viên kỷ luật',
      age: Math.round(age),
      weightKg: Math.round(weightKg * 10) / 10,
      heightCm: Math.round(heightCm * 10) / 10,
      fitnessLevel,
      daysPerWeek,
      equipment,
      healthLimitations,
      healthNotes: initialProfile.healthNotes ?? '',
      updatedAt: new Date().toISOString(),
    };

    const baseGoal = buildDefaultGoalForSprint2({
      sport: primarySport,
      sports: selectedSports,
      goalType,
      durationWeeks,
    });

    const nextGoal: GoalData = {
      ...baseGoal,
      schedulePreferences: {
        ...baseGoal.schedulePreferences!,
        preferredTimeSlot,
        minutesPerSessionBudget,
      },
      updatedAt: new Date().toISOString(),
    };

    const nextConsent: ConsentRecord = {
      policyVersion: CONSENT_POLICY_VERSION,
      aiHealthDataConsent,
      guardianConsentConfirmed: safetyPreview.isMinor ? guardianConsentConfirmed : false,
      medicalClearanceAcknowledged: safetyPreview.requiresMedicalClearance
        ? medicalClearanceAcknowledged
        : false,
      updatedAt: new Date().toISOString(),
    };

    await onCompleteOnboarding({
      profile: nextProfile,
      goal: nextGoal,
      consent: nextConsent,
    });
  };

  return (
    <SurfaceCard ariaLabel="Thiết lập nhanh 3 bước 30 giây" className="space-y-5">
      {/* Compact Header & 3-step Progress */}
      <div className="space-y-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-teal-700 dark:text-teal-400 font-semibold">
            <Sparkles className="w-4 h-4" />
            <span>Thiết lập nhanh 30 giây</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">Bước {step}/3</span>
          </div>
          <button
            type="button"
            onClick={onOpenDetailedSetup}
            className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 underline underline-offset-2 cursor-pointer"
          >
            Chuyển sang biểu mẫu chi tiết
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2" aria-hidden="true">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-colors ${
                idx <= step ? 'bg-teal-600 dark:bg-teal-500' : 'bg-slate-200 dark:bg-slate-800'
              }`}
            />
          ))}
        </div>

        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            {step === 1 && 'Bạn muốn rèn kỷ luật với môn nào & mục tiêu gì?'}
            {step === 2 && 'Thể trạng hiện tại & điểm cần bảo vệ của bạn'}
            {step === 3 && 'Chốt lịch thực tế & để Gemini AI tạo lộ trình 1 chạm'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
            {step === 1 &&
              'Chọn 1 hoặc kết hợp nhiều môn. Ứng dụng sẽ xây lộ trình an toàn và minh họa từng bài tập.'}
            {step === 2 &&
              'Bộ quy tắc an toàn độc lập tự động kiểm tra khớp, độ tuổi và giới hạn tải tập cho bạn.'}
            {step === 3 &&
              'Không cần copy/paste. Nhấn 1 nút để AI tạo chiến lược và tự lưu thẳng vào kho riêng của bạn.'}
          </p>
        </div>
      </div>

      {localError && (
        <AlertBanner tone="danger" onDismiss={() => setLocalError(null)}>
          {localError}
        </AlertBanner>
      )}

      {/* STEP 1: Sport(s) & Goal */}
      {step === 1 && (
        <div className="space-y-5">
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              1. Chọn bộ môn tập luyện (có thể chọn nhiều môn)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {SPORT_CARDS.map((card) => {
                const selected = selectedSports.includes(card.id);
                const Icon = card.icon;
                return (
                  <button
                    key={card.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleSport(card.id)}
                    className={`group relative text-left rounded-2xl overflow-hidden border transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600 ${
                      selected
                        ? 'border-teal-600 dark:border-teal-400 ring-2 ring-teal-600/20 dark:ring-teal-400/25'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="relative h-28 w-full bg-slate-900 overflow-hidden">
                      <img
                        src={card.imageUrl}
                        alt={card.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover opacity-85 group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent" />
                      <div className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full flex items-center justify-center border bg-white/90 dark:bg-slate-900/90 border-white/60">
                        {selected ? (
                          <Check className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" strokeWidth={3} />
                        ) : (
                          <Icon className="w-3.5 h-3.5 text-slate-500" />
                        )}
                      </div>
                      <p className="absolute bottom-2.5 left-3 text-sm font-bold text-white">
                        {card.title}
                      </p>
                    </div>
                    <div className="p-3 bg-white dark:bg-[#16202B]">
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {card.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              2. Mục tiêu trọng tâm
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(['weight_loss', 'muscle_gain', 'endurance'] as GoalType[]).map((g) => {
                const selected = goalType === g;
                const info = GOAL_LABELS[g];
                return (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setGoalType(g)}
                    className={`min-h-[64px] p-3.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-teal-600 dark:border-teal-400 bg-teal-50/70 dark:bg-teal-950/40'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#16202B] hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center justify-between gap-2">
                      <span>{info.label}</span>
                      {selected && <Flame className="w-4 h-4 text-teal-700 dark:text-teal-400" />}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{info.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              3. Thời hạn cam kết lộ trình
            </p>
            <div className="grid grid-cols-4 gap-2">
              {DURATION_OPTIONS.map((weeks) => {
                const selected = durationWeeks === weeks;
                return (
                  <button
                    key={weeks}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setDurationWeeks(weeks)}
                    className={`min-h-[44px] rounded-xl border text-xs sm:text-sm font-mono-num font-bold transition-colors cursor-pointer ${
                      selected
                        ? 'bg-teal-700 dark:bg-teal-600 text-white border-teal-700 dark:border-teal-500'
                        : 'bg-white dark:bg-[#16202B] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {weeks} tuần
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <Button variant="primary" size="lg" onClick={() => setStep(2)}>
              <span>Tiếp theo: Thể trạng & An toàn</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {/* STEP 2: Level, Compact Metrics & Health Limitations */}
      {step === 2 && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="quick-name"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Tên gọi (chỉ lưu máy/Drive, không gửi AI)
              </label>
              <input
                id="quick-name"
                type="text"
                maxLength={80}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ví dụ: Minh Anh"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#16202B] text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="quick-age"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Tuổi (10–100)
              </label>
              <input
                id="quick-age"
                type="number"
                min={10}
                max={100}
                value={age}
                onChange={(e) => setAge(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#16202B] text-sm font-mono-num text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="quick-weight"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Cân (kg)
                </label>
                <input
                  id="quick-weight"
                  type="number"
                  min={25}
                  max={250}
                  value={weightKg}
                  onChange={(e) => setWeightKg(Number(e.target.value))}
                  className="w-full min-h-[44px] px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#16202B] text-sm font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="quick-height"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Cao (cm)
                </label>
                <input
                  id="quick-height"
                  type="number"
                  min={100}
                  max={230}
                  value={heightCm}
                  onChange={(e) => setHeightCm(Number(e.target.value))}
                  className="w-full min-h-[44px] px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#16202B] text-sm font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Trình độ tập luyện hiện tại
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(['beginner', 'intermediate', 'advanced'] as FitnessLevel[]).map((lvl) => {
                const selected = fitnessLevel === lvl;
                const info = FITNESS_LEVEL_LABELS[lvl];
                return (
                  <button
                    key={lvl}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setFitnessLevel(lvl)}
                    className={`min-h-[60px] p-3 rounded-2xl border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-teal-600 dark:border-teal-400 bg-teal-50/70 dark:bg-teal-950/40'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#16202B]'
                    }`}
                  >
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {info.label}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{info.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Dụng cụ hiện có
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(['none', 'home', 'gym'] as EquipmentOption[]).map((eq) => {
                const selected = equipment === eq;
                return (
                  <button
                    key={eq}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setEquipment(eq)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      selected
                        ? 'bg-teal-700 dark:bg-teal-600 text-white border-teal-700 dark:border-teal-500'
                        : 'bg-white dark:bg-[#16202B] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {EQUIPMENT_LABELS[eq].label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Có vấn đề sức khỏe / khớp cần hệ thống tự động giảm tải không? (tùy chọn)
            </p>
            <div className="flex flex-wrap gap-2">
              {HEALTH_LIMITATION_OPTIONS.map((item) => {
                const selected = healthLimitations.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleLimitation(item)}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? 'border-rose-500 dark:border-rose-400 bg-rose-50 dark:bg-rose-950/45 text-rose-900 dark:text-rose-100 font-semibold'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#16202B] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          {safetyPreview.cautiousMode && (
            <div className="rounded-xl bg-amber-50/80 dark:bg-amber-950/40 border border-amber-300/80 dark:border-amber-800 px-4 py-3 text-xs text-amber-950 dark:text-amber-100 flex items-start gap-2.5 leading-relaxed">
              <ShieldAlert className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Chế độ thận trọng sẽ tự động được bật</p>
                <p className="mt-0.5">
                  {safetyPreview.cautionReasons.slice(0, 2).join(' · ')}. Hệ thống tự lọc bỏ bài tập nhảy bật tác động mạnh và giữ tải tập an toàn.
                </p>
              </div>
            </div>
          )}

          <div className="pt-2 flex items-center justify-between gap-3">
            <Button variant="secondary" size="md" onClick={() => setStep(1)}>
              <ArrowLeft className="w-4 h-4" />
              <span>Quay lại</span>
            </Button>
            <Button variant="primary" size="lg" onClick={handleNextFromStep2}>
              <span>Tiếp theo: Lịch tập & Tạo AI</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {/* STEP 3: Schedule, Consent & 1-Tap AI Generate */}
      {step === 3 && (
        <div className="space-y-5">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              1. Bạn cam kết tập mấy buổi mỗi tuần?
            </p>
            <div className="grid grid-cols-5 gap-2">
              {DAYS_OPTIONS.map((days) => {
                const selected = daysPerWeek === days;
                return (
                  <button
                    key={days}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setDaysPerWeek(days)}
                    className={`min-h-[48px] rounded-xl border text-xs sm:text-sm font-mono-num font-bold transition-colors cursor-pointer ${
                      selected
                        ? 'bg-teal-700 dark:bg-teal-600 text-white border-teal-700 dark:border-teal-500'
                        : 'bg-white dark:bg-[#16202B] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {days} buổi
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                <span>2. Khung giờ dễ duy trì nhất</span>
              </p>
              <div className="grid grid-cols-3 gap-2">
                {TIME_SLOT_OPTIONS.map((slot) => {
                  const selected = preferredTimeSlot === slot;
                  const info = TIME_SLOT_LABELS[slot];
                  return (
                    <button
                      key={slot}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setPreferredTimeSlot(slot)}
                      className={`min-h-[52px] px-2 py-2 rounded-xl border text-center transition-colors cursor-pointer ${
                        selected
                          ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-600 dark:border-teal-400 text-teal-900 dark:text-teal-100'
                          : 'bg-white dark:bg-[#16202B] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <p className="text-xs font-bold">{info.label}</p>
                      <p className="text-[10px] font-mono-num opacity-75 mt-0.5">{info.window}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                3. Thời lượng mỗi buổi (phút)
              </p>
              <div className="grid grid-cols-3 gap-2">
                {[25, 35, 45].map((mins) => {
                  const selected = minutesPerSessionBudget === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setMinutesPerSessionBudget(mins)}
                      className={`min-h-[52px] rounded-xl border text-xs sm:text-sm font-mono-num font-bold transition-colors cursor-pointer ${
                        selected
                          ? 'bg-teal-700 dark:bg-teal-600 text-white border-teal-700 dark:border-teal-500'
                          : 'bg-white dark:bg-[#16202B] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {mins} phút
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Summary Strip */}
          <div className="rounded-2xl bg-slate-50 dark:bg-[#16202B] border border-slate-200/80 dark:border-slate-800 p-3.5 text-xs text-slate-700 dark:text-slate-300 space-y-1">
            <p className="font-bold text-slate-900 dark:text-slate-100">
              Tóm tắt cam kết của bạn
            </p>
            <p>
              {selectedSports.map((s) => SPORT_LABELS[s]?.label ?? s).join(' + ')} ·{' '}
              {GOAL_LABELS[goalType]?.label} ({durationWeeks} tuần) · {daysPerWeek} buổi/tuần · ~
              {minutesPerSessionBudget} phút/buổi
            </p>
          </div>

          {/* Required Versioned Safety Consents */}
          <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>Xác nhận quyền riêng tư & an toàn ({CONSENT_POLICY_VERSION})</span>
            </p>

            <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer leading-relaxed">
              <input
                type="checkbox"
                checked={aiHealthDataConsent}
                onChange={(e) => setAiHealthDataConsent(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-teal-700 shrink-0"
              />
              <span>
                Tôi đồng ý gửi thông số thể chất đã ẩn danh (<strong>không gửi họ tên, email</strong>) để Gemini AI xây dựng chiến lược và trả thẳng về kho cá nhân trên thiết bị / Google Drive của tôi.
              </span>
            </label>

            {safetyPreview.isMinor && (
              <label className="flex items-start gap-2.5 text-xs text-rose-900 dark:text-rose-200 bg-rose-50/70 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800 rounded-xl p-3 cursor-pointer leading-relaxed">
                <input
                  type="checkbox"
                  checked={guardianConsentConfirmed}
                  onChange={(e) => setGuardianConsentConfirmed(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded accent-rose-600 shrink-0"
                />
                <span>
                  Xác nhận có sự đồng ý và giám sát của phụ huynh / người giám hộ đối với người tập dưới 18 tuổi.
                </span>
              </label>
            )}

            {safetyPreview.requiresMedicalClearance && (
              <label className="flex items-start gap-2.5 text-xs text-amber-950 dark:text-amber-100 bg-amber-50/70 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 rounded-xl p-3 cursor-pointer leading-relaxed">
                <input
                  type="checkbox"
                  checked={medicalClearanceAcknowledged}
                  onChange={(e) => setMedicalClearanceAcknowledged(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded accent-amber-600 shrink-0"
                />
                <span>
                  Tôi đã nắm rõ khuyến nghị tham khảo ý kiến bác sĩ / chuyên gia y tế trước khi bắt đầu tập luyện với các yếu tố sức khỏe đã khai báo.
                </span>
              </label>
            )}
          </div>

          <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
            <Button
              variant="secondary"
              size="md"
              disabled={isGenerating}
              onClick={() => setStep(2)}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Quay lại</span>
            </Button>

            <Button
              variant="primary"
              size="lg"
              disabled={isGenerating}
              onClick={handleFinish}
              className="sm:min-w-[260px]"
            >
              <Sparkles className={`w-4 h-4 ${isGenerating ? 'animate-spin' : ''}`} />
              <span>
                {isGenerating
                  ? generationStageText || 'Gemini AI đang thiết kế & kiểm định an toàn...'
                  : 'Tạo lộ trình Gemini AI ngay'}
              </span>
            </Button>
          </div>
        </div>
      )}
    </SurfaceCard>
  );
}
