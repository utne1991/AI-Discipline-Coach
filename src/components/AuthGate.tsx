import { useState } from 'react';
import {
  Activity,
  HardDrive,
  Laptop,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { AlertBanner } from './ui/DesignSystem.tsx';

interface AuthGateProps {
  heroImageUrl: string;
  onSignIn: () => Promise<void>;
  onContinueLocal: () => void;
  onOpenPrivacyPolicy?: () => void;
  isSigningIn: boolean;
  errorMessage: string | null;
  noticeMessage?: string | null;
}

export function AuthGate({
  heroImageUrl,
  onSignIn,
  onContinueLocal,
  onOpenPrivacyPolicy,
  isSigningIn,
  errorMessage,
  noticeMessage,
}: AuthGateProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const { isDark, cycleTheme } = useTheme();

  return (
    <div className="min-h-screen bg-[#F6F7F8] dark:bg-[#0B1117] text-slate-900 dark:text-slate-100 flex flex-col justify-between transition-colors duration-200">
      <header className="w-full sticky top-0 z-20 h-14 border-b border-slate-200/80 dark:border-slate-800 bg-white/85 dark:bg-[#0F1720]/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
            AI Discipline Coach
          </span>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="compact" />
            <button
              type="button"
              onClick={cycleTheme}
              aria-label={isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#121A23] hover:bg-slate-50 dark:hover:bg-[#1A2430] text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-teal-400" />
              ) : (
                <Moon className="w-4 h-4 text-teal-700" />
              )}
              <span>{isDark ? 'Giao diện sáng' : 'Giao diện tối'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-12 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          {/* Editorial Hero Showcase */}
          <div className="lg:col-span-7 relative rounded-3xl overflow-hidden bg-slate-900 min-h-[300px] sm:min-h-[460px] border border-slate-200/90 dark:border-slate-800">
            {!imgFailed ? (
              <img
                src={heroImageUrl}
                alt="Vận động viên chạy bộ đón bình minh trên cầu kiến trúc tối giản"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover absolute inset-0"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 flex items-center justify-center">
                <Activity className="w-16 h-16 text-teal-400/50" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/40 to-slate-950/10" />
            <div className="relative h-full p-6 sm:p-10 flex flex-col justify-between text-white">
              <div className="flex items-center gap-2 text-xs font-medium text-teal-200">
                <span>Kỷ luật cá nhân</span>
                <span aria-hidden="true">·</span>
                <span>100% dữ liệu trên Google Drive của bạn</span>
              </div>

              <div>
                <h1 className="text-2xl sm:text-4xl font-bold tracking-tight leading-[1.15] text-balance max-w-xl">
                  Xây nền kỷ luật vững chắc, toàn quyền làm chủ dữ liệu của bạn
                </h1>
                <p className="mt-3.5 text-sm sm:text-base text-slate-200 max-w-xl leading-relaxed">
                  Ứng dụng không lưu bất kỳ thông tin cá nhân nào trên máy chủ. Toàn bộ hồ sơ, lịch tập đa môn và hình ảnh tiến độ được lưu thẳng vào Google Drive riêng của bạn và sẵn sàng kết hợp cùng gemini.google.com.
                </p>

                <div className="mt-6 grid grid-cols-3 gap-4 pt-5 border-t border-white/15 max-w-lg text-left">
                  <div>
                    <p className="text-lg sm:text-xl font-mono-num font-bold text-white">0 byte</p>
                    <p className="text-[11px] text-slate-300 mt-0.5">Lưu trên máy chủ app</p>
                  </div>
                  <div>
                    <p className="text-lg sm:text-xl font-mono-num font-bold text-teal-300">Drive</p>
                    <p className="text-[11px] text-slate-300 mt-0.5">Thư mục Kế hoạch & Ảnh</p>
                  </div>
                  <div>
                    <p className="text-lg sm:text-xl font-mono-num font-bold text-white">Gemini</p>
                    <p className="text-[11px] text-slate-300 mt-0.5">Kết hợp tài khoản cá nhân</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Auth & Privacy Card */}
          <div className="lg:col-span-5 bg-white dark:bg-[#121A23] rounded-3xl border border-slate-200/90 dark:border-slate-800 p-6 sm:p-8 flex flex-col justify-between transition-colors duration-200">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                Kết nối không gian kỷ luật
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Đăng nhập bằng Google để ứng dụng tự động tạo thư mục riêng trên Google Drive của bạn và mở khóa toàn bộ tính năng.
              </p>

              <div className="mt-6 space-y-4 border-t border-slate-100 dark:border-slate-800 pt-5">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                    <HardDrive className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      01. Thư mục riêng trên Google Drive
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      Tự tạo thư mục Kế hoạch & Hình ảnh tiến độ; mở thẳng trên drive.google.com chỉ với 1 chạm.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      02. Kết hợp gemini.google.com cá nhân
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      Xuất prompt tối giản (không PII) hoặc dùng @Google Drive trong Gemini và nhập lại lịch tập có kiểm định an toàn.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      03. Kiểm định an toàn độc lập
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      Tự động kích hoạt chế độ thận trọng cho người &lt;18, &gt;60 tuổi hoặc có giới hạn sức khỏe.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-7 space-y-3">
              {noticeMessage && (
                <AlertBanner tone="success" title="Đã xóa dữ liệu">
                  <p>{noticeMessage}</p>
                </AlertBanner>
              )}
              {errorMessage && (
                <AlertBanner tone="danger" title="Lưu ý đăng nhập Google Drive">
                  <div className="space-y-1.5">
                    <p>{errorMessage}</p>
                    <p className="text-[11px] opacity-90">
                      Mẹo xử lý nhanh khi Google báo &ldquo;Ứng dụng chưa được cấp phép / chưa xác minh&rdquo;:
                      thêm Gmail của bạn vào mục <strong>Test users</strong> trên OAuth Consent Screen, hoặc chọn{' '}
                      <strong>Nâng cao → Đi tới ứng dụng</strong> khi hộp thoại Google hiện lên.
                    </p>
                  </div>
                </AlertBanner>
              )}

              {/* Official Google Sign-In Button Styling */}
              <button
                type="button"
                onClick={() => void onSignIn()}
                disabled={isSigningIn}
                className="w-full min-h-[52px] px-5 py-3 rounded-2xl bg-white dark:bg-[#16202B] hover:bg-slate-50 dark:hover:bg-[#1D2A38] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm font-semibold flex items-center justify-center gap-3 shadow-xs transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
              >
                <svg
                  className="w-5 h-5 shrink-0"
                  viewBox="0 0 48 48"
                  aria-hidden="true"
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
                <span>
                  {isSigningIn
                    ? 'Đang kết nối Google Drive...'
                    : 'Đăng nhập bằng Google (Lưu trên Drive)'}
                </span>
              </button>

              <button
                type="button"
                onClick={onContinueLocal}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-[#1A2430] hover:bg-slate-200/80 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600"
              >
                <Laptop className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span>Dùng ngay chế độ Cục bộ trên thiết bị (không lưu máy chủ)</span>
              </button>

              <div className="pt-2 flex items-center justify-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <a
                  href="/privacy"
                  onClick={(event) => {
                    if (onOpenPrivacyPolicy) {
                      event.preventDefault();
                      onOpenPrivacyPolicy();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 hover:text-teal-700 dark:hover:text-teal-400 underline underline-offset-2 transition-colors"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Chính sách quyền riêng tư &amp; An toàn dữ liệu</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
