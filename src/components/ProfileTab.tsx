import { ArrowRight, Bell, Check, Clock, Monitor, Moon, ShieldAlert, Sun } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext.tsx';
import {
  computeNextReminderDate,
  formatTimeRemaining,
  type BrowserNotificationPermission,
} from '../lib/browserReminder.ts';
import type { ReminderSettings } from '../lib/firestoreReminder.ts';
import type { ThemeMode } from '../lib/theme.ts';
import {
  EQUIPMENT_LABELS,
  FITNESS_LEVEL_LABELS,
  HEALTH_LIMITATION_OPTIONS,
  evaluateBmi,
  evaluateCautionStatus,
  type EquipmentOption,
  type FitnessLevel,
  type ProfileData,
} from '../shared/types.ts';
import { Button, SegmentedControl, SurfaceCard } from './ui/DesignSystem.tsx';
import { DeleteAllDataSection } from './DeleteAllDataSection.tsx';
import type { AccountDataDeletionReport } from '../lib/accountDataDeletion.ts';

interface ProfileTabProps {
  form: ProfileData;
  onChange: (next: ProfileData) => void;
  onSave: () => Promise<void>;
  onSaveAndContinue: () => Promise<void>;
  isSaving: boolean;
  hasUnsavedChanges: boolean;
  lastSavedAt?: string;
  reminderForm: ReminderSettings;
  onReminderChange: (next: ReminderSettings) => void;
  onSaveReminder: () => Promise<void>;
  isSavingReminder: boolean;
  hasUnsavedReminder: boolean;
  reminderSyncedAt?: string;
  notificationPermission: BrowserNotificationPermission;
  onRequestNotificationPermission: () => Promise<void>;
  onTestReminder: () => void;
  onDeleteAllData?: () => Promise<AccountDataDeletionReport>;
}

const DAYS_OPTIONS = [1, 2, 3, 4, 5, 6, 7];

const INPUT_CLASS =
  'w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#1A2430] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-[#121A23] focus:border-teal-700 dark:focus:border-teal-400 focus:outline-none transition-colors';

export function ProfileTab({
  form,
  onChange,
  onSave,
  onSaveAndContinue,
  isSaving,
  hasUnsavedChanges,
  lastSavedAt,
  reminderForm,
  onReminderChange,
  onSaveReminder,
  isSavingReminder,
  hasUnsavedReminder,
  reminderSyncedAt,
  notificationPermission,
  onRequestNotificationPermission,
  onTestReminder,
  onDeleteAllData,
}: ProfileTabProps) {
  const { mode: themeMode, setMode: setThemeMode } = useTheme();
  const bmiEval = evaluateBmi(form.weightKg, form.heightCm, form.age);
  const caution = evaluateCautionStatus(
    form.age,
    form.healthLimitations,
    form.healthNotes,
    form.weightKg,
    form.heightCm
  );
  const nextReminder = reminderForm.reminderEnabled
    ? computeNextReminderDate(reminderForm.reminderTime)
    : null;

  const permissionLabel =
    notificationPermission === 'granted'
      ? 'Đã cấp quyền thông báo'
      : notificationPermission === 'denied'
        ? 'Trình duyệt đang chặn thông báo'
        : notificationPermission === 'unsupported'
          ? 'Trình duyệt không hỗ trợ Notification API'
          : 'Chưa cấp quyền thông báo trình duyệt';

  const toggleLimitation = (item: string) => {
    const exists = form.healthLimitations.includes(item);
    const nextList = exists
      ? form.healthLimitations.filter((x) => x !== item)
      : [...form.healthLimitations, item];
    onChange({ ...form, healthLimitations: nextList });
  };

  return (
    <div className="space-y-5">
      <SurfaceCard>
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              01. Hồ sơ người dùng
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Dữ liệu thể chất giúp AI tính đúng khối lượng và ngưỡng an toàn.
            </p>
          </div>
          {lastSavedAt && !hasUnsavedChanges && (
            <span className="text-xs text-teal-700 dark:text-teal-400 font-medium whitespace-nowrap">
              Đã lưu hồ sơ
            </span>
          )}
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label
              htmlFor="fullName"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Họ và tên
            </label>
            <input
              id="fullName"
              type="text"
              value={form.fullName}
              onChange={(e) => onChange({ ...form, fullName: e.target.value })}
              placeholder="Ví dụ: Nguyễn Minh Anh"
              maxLength={80}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label
              htmlFor="age"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Độ tuổi
            </label>
            <input
              id="age"
              type="number"
              inputMode="numeric"
              min={10}
              max={100}
              value={form.age || ''}
              onChange={(e) =>
                onChange({ ...form, age: e.target.value === '' ? 0 : Number(e.target.value) })
              }
              className={`${INPUT_CLASS} font-mono-num`}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="weightKg"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Cân nặng (kg)
              </label>
              <input
                id="weightKg"
                type="number"
                inputMode="decimal"
                step="0.5"
                min={25}
                max={250}
                value={form.weightKg || ''}
                onChange={(e) =>
                  onChange({
                    ...form,
                    weightKg: e.target.value === '' ? 0 : Number(e.target.value),
                  })
                }
                className={`${INPUT_CLASS} font-mono-num`}
              />
            </div>

            <div>
              <label
                htmlFor="heightCm"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Chiều cao (cm)
              </label>
              <input
                id="heightCm"
                type="number"
                inputMode="decimal"
                step="1"
                min={100}
                max={230}
                value={form.heightCm || ''}
                onChange={(e) =>
                  onChange({
                    ...form,
                    heightCm: e.target.value === '' ? 0 : Number(e.target.value),
                  })
                }
                className={`${INPUT_CLASS} font-mono-num`}
              />
            </div>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
            <span>Chỉ số BMI tham khảo:</span>
            {bmiEval.value !== null ? (
              <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                {bmiEval.value}
              </span>
            ) : (
              <span className="font-medium text-amber-700 dark:text-amber-400">
                Chưa đủ dữ liệu
              </span>
            )}
            <span aria-hidden="true">·</span>
            <span className="font-medium text-slate-800 dark:text-slate-200">
              {bmiEval.category}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {bmiEval.guidance}
          </p>
        </div>
      </SurfaceCard>

      <SurfaceCard className="space-y-5">
        <div>
          <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2.5">
            Trình độ hiện tại
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(Object.keys(FITNESS_LEVEL_LABELS) as FitnessLevel[]).map((levelKey) => {
              const info = FITNESS_LEVEL_LABELS[levelKey];
              const active = form.fitnessLevel === levelKey;
              return (
                <button
                  key={levelKey}
                  type="button"
                  onClick={() => onChange({ ...form, fitnessLevel: levelKey })}
                  className={`min-h-[52px] text-left rounded-xl border px-3.5 py-2.5 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400 ${
                    active
                      ? 'border-teal-700 dark:border-teal-500 bg-teal-50/80 dark:bg-teal-950/50 text-slate-900 dark:text-slate-100'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#16202B] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{info.label}</span>
                    {active && <Check className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    {info.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Số ngày tập mỗi tuần
            </span>
            <span className="text-xs font-mono-num font-semibold text-teal-700 dark:text-teal-400">
              {form.daysPerWeek} buổi / tuần
            </span>
          </div>
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {DAYS_OPTIONS.map((dayCount) => {
              const active = form.daysPerWeek === dayCount;
              return (
                <button
                  key={dayCount}
                  type="button"
                  onClick={() => onChange({ ...form, daysPerWeek: dayCount })}
                  className={`min-h-[44px] rounded-xl font-mono-num text-sm font-semibold border transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400 ${
                    active
                      ? 'bg-teal-700 dark:bg-teal-600 border-teal-700 dark:border-teal-500 text-white'
                      : 'bg-white dark:bg-[#16202B] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  {dayCount}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2.5">
            Dụng cụ có sẵn
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(Object.keys(EQUIPMENT_LABELS) as EquipmentOption[]).map((eqKey) => {
              const info = EQUIPMENT_LABELS[eqKey];
              const active = form.equipment === eqKey;
              return (
                <button
                  key={eqKey}
                  type="button"
                  onClick={() => onChange({ ...form, equipment: eqKey })}
                  className={`min-h-[52px] text-left rounded-xl border px-3.5 py-2.5 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400 ${
                    active
                      ? 'border-teal-700 dark:border-teal-500 bg-teal-50/80 dark:bg-teal-950/50 text-slate-900 dark:text-slate-100'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#16202B] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{info.label}</span>
                    {active && <Check className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    {info.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </SurfaceCard>

      <SurfaceCard>
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Giới hạn sức khỏe & Chấn thương
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Chọn tất cả tình trạng hiện có (nếu không có, hãy để trống).
          </p>
        </div>

        <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
          {HEALTH_LIMITATION_OPTIONS.map((item) => {
            const active = form.healthLimitations.includes(item);
            return (
              <button
                key={item}
                type="button"
                onClick={() => toggleLimitation(item)}
                className={`min-h-[44px] flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left text-sm transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400 ${
                  active
                    ? 'border-amber-600 dark:border-amber-500 bg-amber-50 dark:bg-amber-950/45 text-amber-950 dark:text-amber-100 font-medium'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#16202B] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <span className="truncate">{item}</span>
                <span
                  className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                    active
                      ? 'bg-amber-600 border-amber-600 text-white'
                      : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-[#121A23]'
                  }`}
                >
                  {active && <Check className="w-3.5 h-3.5" />}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-4">
          <label
            htmlFor="healthNotes"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
          >
            Ghi chú sức khỏe bổ sung (tùy chọn)
          </label>
          <textarea
            id="healthNotes"
            rows={2}
            value={form.healthNotes}
            onChange={(e) => onChange({ ...form, healthNotes: e.target.value })}
            maxLength={500}
            placeholder="Ví dụ: Đau nhẹ cổ chân phải khi chạy nhanh, mới mổ dây chằng 6 tháng..."
            className={`${INPUT_CLASS} resize-none`}
          />
        </div>

        {caution.cautiousMode && (
          <div
            role="status"
            className="mt-4 rounded-2xl border border-amber-300 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/40 p-4 text-amber-950 dark:text-amber-100"
          >
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed">
                <p className="font-semibold text-sm text-amber-950 dark:text-amber-100">
                  Chế độ thận trọng sẽ được tự động kích hoạt
                </p>
                <ul className="mt-1.5 space-y-1 list-disc list-inside text-amber-900 dark:text-amber-200/90">
                  {caution.cautionReasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </SurfaceCard>

      {/* Display Theme Preference Section */}
      <SurfaceCard ariaLabel="Cài đặt giao diện hiển thị" className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Giao diện hiển thị (Sáng / Tối)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Tối ưu đọc rõ ngoài trời vào ban ngày hoặc dịu mắt khi tập buổi tối.
            </p>
          </div>
          <SegmentedControl<ThemeMode>
            ariaLabel="Chọn giao diện Sáng, Tối hoặc theo hệ thống"
            value={themeMode}
            onChange={setThemeMode}
            options={[
              { value: 'light', label: 'Sáng', icon: <Sun className="w-3.5 h-3.5" /> },
              { value: 'dark', label: 'Tối', icon: <Moon className="w-3.5 h-3.5" /> },
              { value: 'system', label: 'Hệ thống', icon: <Monitor className="w-3.5 h-3.5" /> },
            ]}
          />
        </div>
      </SurfaceCard>

      <SurfaceCard className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Nhắc nhở tập luyện hàng ngày
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Đặt giờ nhắc cố định qua trình duyệt và lưu trực tiếp vào kho Google Drive của bạn.
            </p>
          </div>
          {reminderSyncedAt && !hasUnsavedReminder && (
            <span className="text-xs text-teal-700 dark:text-teal-400 font-medium whitespace-nowrap">
              Đã lưu cài đặt
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Bật nhắc nhở hàng ngày
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {reminderForm.reminderEnabled
                ? 'Nhắc nhở tự động kích hoạt mỗi ngày khi trình duyệt mở.'
                : 'Đang tắt nhắc nhở hàng ngày.'}
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={reminderForm.reminderEnabled}
            aria-label="Bật hoặc tắt nhắc nhở tập luyện hàng ngày"
            onClick={() =>
              onReminderChange({
                ...reminderForm,
                reminderEnabled: !reminderForm.reminderEnabled,
              })
            }
            className={`relative inline-flex min-h-[44px] min-w-[56px] items-center rounded-xl px-1.5 transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400 ${
              reminderForm.reminderEnabled
                ? 'bg-teal-700 dark:bg-teal-600 justify-end'
                : 'bg-slate-200 dark:bg-slate-700 justify-start'
            }`}
          >
            <span className="w-6 h-6 rounded-lg bg-white shadow-sm block" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label
              htmlFor="reminderTime"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Thời gian nhắc mỗi ngày
            </label>
            <div className="relative">
              <Clock className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="reminderTime"
                type="time"
                value={reminderForm.reminderTime}
                onChange={(e) =>
                  onReminderChange({
                    ...reminderForm,
                    reminderTime: e.target.value,
                  })
                }
                className={`${INPUT_CLASS} pl-10 font-mono-num`}
              />
            </div>
          </div>

          <div className="flex flex-col justify-center space-y-1 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>Múi giờ:</span>
              <span className="font-mono-num font-medium text-slate-800 dark:text-slate-200">
                {reminderForm.timezone}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>Trạng thái quyền:</span>
              <span
                className={`font-medium ${
                  notificationPermission === 'granted'
                    ? 'text-teal-700 dark:text-teal-400'
                    : notificationPermission === 'denied'
                      ? 'text-rose-700 dark:text-rose-400'
                      : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {permissionLabel}
              </span>
            </div>
            {nextReminder && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>Lần nhắc tiếp theo:</span>
                <span className="font-mono-num font-semibold text-slate-800 dark:text-slate-200">
                  {reminderForm.reminderTime} · {formatTimeRemaining(nextReminder)}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 pt-2">
          {notificationPermission === 'default' && (
            <button
              type="button"
              onClick={onRequestNotificationPermission}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-teal-700 dark:border-teal-500 bg-teal-50 dark:bg-teal-950/50 hover:bg-teal-100 dark:hover:bg-teal-900/50 text-teal-800 dark:text-teal-200 text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
            >
              <Bell className="w-4 h-4" />
              <span>Cấp quyền thông báo trình duyệt</span>
            </button>
          )}

          <Button variant="secondary" size="md" onClick={onTestReminder}>
            <Bell className="w-4 h-4" />
            <span>Gửi thử thông báo</span>
          </Button>

          <button
            type="button"
            onClick={onSaveReminder}
            disabled={isSavingReminder}
            className="sm:ml-auto min-h-[44px] px-5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors disabled:opacity-60"
          >
            <span>{isSavingReminder ? 'Đang lưu...' : 'Lưu cài đặt nhắc nhở'}</span>
          </button>
        </div>

        {notificationPermission === 'denied' && (
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Thông báo hệ thống đang bị trình duyệt chặn. Bạn vẫn có thể lưu giờ nhắc vào Google Drive của mình và nhận nhắc nhở trực tiếp trên giao diện khi mở ứng dụng.
          </p>
        )}
      </SurfaceCard>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <Button
          variant="secondary"
          size="lg"
          onClick={onSave}
          disabled={isSaving}
          className="flex-1"
        >
          {isSaving ? 'Đang lưu...' : 'Lưu hồ sơ'}
        </Button>

        <Button
          variant="primary"
          size="lg"
          onClick={onSaveAndContinue}
          disabled={isSaving}
          className="flex-1"
        >
          <span>Lưu & Thiết lập mục tiêu</span>
          <ArrowRight className="w-4 h-4" />
        </Button>
      </div>

      {onDeleteAllData && <DeleteAllDataSection onDeleteAllData={onDeleteAllData} />}
    </div>
  );
}
