import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  HardDrive,
  HeartPulse,
  Lock,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { CONSENT_POLICY_VERSION } from '../shared/types.ts';
import { Button, SurfaceCard } from './ui/DesignSystem.tsx';

interface PrivacyPolicyPageProps {
  onBack?: () => void;
}

export function PrivacyPolicyPage({ onBack }: PrivacyPolicyPageProps) {
  const [copiedUrl, setCopiedUrl] = useState(false);

  const policyUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/privacy`
      : 'https://ai-discipline-coach.app/privacy';

  const handleCopyPolicyUrl = async () => {
    try {
      await navigator.clipboard.writeText(policyUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      // Clipboard blocked in preview
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7F8] dark:bg-[#0B1117] text-slate-900 dark:text-slate-100 py-6 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          {onBack ? (
            <Button variant="secondary" size="md" onClick={onBack}>
              <ArrowLeft className="w-4 h-4" />
              <span>Quay lại ứng dụng</span>
            </Button>
          ) : (
            <a
              href="/"
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#121A23] text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#1A2430] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Mở AI Discipline Coach</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => {
              void handleCopyPolicyUrl();
            }}
            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#121A23] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-[#1A2430] transition-colors cursor-pointer"
          >
            {copiedUrl ? (
              <>
                <Check className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Đã sao chép đường dẫn chính sách</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Sao chép link cho Google Play</span>
              </>
            )}
          </button>
        </header>

        <SurfaceCard className="p-6 sm:p-8 space-y-6">
          <div className="space-y-2 border-b border-slate-100 dark:border-slate-800 pb-5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
              <ShieldCheck className="w-4 h-4" />
              <span>Chính sách quyền riêng tư & An toàn dữ liệu</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              AI Discipline Coach — Privacy Policy
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Phiên bản chính sách: <strong className="font-mono">{CONSENT_POLICY_VERSION}</strong> · Áp dụng cho phiên bản Web PWA và ứng dụng Android (Google Play).
            </p>
          </div>

          <section className="space-y-2.5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <span>1. Dữ liệu sức khỏe cá nhân thuộc toàn quyền sở hữu của bạn</span>
            </h2>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              AI Discipline Coach được thiết kế theo kiến trúc <strong>Zero-Server Personal Health Vault</strong>. Toàn bộ hồ sơ thể chất (độ tuổi, chiều cao, cân nặng, ghi chú giới hạn sức khỏe), mục tiêu tập luyện, chiến lược tập hàng tuần, lịch sử check-in và hình ảnh tiến độ của bạn được lưu trực tiếp trong thư mục riêng trên <strong>Google Drive cá nhân của bạn</strong> hoặc lưu cục bộ trên trình duyệt thiết bị.
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
              <li>
                Ứng dụng chỉ yêu cầu phạm vi quyền tối thiểu <code className="text-xs font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">drive.file</code> — chỉ được phép tạo và đọc các tệp do chính AI Discipline Coach tạo ra trong thư mục ứng dụng, tuyệt đối không xem hay chỉnh sửa các tệp riêng tư khác trên Google Drive của bạn.
              </li>
              <li>
                Nhà phát triển không lưu trữ hồ sơ sức khỏe, kế hoạch tập hay hình ảnh tiến độ của bạn trên cơ sở dữ liệu máy chủ.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <span>2. Xử lý AI ẩn danh không lưu trữ (Stateless Gemini AI)</span>
            </h2>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              Khi bạn chủ động xác nhận đồng ý và yêu cầu tạo chiến lược tập luyện bằng AI, hệ thống chỉ gửi các thông số thể chất tối giản (độ tuổi, chiều cao, cân nặng, trình độ, số buổi/tuần, dụng cụ, giới hạn vận động và mục tiêu) sang dịch vụ tạo kế hoạch Gemini AI.
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
              <li>
                <strong>Tuyệt đối không gửi thông tin định danh (PII):</strong> họ tên, địa chỉ email, số điện thoại và hình ảnh cá nhân không bao giờ được đính kèm trong yêu cầu gửi AI.
              </li>
              <li>
                Quá trình xử lý hoàn toàn không trạng thái (stateless): sau khi trả về lịch tập đã qua bộ kiểm định an toàn độc lập, máy chủ không lưu giữ bản sao yêu cầu hay kết quả của bạn.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <span>3. Dữ liệu tối giản cho tính năng Nhóm Bạn Tập (Buddy Squads)</span>
            </h2>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              Nếu bạn đăng nhập bằng Google và chủ động tạo hoặc tham gia một nhóm bạn tập bằng mã 6 ký tự, ứng dụng sử dụng <strong>Firebase Authentication & Cloud Firestore</strong> để đồng bộ theo thời gian thực chỉ các thông tin kỷ luật tối giản sau:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
              <li>Biệt danh hiển thị trong nhóm (bạn có thể đổi bất kỳ lúc nào), mã phòng 6 ký tự và vai trò thành viên.</li>
              <li>Chuỗi ngày kỷ luật (streak), số buổi check-in trong tuần, ngày check-in gần nhất và tên môn tập chính.</li>
              <li>Các lời nhắc tập ngắn (tối đa 160 ký tự) gửi giữa các thành viên trong cùng phòng.</li>
              <li><strong>Không bao giờ chia sẻ</strong> cân nặng, chiều cao, BMI, tình trạng sức khỏe hay ảnh tiến độ vào nhóm bạn tập.</li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <HeartPulse className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <span>4. An toàn tập luyện, bảo vệ trẻ vị thành niên & miễn trừ y khoa</span>
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
              <li>
                <strong>Miễn trừ trách nhiệm y khoa:</strong> AI Discipline Coach cung cấp công cụ rèn luyện kỷ luật và gợi ý vận động thể chất phổ thông, không thay thế bác sĩ, chuyên gia vật lý trị liệu hay chẩn đoán y khoa. Hãy dừng tập ngay và tham khảo chuyên gia y tế nếu xuất hiện đau nhói, chóng mặt, đau ngực hoặc khó thở bất thường.
              </li>
              <li>
                <strong>Người dùng dưới 18 tuổi:</strong> Cần có sự đồng ý và giám sát của phụ huynh hoặc người giám hộ trước khi sử dụng tính năng tạo lịch tập AI; bộ kiểm định an toàn tự động áp dụng ngưỡng cường độ bảo vệ riêng cho nhóm tuổi vị thành niên.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Trash2 className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <span>5. Quyền kiểm soát và xóa toàn bộ dữ liệu (Data Deletion)</span>
            </h2>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              Bạn có toàn quyền xem, xuất tệp CSV/lịch `.ics` hoặc xóa vĩnh viễn dữ liệu của mình bất cứ lúc nào mà không cần chờ xử lý thủ công:
            </p>
            <ol className="list-decimal pl-5 space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
              <li>
                <strong>Xóa toàn bộ trong một bước:</strong> Vào tab <strong>Hồ sơ</strong> → <strong>Vùng nguy hiểm</strong> → <strong>Xóa toàn bộ dữ liệu của tôi</strong>. Ứng dụng xóa thư mục <em>AI Discipline Coach</em> trên Google Drive, rời mọi nhóm bạn tập, xóa dữ liệu của bạn trên Firestore và dữ liệu trên thiết bị này, rồi đăng xuất. Hoặc làm từng phần như dưới đây.
              </li>
              <li>
                <strong>Xóa dữ liệu nhóm bạn tập:</strong> Vào tab <strong>Bạn bè</strong> → chọn <strong>Rời nhóm</strong> để xóa bản ghi thành viên của bạn khỏi Firestore ngay lập tức.
              </li>
              <li>
                <strong>Xóa hồ sơ & ảnh trên Google Drive:</strong> Mở thư mục <em>AI Discipline Coach</em> trên Google Drive của bạn và xóa trực tiếp các tệp hoặc toàn bộ thư mục.
              </li>
              <li>
                <strong>Thu hồi quyền ứng dụng Google:</strong> Truy cập{' '}
                <a
                  href="https://myaccount.google.com/permissions"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-teal-700 dark:text-teal-400 underline underline-offset-2 font-medium"
                >
                  myaccount.google.com/permissions
                </a>{' '}
                để ngắt kết nối AI Discipline Coach bất kỳ lúc nào.
              </li>
              <li>
                <strong>Xóa dữ liệu cục bộ trên thiết bị:</strong> Xóa dữ liệu trình duyệt / bộ nhớ đệm của ứng dụng trong phần cài đặt thiết bị.
              </li>
            </ol>
          </section>

          <section className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Lock className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <span>6. Bảo mật truyền tải & Liên hệ</span>
            </h2>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              Mọi kết nối giữa ứng dụng với Google Drive API, Firebase và Gemini AI đều được mã hóa hoàn toàn qua HTTPS/TLS. Chúng tôi không bán, cho thuê hoặc chia sẻ dữ liệu cá nhân của người dùng cho bên thứ ba phục vụ mục đích quảng cáo.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Đường dẫn chính sách công khai dùng cho hồ sơ Google Play Console:{' '}
              <span className="font-mono text-slate-700 dark:text-slate-300 break-all">
                {policyUrl}
              </span>
            </p>
          </section>
        </SurfaceCard>
      </div>
    </div>
  );
}
