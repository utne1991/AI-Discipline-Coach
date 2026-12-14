import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-4 right-4 sm:right-auto sm:max-w-md z-50 flex items-center gap-2.5 rounded-xl border border-amber-500/40 bg-amber-600 text-white px-3.5 py-2.5 text-xs font-semibold shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>
        Đang ở chế độ ngoại tuyến — Bạn vẫn xem được lịch tập và dẫn tập từ dữ liệu đã lưu sẵn.
      </span>
    </div>
  );
}
