import { useMemo, useState } from 'react';
import {
  Check,
  ClipboardCheck,
  Copy,
  ExternalLink,
  FolderOpen,
  Sparkles,
} from 'lucide-react';
import {
  GEMINI_WEB_APP_URL,
  buildGeminiDriveReviewPrompt,
  buildPersonalGeminiStrategyPrompt,
  parsePersonalGeminiStrategyReply,
} from '../lib/personalGeminiBridge.ts';
import {
  DRIVE_GEMINI_CONTEXT_FILENAME,
  DRIVE_ROOT_FOLDER_NAME,
} from '../lib/googleDriveStorage.ts';
import type { GoalData, ProfileData, WorkoutPlanData } from '../shared/types.ts';
import { AlertBanner, Button, SegmentedControl, SurfaceCard } from './ui/DesignSystem.tsx';

interface PersonalGeminiBridgeProps {
  profile: ProfileData | null;
  goal: GoalData | null;
  revisionReason: string;
  nextVersionNumber: number;
  parentPlanId: number | null;
  plansFolderUrl?: string;
  onImportPlan: (plan: WorkoutPlanData) => Promise<void>;
  onGoToProfile: () => void;
}

type BridgeTab = 'strategy_prompt' | 'drive_extension';

export function PersonalGeminiBridge({
  profile,
  goal,
  revisionReason,
  nextVersionNumber,
  parentPlanId,
  plansFolderUrl,
  onImportPlan,
  onGoToProfile,
}: PersonalGeminiBridgeProps) {
  const [activeMode, setActiveMode] = useState<BridgeTab>('strategy_prompt');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [pastedReply, setPastedReply] = useState('');
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [isImporting, setIsImporting] = useState(false);

  const strategyPrompt = useMemo(() => {
    if (!profile || !goal) return '';
    return buildPersonalGeminiStrategyPrompt(profile, goal, revisionReason);
  }, [profile, goal, revisionReason]);

  const driveReviewPrompt = useMemo(() => buildGeminiDriveReviewPrompt(), []);

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2500);
    } catch {
      setImportErrors(['Trình duyệt không cho phép sao chép tự động. Hãy chọn đoạn văn bản và nhấn Ctrl+C / Cmd+C.']);
    }
  };

  const handleImportReply = async () => {
    if (!profile || !goal) {
      setImportErrors(['Vui lòng lưu Hồ sơ người dùng trước khi nhập chiến lược từ Gemini.']);
      return;
    }
    setImportErrors([]);
    const parsed = parsePersonalGeminiStrategyReply(pastedReply, profile, goal, {
      versionNumber: nextVersionNumber,
      parentPlanId,
      revisionReason,
    });

    if (!parsed.ok) {
      setImportErrors(parsed.errors);
      return;
    }

    setIsImporting(true);
    try {
      await onImportPlan(parsed.plan);
      setPastedReply('');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <SurfaceCard ariaLabel="Kết hợp tài khoản gemini.google.com cá nhân" className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-start gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Kết hợp tài khoản Gemini cá nhân</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">gemini.google.com</span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Dùng chính tài khoản Gemini của bạn để lập & điều chỉnh chiến lược
            </h2>
          </div>
        </div>

        <a
          href={GEMINI_WEB_APP_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>Mở gemini.google.com</span>
        </a>
      </div>

      <SegmentedControl<BridgeTab>
        ariaLabel="Chọn phương án kết hợp với gemini.google.com"
        value={activeMode}
        onChange={setActiveMode}
        fullWidth
        options={[
          { value: 'strategy_prompt', label: '1. Lập & Nhập lịch từ Gemini của bạn' },
          { value: 'drive_extension', label: '2. Hỏi Gemini qua @Google Drive' },
        ]}
      />

      {activeMode === 'strategy_prompt' ? (
        !profile || !goal ? (
          <AlertBanner tone="warning" title="Cần lưu Hồ sơ & Mục tiêu trước">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <span>
                Hãy nhập Hồ sơ thể chất để hệ thống tạo Prompt tối giản (không chứa họ tên/email) gửi sang gemini.google.com của bạn.
              </span>
              <Button variant="secondary" size="md" onClick={onGoToProfile}>
                Điền hồ sơ ngay
              </Button>
            </div>
          </AlertBanner>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl bg-slate-50 dark:bg-[#16202B] border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Bước 1 · Sao chép Prompt chiến lược chuẩn hóa (đã lọc sạch PII)
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Dán vào khung chat trên gemini.google.com của bạn — dùng được cả tài khoản Gemini miễn phí lẫn Gemini Advanced.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => void handleCopy(strategyPrompt, 'strategy')}
                  >
                    {copiedKey === 'strategy' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                        <span>Đã sao chép Prompt</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Sao chép Prompt</span>
                      </>
                    )}
                  </Button>

                  <a
                    href={GEMINI_WEB_APP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-teal-700 dark:border-teal-500 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Dán sang Gemini</span>
                  </a>
                </div>
              </div>

              <pre className="max-h-40 overflow-y-auto rounded-xl bg-white dark:bg-[#0F1720] border border-slate-200/80 dark:border-slate-800 p-3 text-[11px] font-mono-num text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                {strategyPrompt}
              </pre>
            </div>

            <div className="space-y-2.5">
              <div>
                <label
                  htmlFor="personalGeminiReply"
                  className="block text-xs font-bold text-slate-900 dark:text-slate-100"
                >
                  Bước 2 · Dán câu trả lời từ gemini.google.com để kiểm định an toàn & lưu thẳng vào Drive
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Hệ thống sẽ tự tách khối JSON, chạy Bộ kiểm định an toàn độc lập, sinh lộ trình Strategy v2 và lưu bản v{nextVersionNumber} lên Google Drive của bạn.
                </p>
              </div>

              <textarea
                id="personalGeminiReply"
                rows={5}
                value={pastedReply}
                onChange={(e) => {
                  setPastedReply(e.target.value);
                  if (importErrors.length > 0) setImportErrors([]);
                }}
                placeholder="Dán toàn bộ câu trả lời (hoặc khối ```json ... ```) mà bạn vừa nhận được từ gemini.google.com vào đây..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#16202B] px-3.5 py-2.5 text-xs font-mono-num text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:focus:ring-teal-400/25 focus:border-teal-700 dark:focus:border-teal-500"
              />

              {importErrors.length > 0 && (
                <AlertBanner tone="danger" title="Chưa thể nhập kế hoạch từ Gemini">
                  <ul className="list-disc list-inside space-y-1">
                    {importErrors.map((err) => (
                      <li key={err}>{err}</li>
                    ))}
                  </ul>
                </AlertBanner>
              )}

              <Button
                variant="primary"
                size="lg"
                fullWidth
                disabled={isImporting || !pastedReply.trim()}
                onClick={() => void handleImportReply()}
              >
                <ClipboardCheck className="w-4 h-4" />
                <span>
                  {isImporting
                    ? 'Đang kiểm định an toàn & lưu vào Drive...'
                    : `Kiểm định an toàn & Nhập thành phiên bản v${nextVersionNumber}`}
                </span>
              </Button>
            </div>
          </div>
        )
      ) : (
        <div className="space-y-4">
          <div className="rounded-2xl bg-slate-50 dark:bg-[#16202B] border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
            <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Đồng bộ trực tiếp với tiện ích mở rộng @Google Drive trong Gemini
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Mỗi khi bạn lưu hồ sơ, check-in buổi tập hoặc tạo kế hoạch, ứng dụng tự động cập nhật tệp{' '}
              <span className="font-mono-num font-semibold text-teal-700 dark:text-teal-400">
                {DRIVE_GEMINI_CONTEXT_FILENAME}
              </span>{' '}
              (đã loại bỏ họ tên/email) ngay trong thư mục{' '}
              <span className="font-semibold">{DRIVE_ROOT_FOLDER_NAME}</span> trên Google Drive của bạn. Bạn chỉ cần gõ{' '}
              <span className="font-mono-num font-semibold">@Google Drive</span> trong{' '}
              <span className="font-mono-num">gemini.google.com</span> để Gemini đọc trực tiếp lịch tập và ảnh tiến độ mà không cần sao chép thủ công.
            </p>

            <pre className="rounded-xl bg-white dark:bg-[#0F1720] border border-slate-200/80 dark:border-slate-800 p-3 text-[11px] font-mono-num text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
              {driveReviewPrompt}
            </pre>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="primary"
                size="md"
                onClick={() => void handleCopy(driveReviewPrompt, 'drive')}
              >
                {copiedKey === 'drive' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Đã sao chép lệnh @Google Drive</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Sao chép lệnh @Google Drive</span>
                  </>
                )}
              </Button>

              <a
                href={GEMINI_WEB_APP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#121A23] hover:bg-slate-50 dark:hover:bg-[#1A2430] text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                <span>Mở gemini.google.com</span>
              </a>

              {plansFolderUrl && (
                <a
                  href={plansFolderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#121A23] hover:bg-slate-50 dark:hover:bg-[#1A2430] text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                  <span>Xem tệp Context trên Drive</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </SurfaceCard>
  );
}
