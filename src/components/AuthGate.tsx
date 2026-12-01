import { useState } from 'react';
import { Activity, CalendarCheck2, LogIn, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext.tsx';
import { AlertBanner, Button } from './ui/DesignSystem.tsx';

interface AuthGateProps {
  heroImageUrl: string;
  onSignIn: () => Promise<void>;
  isSigningIn: boolean;
  errorMessage: string | null;
}

export function AuthGate({
  heroImageUrl,
  onSignIn,
  isSigningIn,
  errorMessage,
}: AuthGateProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const { isDark, cycleTheme } = useTheme();

  return (
    <div className="min-h-screen bg-[#F6F7F8] dark:bg-[#0B1117] text-slate-900 dark:text-slate-100 flex flex-col justify-between transition-colors duration-200">
      <header className="w-full sticky top-0 z-20 h-14 border-b border-slate-200/80 dark:border-slate-800 bg-white/85 dark:bg-[#0F1720]/85 backdrop-blur-md">
        <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
            AI Discipline Coach
          </span>

          <button
            type="button"
            onClick={cycleTheme}
            aria-label={isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#121A23] hover:bg-slate-50 dark:hover:bg-[#1A2430] text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400"
          >
            {isDark ? <Sun className="w-4 h-4 text-teal-400" /> : <Moon className="w-4 h-4 text-teal-700" />}
            <span>{isDark ? 'Giao diện sáng' : 'Giao diện tối'}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-12 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          <div className="lg:col-span-7 relative rounded-3xl overflow-hidden bg-slate-900 min-h-[260px] sm:min-h-[360px] border border-slate-200 dark:border-slate-800">
            {!imgFailed ? (
              <img
                src={heroImageUrl}
                alt="Vận động viên chuẩn bị tập luyện buổi sáng"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover absolute inset-0"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 flex items-center justify-center">
                <Activity className="w-16 h-16 text-teal-400/50" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent" />
            <div className="relative h-full p-6 sm:p-8 flex flex-col justify-end text-white">
              <p className="text-xs font-semibold text-teal-300 tracking-wide mb-2">
                Kỷ luật · An toàn · Cá nhân hóa
              </p>
              <h1 className="text-2xl sm:text-4xl font-bold tracking-tight leading-tight text-balance">
                Xây nền kỷ luật vững chắc, an toàn cho cơ thể bạn
              </h1>
              <p className="mt-3 text-sm sm:text-base text-slate-200 max-w-xl leading-relaxed">
                Thiết lập mục tiêu đo lường 4–12 tuần, nhận chiến lược đa giai đoạn và nhiệm vụ mỗi ngày được kiểm định theo độ tuổi và giới hạn sức khỏe.
              </p>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-[#121A23] rounded-3xl border border-slate-200/90 dark:border-slate-800 p-6 sm:p-8 flex flex-col justify-between transition-colors duration-200">
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                Bắt đầu lộ trình của bạn
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Đăng nhập bằng Google để đồng bộ hồ sơ, mục tiêu đa môn và lịch tập an toàn mỗi khi mở lại ứng dụng.
              </p>

              <div className="mt-6 space-y-4 border-t border-slate-100 dark:border-slate-800 pt-5">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                    <Activity className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      01. Hồ sơ & Giới hạn sức khỏe
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      Ghi nhận thể trạng, dụng cụ và các vùng cần bảo vệ.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                    <CalendarCheck2 className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      02. Chiến lược đa giai đoạn & Nhiệm vụ hôm nay
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      Chạy bộ, Tập tại nhà hoặc Gym với khối lượng đo lường rõ ràng.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      03. Chế độ thận trọng tự động
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      Tự động kiểm định tải tập và cảnh báo an toàn cho người &lt;18, &gt;60 hoặc có bệnh lý.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-8 space-y-3">
              {errorMessage && <AlertBanner tone="danger">{errorMessage}</AlertBanner>}

              <Button
                variant="primary"
                size="lg"
                fullWidth
                onClick={onSignIn}
                disabled={isSigningIn}
                className="rounded-2xl"
              >
                <LogIn className="w-4 h-4" />
                <span>{isSigningIn ? 'Đang kết nối Google...' : 'Đăng nhập bằng Google'}</span>
              </Button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
