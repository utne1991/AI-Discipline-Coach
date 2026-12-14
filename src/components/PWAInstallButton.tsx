import { useState } from 'react';
import { Download, PlusSquare, Share, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import { BottomSheet, Button } from './ui/DesignSystem.tsx';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'full';
}

export function PWAInstallButton({ variant = 'compact' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Automatically suppress install UI when already running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  // Chromium / Android / Desktop native install prompt
  if (isInstallable) {
    if (variant === 'full') {
      return (
        <Button
          variant="primary"
          size="md"
          fullWidth
          onClick={() => {
            void install();
          }}
        >
          <Download className="w-4 h-4" />
          <span>Cài đặt ứng dụng lên màn hình chính</span>
        </Button>
      );
    }

    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        className="min-h-[40px] px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Cài app</span>
      </button>
    );
  }

  // iOS Safari guided installation (WebKit does not emit beforeinstallprompt)
  if (isIOS) {
    return (
      <>
        {variant === 'full' ? (
          <Button
            variant="secondary"
            size="md"
            fullWidth
            onClick={() => setShowIOSGuide(true)}
          >
            <Smartphone className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <span>Hướng dẫn cài ứng dụng trên iPhone / iPad</span>
          </Button>
        ) : (
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-teal-700/40 dark:border-teal-500/40 bg-teal-50/70 dark:bg-teal-950/40 text-teal-900 dark:text-teal-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Cài lên iOS</span>
          </button>
        )}

        <BottomSheet
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          title="Cài đặt AI Discipline Coach trên iPhone / iPad"
          subtitle="Mở toàn màn hình như ứng dụng gốc mà không cần trình duyệt"
          footer={
            <Button
              variant="primary"
              size="lg"
              fullWidth
              onClick={() => setShowIOSGuide(false)}
            >
              Đã hiểu
            </Button>
          }
        >
          <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
            <li className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#16202B] border border-slate-200/80 dark:border-slate-800">
              <Share className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  Bước 1: Bấm nút Chia sẻ (Share)
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Biểu tượng ô vuông có mũi tên hướng lên ở thanh công cụ phía dưới trình duyệt Safari.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#16202B] border border-slate-200/80 dark:border-slate-800">
              <PlusSquare className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  Bước 2: Chọn "Thêm vào Màn hình chính" (Add to Home Screen)
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Cuộn xuống danh sách và nhấn Thêm để tạo biểu tượng AI Discipline Coach trên màn hình chính.
                </p>
              </div>
            </li>
          </ol>
        </BottomSheet>
      </>
    );
  }

  return null;
}
