import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ExternalLink,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DRIVE_IMAGES_FOLDER_NAME,
  DRIVE_PLANS_FOLDER_NAME,
  DRIVE_ROOT_FOLDER_NAME,
  fetchDriveImageBlobUrl,
  type DriveProgressImage,
  type DriveWorkspaceFolders,
} from '../lib/googleDriveStorage.ts';
import { AlertBanner, BottomSheet, Button, EmptyState, SurfaceCard } from './ui/DesignSystem.tsx';

const VAULT_HERO_IMAGE = '/src/assets/images/hero_drive_vault_1796129439005.jpg';

interface DriveVaultPanelProps {
  isDriveConnected: boolean;
  isLocalOnlyMode: boolean;
  isConnectingDrive: boolean;
  folders: DriveWorkspaceFolders | null;
  images: DriveProgressImage[];
  accessToken: string | null;
  isUploadingImage: boolean;
  isRefreshingVault: boolean;
  lastSyncedAt?: string;
  onConnectDrive: () => Promise<void>;
  onRefreshVault: () => Promise<void>;
  onUploadImage: (file: File) => Promise<void>;
  onDeleteImage: (image: DriveProgressImage) => Promise<void>;
  compact?: boolean;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(
    2,
    '0'
  )}/${date.getFullYear()}`;
}

function DriveImageThumbnail({
  image,
  accessToken,
}: {
  image: DriveProgressImage;
  accessToken: string | null;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    if (!accessToken) return;

    void fetchDriveImageBlobUrl(accessToken, image.id)
      .then((url) => {
        if (!active) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setBlobUrl(url);
        if (!url) setFailed(true);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [accessToken, image.id]);

  if (!blobUrl || failed) {
    return (
      <div className="w-full aspect-[4/3] rounded-xl bg-slate-100 dark:bg-[#1A2430] flex flex-col items-center justify-center gap-1.5 text-slate-400 dark:text-slate-500">
        <ImageIcon className="w-6 h-6" />
        <span className="text-[11px] font-medium">Ảnh trên Drive</span>
      </div>
    );
  }

  return (
    <img
      src={blobUrl}
      alt={image.name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full aspect-[4/3] object-cover rounded-xl bg-slate-100 dark:bg-[#1A2430]"
    />
  );
}

export function DriveVaultPanel({
  isDriveConnected,
  isLocalOnlyMode,
  isConnectingDrive,
  folders,
  images,
  accessToken,
  isUploadingImage,
  isRefreshingVault,
  lastSyncedAt,
  onConnectDrive,
  onRefreshVault,
  onUploadImage,
  onDeleteImage,
  compact = false,
}: DriveVaultPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [heroFailed, setHeroFailed] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<DriveProgressImage | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    await onUploadImage(file);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    try {
      await onDeleteImage(pendingDelete);
      setPendingDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <SurfaceCard ariaLabel="Kho lưu trữ riêng trên Google Drive của khách hàng" className="p-0 overflow-hidden">
      {/* Editorial Header Banner */}
      <div className="relative h-32 sm:h-36 bg-slate-900 overflow-hidden">
        {!heroFailed ? (
          <img
            src={VAULT_HERO_IMAGE}
            alt="Bàn làm việc tối giản với đồng hồ bấm giờ và sổ ghi chép luyện tập"
            referrerPolicy="no-referrer"
            onError={() => setHeroFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-slate-950/20" />
        <div className="absolute inset-0 p-5 flex flex-col justify-end text-white">
          <div className="flex items-center gap-2 text-[11px] font-medium text-teal-300">
            <HardDrive className="w-3.5 h-3.5 shrink-0" />
            <span>Lưu trữ 100% tại Google Drive cá nhân · App không lưu dữ liệu khách hàng</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold tracking-tight mt-0.5 text-balance">
            Kho lưu trữ Kế hoạch & Hình ảnh trên Google Drive
          </h2>
        </div>
      </div>

      <div className="p-5 sm:p-6 space-y-5">
        {!isDriveConnected ? (
          <div className="space-y-4">
            <AlertBanner
              tone={isLocalOnlyMode ? 'info' : 'warning'}
              title={
                isLocalOnlyMode
                  ? 'Đang ở Chế độ Cục bộ trên trình duyệt'
                  : 'Cần kết nối lại phiên Google Drive'
              }
            >
              {isLocalOnlyMode
                ? 'Dữ liệu hiện chỉ tạm giữ trên trình duyệt của bạn (ứng dụng không gửi lên máy chủ nào). Kết nối Google Drive để tự động tạo thư mục riêng lưu Kế hoạch và Hình ảnh tiến độ trên Drive của bạn.'
                : 'Vì lý do bảo mật, quyền truy cập Google Drive chỉ giữ trong bộ nhớ phiên làm việc hiện tại. Bấm nút bên dưới để mở lại kho Google Drive cá nhân của bạn.'}
            </AlertBanner>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="primary"
                size="lg"
                onClick={() => void onConnectDrive()}
                disabled={isConnectingDrive}
              >
                <HardDrive className="w-4 h-4" />
                <span>
                  {isConnectingDrive
                    ? 'Đang kết nối Google Drive...'
                    : 'Kết nối Google Drive & Tạo thư mục riêng'}
                </span>
              </Button>

              <a
                href="https://drive.google.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#16202B] hover:bg-slate-50 dark:hover:bg-[#1A2430] text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
              >
                <ExternalLink className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span>Mở Google Drive của tôi</span>
              </a>
            </div>
          </div>
        ) : (
          <>
            {/* Zero-server guarantee + Folder quick links */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    Đã liên kết trực tiếp thư mục &ldquo;{DRIVE_ROOT_FOLDER_NAME}&rdquo;
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Toàn bộ hồ sơ, kế hoạch và ảnh tiến độ nằm riêng trên Google Drive của bạn.
                    {lastSyncedAt ? ` Đồng bộ lúc ${formatShortDate(lastSyncedAt)}.` : ''}
                  </p>
                </div>
              </div>

              <Button
                variant="ghost"
                size="md"
                onClick={() => void onRefreshVault()}
                disabled={isRefreshingVault}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingVault ? 'animate-spin' : ''}`} />
                <span>Làm mới</span>
              </Button>
            </div>

            {/* Direct Drive Folder Links */}
            {folders && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <a
                  href={folders.rootFolderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[64px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#16202B] hover:border-teal-600 dark:hover:border-teal-500 p-3.5 flex items-center justify-between gap-3 transition-colors group"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                      {DRIVE_ROOT_FOLDER_NAME}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Thư mục gốc của bạn
                    </p>
                  </div>
                  <ExternalLink className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                </a>

                <a
                  href={folders.plansFolderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[64px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#16202B] hover:border-teal-600 dark:hover:border-teal-500 p-3.5 flex items-center justify-between gap-3 transition-colors group"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                      {DRIVE_PLANS_FOLDER_NAME}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Kế hoạch (.md) & dữ liệu
                    </p>
                  </div>
                  <FolderOpen className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                </a>

                <a
                  href={folders.imagesFolderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[64px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#16202B] hover:border-teal-600 dark:hover:border-teal-500 p-3.5 flex items-center justify-between gap-3 transition-colors group"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                      {DRIVE_IMAGES_FOLDER_NAME}
                    </p>
                    <p className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400 mt-0.5">
                      {images.length} ảnh đã lưu trên Drive
                    </p>
                  </div>
                  <Camera className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                </a>
              </div>
            )}

            {/* Progress Image Upload & Gallery */}
            {!compact && (
              <div className="pt-2 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Ảnh tiến độ tập luyện (lưu thẳng vào Google Drive)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Chụp ảnh vóc dáng, đường chạy hoặc buổi tập — tệp tải thẳng vào thư mục &ldquo;{DRIVE_IMAGES_FOLDER_NAME}&rdquo;.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleFileChange(e)}
                      className="hidden"
                    />
                    <Button
                      variant="primary"
                      size="md"
                      disabled={isUploadingImage}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload className="w-4 h-4" />
                      <span>{isUploadingImage ? 'Đang tải lên Drive...' : 'Tải ảnh tiến độ lên Drive'}</span>
                    </Button>
                  </div>
                </div>

                {images.length === 0 ? (
                  <EmptyState
                    title="Chưa có ảnh tiến độ nào trong thư mục Drive"
                    description="Hãy tải ảnh buổi tập đầu tiên lên để lưu giữ hành trình rèn luyện kỷ luật ngay trên Google Drive của riêng bạn."
                  />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {images.map((image) => (
                      <div
                        key={image.id}
                        className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#16202B] p-2.5 flex flex-col gap-2"
                      >
                        <DriveImageThumbnail image={image} accessToken={accessToken} />
                        <div className="px-1 space-y-1">
                          <p
                            title={image.name}
                            className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate"
                          >
                            {image.name}
                          </p>
                          <p className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                            {formatShortDate(image.createdTime)} · {formatBytes(image.sizeBytes)}
                          </p>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                          <a
                            href={image.webViewLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[38px] px-2.5 rounded-lg text-xs font-semibold text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 inline-flex items-center gap-1 transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Xem trên Drive</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(image)}
                            aria-label={`Xóa ảnh ${image.name} khỏi Google Drive`}
                            className="min-h-[38px] min-w-[38px] rounded-lg text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 inline-flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Mandatory Explicit Confirmation Dialog before Deleting User Drive File */}
      <BottomSheet
        open={Boolean(pendingDelete)}
        onClose={() => {
          if (!isDeleting) setPendingDelete(null);
        }}
        title="Xác nhận xóa ảnh khỏi Google Drive?"
        subtitle="Thao tác này sẽ xóa tệp khỏi thư mục Hinh anh tien do trên Google Drive của bạn."
        footer={
          <div className="flex flex-col sm:flex-row gap-2.5">
            <Button
              variant="secondary"
              size="lg"
              fullWidth
              disabled={isDeleting}
              onClick={() => setPendingDelete(null)}
            >
              Hủy bỏ
            </Button>
            <Button
              variant="danger"
              size="lg"
              fullWidth
              disabled={isDeleting}
              onClick={() => void confirmDelete()}
            >
              <Trash2 className="w-4 h-4" />
              <span>{isDeleting ? 'Đang xóa khỏi Drive...' : 'Xác nhận xóa ảnh'}</span>
            </Button>
          </div>
        }
      >
        {pendingDelete && (
          <div className="rounded-xl bg-rose-50/70 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 p-4 text-xs text-rose-950 dark:text-rose-100 space-y-1">
            <p className="font-semibold">Tệp sẽ bị xóa:</p>
            <p className="font-mono-num break-all">{pendingDelete.name}</p>
            <p className="text-rose-800 dark:text-rose-200/90 pt-1">
              Ứng dụng không lưu bản sao dự phòng nào. Hãy chắc chắn bạn muốn xóa tệp này trên Google Drive.
            </p>
          </div>
        )}
      </BottomSheet>
    </SurfaceCard>
  );
}
