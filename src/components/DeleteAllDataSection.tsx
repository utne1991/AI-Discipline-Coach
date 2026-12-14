import { useState } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import {
  DELETE_ALL_DATA_CONFIRMATION_PHRASE,
  isDeleteConfirmationValid,
  type AccountDataDeletionReport,
} from '../lib/accountDataDeletion.ts';
import { SurfaceCard } from './ui/DesignSystem.tsx';

interface DeleteAllDataSectionProps {
  onDeleteAllData: () => Promise<AccountDataDeletionReport>;
}

const STATUS_LABEL: Record<string, string> = {
  done: 'Đã xóa',
  skipped: 'Bỏ qua',
  failed: 'Chưa xóa được',
};

export function DeleteAllDataSection({ onDeleteAllData }: DeleteAllDataSectionProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [report, setReport] = useState<AccountDataDeletionReport | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canConfirm = isDeleteConfirmationValid(confirmation) && !isDeleting;

  const handleDelete = async () => {
    if (!canConfirm) return;
    setIsDeleting(true);
    setErrorMessage(null);
    try {
      const result = await onDeleteAllData();
      setReport(result);
      setConfirmation('');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Không thể xóa dữ liệu lúc này.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <SurfaceCard ariaLabel="Vùng nguy hiểm: xóa toàn bộ dữ liệu">
      <div className="space-y-3">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Vùng nguy hiểm: xóa toàn bộ dữ liệu của tôi</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mt-1">
              Xóa vĩnh viễn hồ sơ sức khỏe, mục tiêu, kế hoạch, nhật ký và ảnh tiến độ: thư mục “AI Discipline Coach” trên Google Drive của bạn,
              tư cách thành viên các nhóm Buddy Squad, cài đặt nhắc nhở trên máy chủ và dữ liệu lưu trên thiết bị này. Không thể hoàn tác.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-500 leading-relaxed mt-1">
              Tài khoản Google của bạn không bị xóa. Nếu dùng nhiều thiết bị, hãy thực hiện thêm trên từng thiết bị để xóa dữ liệu lưu cục bộ ở đó.
            </p>
          </div>
        </div>

        {!isOpen && !report && (
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            <span>Xóa toàn bộ dữ liệu của tôi</span>
          </button>
        )}

        {isOpen && !report && (
          <div className="space-y-2.5">
            <label className="block text-xs text-slate-700 dark:text-slate-300" htmlFor="delete-all-confirmation">
              Gõ <strong>{DELETE_ALL_DATA_CONFIRMATION_PHRASE}</strong> để xác nhận
            </label>
            <input
              id="delete-all-confirmation"
              type="text"
              autoComplete="off"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-rose-200 dark:border-rose-900 bg-white dark:bg-[#1A2430] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-rose-600"
            />
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={handleDelete}
                disabled={!canConfirm}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Trash2 className="w-4 h-4" />
                <span>{isDeleting ? 'Đang xóa...' : 'Xóa vĩnh viễn'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setConfirmation('');
                }}
                disabled={isDeleting}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Hủy
              </button>
            </div>
            {errorMessage && <p className="text-xs text-rose-700 dark:text-rose-300">{errorMessage}</p>}
          </div>
        )}

        {report && (
          <div className="space-y-2" role="status">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {report.ok
                ? 'Đã xóa xong dữ liệu của bạn. Ứng dụng đã đăng xuất.'
                : 'Một số phần chưa xóa được. Bạn có thể kết nối lại Google Drive rồi thử lại.'}
            </p>
            <ul className="space-y-1">
              {report.steps.map((step) => (
                <li key={step.id} className="text-xs text-slate-600 dark:text-slate-400">
                  <strong>{step.label}:</strong> {STATUS_LABEL[step.status]}. {step.detail}
                </li>
              ))}
            </ul>
            {!report.ok && (
              <button
                type="button"
                onClick={() => setReport(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold cursor-pointer"
              >
                Thử lại
              </button>
            )}
          </div>
        )}
      </div>
    </SurfaceCard>
  );
}
