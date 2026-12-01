import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

const BUTTON_VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white border border-transparent',
  secondary:
    'bg-white hover:bg-slate-50 dark:bg-[#121A23] dark:hover:bg-[#1A2430] text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700',
  ghost:
    'bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-transparent',
  danger:
    'bg-rose-700 hover:bg-rose-800 dark:bg-rose-600 dark:hover:bg-rose-500 text-white border border-transparent',
};

const BUTTON_SIZE_CLASSES: Record<ButtonSize, string> = {
  md: 'min-h-[44px] px-4 py-2 text-xs',
  lg: 'min-h-[48px] px-5 py-3 text-sm',
};

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400 ${
        BUTTON_VARIANT_CLASSES[variant]
      } ${BUTTON_SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    />
  );
}

interface SurfaceCardProps {
  children: ReactNode;
  className?: string;
  ariaLabel?: string;
}

export function SurfaceCard({ children, className = '', ariaLabel }: SurfaceCardProps) {
  return (
    <section
      aria-label={ariaLabel}
      className={`bg-white dark:bg-[#121A23] rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-6 transition-colors duration-200 ${className}`}
    >
      {children}
    </section>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
}

interface SegmentedControlProps<T extends string> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  fullWidth?: boolean;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  fullWidth = false,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#1A2430] ${
        fullWidth ? 'w-full' : ''
      }`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400 ${
              fullWidth ? 'flex-1' : 'shrink-0'
            } ${
              active
                ? 'bg-white dark:bg-[#121A23] text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export type AlertTone = 'info' | 'success' | 'warning' | 'danger';

interface AlertBannerProps {
  tone: AlertTone;
  title?: string;
  children: ReactNode;
  onDismiss?: () => void;
  className?: string;
}

const ALERT_STYLES: Record<AlertTone, string> = {
  info: 'bg-slate-50 dark:bg-[#1A2430] border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200',
  success:
    'bg-teal-50 dark:bg-teal-950/50 border-teal-200 dark:border-teal-800/70 text-teal-950 dark:text-teal-100',
  warning:
    'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800/70 text-amber-950 dark:text-amber-100',
  danger:
    'bg-rose-50 dark:bg-rose-950/45 border-rose-200 dark:border-rose-800/70 text-rose-950 dark:text-rose-100',
};

const ALERT_ICON_COLOR: Record<AlertTone, string> = {
  info: 'text-slate-600 dark:text-slate-300',
  success: 'text-teal-700 dark:text-teal-400',
  warning: 'text-amber-700 dark:text-amber-400',
  danger: 'text-rose-700 dark:text-rose-400',
};

export function AlertBanner({
  tone,
  title,
  children,
  onDismiss,
  className = '',
}: AlertBannerProps) {
  const Icon =
    tone === 'danger'
      ? ShieldAlert
      : tone === 'warning'
        ? AlertCircle
        : tone === 'success'
          ? CheckCircle2
          : Info;

  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={`rounded-2xl border px-4 py-3 text-xs sm:text-sm flex items-start justify-between gap-3 ds-fade-in ${ALERT_STYLES[tone]} ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${ALERT_ICON_COLOR[tone]}`} />
        <div className="leading-relaxed min-w-0">
          {title && <p className="font-semibold mb-0.5">{title}</p>}
          <div>{children}</div>
        </div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs font-semibold underline underline-offset-2 shrink-0 min-h-[32px] px-1 cursor-pointer"
        >
          Đóng
        </button>
      )}
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ title, description, action, className = '' }: EmptyStateProps) {
  return (
    <div
      className={`rounded-xl bg-slate-50 dark:bg-[#1A2430]/75 border border-slate-200/80 dark:border-slate-800 px-4 py-5 space-y-2.5 ${className}`}
    >
      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</p>
      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{description}</p>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
}: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 ds-fade-in"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/55 dark:bg-black/75 backdrop-blur-xs"
      />

      <div className="relative z-10 w-full sm:max-w-lg max-h-[86vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#121A23] border-t sm:border border-slate-200 dark:border-slate-800 shadow-2xl ds-sheet-up">
        <div className="flex justify-center pt-3 pb-1 sm:hidden" aria-hidden="true">
          <span className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        <div className="px-5 pt-3 sm:pt-5 pb-3.5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng chọn"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-1.5 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 overflow-y-auto flex-1 space-y-4">{children}</div>

        {footer && (
          <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 pb-safe bg-white dark:bg-[#121A23] rounded-b-none sm:rounded-b-2xl">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function SkeletonBlock({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`rounded-xl bg-slate-200/80 dark:bg-slate-800/90 animate-pulse ${className}`}
    />
  );
}

export function AppBootstrapSkeleton() {
  return (
    <div aria-label="Đang tải dữ liệu ứng dụng" className="space-y-4">
      <div className="bg-white dark:bg-[#121A23] rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="space-y-2 flex-1">
            <SkeletonBlock className="h-3.5 w-44" />
            <SkeletonBlock className="h-6 w-64 max-w-full" />
            <SkeletonBlock className="h-4 w-52 max-w-full" />
          </div>
          <SkeletonBlock className="h-11 w-40 shrink-0" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <SkeletonBlock className="h-14" />
          <SkeletonBlock className="h-14" />
          <SkeletonBlock className="h-14" />
          <SkeletonBlock className="h-14" />
        </div>
      </div>

      <div className="bg-white dark:bg-[#121A23] rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="space-y-2 flex-1">
            <SkeletonBlock className="h-3.5 w-48" />
            <SkeletonBlock className="h-6 w-56 max-w-full" />
          </div>
          <SkeletonBlock className="h-12 w-44 shrink-0" />
        </div>
        <div className="space-y-2.5">
          <SkeletonBlock className="h-11 w-full" />
          <SkeletonBlock className="h-11 w-full" />
          <SkeletonBlock className="h-11 w-full" />
        </div>
      </div>
    </div>
  );
}
