/**
 * Self-service "delete all my data" flow.
 *
 * The orchestration is kept free of Firebase/Drive imports so it can be unit tested with
 * injected dependencies. The browser wiring lives in accountDataDeletionFirebase.ts.
 */

export const APP_LOCAL_STORAGE_PREFIX = 'adc_';
export const DELETE_ALL_DATA_CONFIRMATION_PHRASE = 'XOA DU LIEU';

export type DeletionStepId = 'drive' | 'squads' | 'firestore' | 'device';
export type DeletionStepStatus = 'done' | 'skipped' | 'failed';

export interface DeletionStepResult {
  id: DeletionStepId;
  label: string;
  status: DeletionStepStatus;
  detail: string;
}

export interface AccountDataDeletionReport {
  ok: boolean;
  steps: DeletionStepResult[];
}

export interface AccountDataDeletionDeps {
  /** In-memory Google Drive OAuth token, or null in device-only mode / when Drive is not connected. */
  driveAccessToken: string | null;
  /** Root folder id already known to the app, if any. */
  knownDriveRootFolderId?: string | null;
  listDriveRootFolderIds?: (accessToken: string) => Promise<string[]>;
  deleteDriveFile?: (accessToken: string, fileId: string) => Promise<void>;
  /** Null when no Firebase user is signed in. */
  firestore: {
    listSquadMembershipIds: () => Promise<string[]>;
    leaveSquad: (squadId: string) => Promise<void>;
    /** Deletes users/{uid} and any legacy per-user documents. Returns how many documents were removed. */
    deleteUserDocuments: () => Promise<number>;
  } | null;
  /** Removes this app's data from the device. Returns how many entries were removed. */
  clearDeviceData: () => number;
}

function errorText(error: unknown): string {
  return error instanceof Error && error.message ? error.message : 'Lỗi không xác định.';
}

export function normalizeConfirmationInput(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

export function isDeleteConfirmationValid(raw: string): boolean {
  return normalizeConfirmationInput(raw) === DELETE_ALL_DATA_CONFIRMATION_PHRASE;
}

export function clearAppLocalStorage(
  storage: Pick<Storage, 'length' | 'key' | 'removeItem'>,
  prefix: string = APP_LOCAL_STORAGE_PREFIX
): number {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key && key.startsWith(prefix)) keys.push(key);
  }
  for (const key of keys) storage.removeItem(key);
  return keys.length;
}

export async function deleteAllUserData(deps: AccountDataDeletionDeps): Promise<AccountDataDeletionReport> {
  const steps: DeletionStepResult[] = [];

  // 1. Google Drive vault (plans, state file, progress images)
  {
    const label = 'Thư mục dữ liệu trên Google Drive';
    const token = deps.driveAccessToken;
    if (!token || !deps.deleteDriveFile) {
      steps.push({
        id: 'drive',
        label,
        status: 'skipped',
        detail: 'Chưa kết nối Google Drive trong phiên này nên không xóa được thư mục trên Drive.',
      });
    } else {
      try {
        const ids = new Set<string>();
        if (deps.knownDriveRootFolderId) ids.add(deps.knownDriveRootFolderId);
        if (deps.listDriveRootFolderIds) {
          for (const id of await deps.listDriveRootFolderIds(token)) ids.add(id);
        }
        for (const id of ids) {
          await deps.deleteDriveFile(token, id);
        }
        steps.push({
          id: 'drive',
          label,
          status: 'done',
          detail: ids.size > 0 ? `Đã xóa ${ids.size} thư mục ứng dụng trên Drive.` : 'Không tìm thấy thư mục nào trên Drive.',
        });
      } catch (error) {
        steps.push({ id: 'drive', label, status: 'failed', detail: errorText(error) });
      }
    }
  }

  // 2. Buddy Squads memberships, then 3. per-user Firestore documents
  if (!deps.firestore) {
    steps.push({
      id: 'squads',
      label: 'Nhóm Buddy Squad',
      status: 'skipped',
      detail: 'Chưa đăng nhập Google nên không có dữ liệu nhóm trên máy chủ.',
    });
    steps.push({
      id: 'firestore',
      label: 'Cài đặt nhắc nhở và dữ liệu cũ trên Firestore',
      status: 'skipped',
      detail: 'Chưa đăng nhập Google nên không có dữ liệu trên máy chủ.',
    });
  } else {
    const fs = deps.firestore;
    let squadsFailed = false;
    try {
      const squadIds = await fs.listSquadMembershipIds();
      const failures: string[] = [];
      for (const squadId of squadIds) {
        try {
          await fs.leaveSquad(squadId);
        } catch (error) {
          failures.push(`${squadId}: ${errorText(error)}`);
        }
      }
      squadsFailed = failures.length > 0;
      steps.push({
        id: 'squads',
        label: 'Nhóm Buddy Squad',
        status: squadsFailed ? 'failed' : 'done',
        detail: squadsFailed
          ? `Không rời được ${failures.length}/${squadIds.length} nhóm. ${failures.join('; ')}`
          : `Đã rời ${squadIds.length} nhóm và xóa hồ sơ thành viên của bạn.`,
      });
    } catch (error) {
      squadsFailed = true;
      steps.push({ id: 'squads', label: 'Nhóm Buddy Squad', status: 'failed', detail: errorText(error) });
    }

    try {
      const removed = await fs.deleteUserDocuments();
      steps.push({
        id: 'firestore',
        label: 'Cài đặt nhắc nhở và dữ liệu cũ trên Firestore',
        status: 'done',
        detail: `Đã xóa ${removed} tài liệu.`,
      });
    } catch (error) {
      steps.push({
        id: 'firestore',
        label: 'Cài đặt nhắc nhở và dữ liệu cũ trên Firestore',
        status: 'failed',
        detail: errorText(error),
      });
    }
  }

  // 4. Device data (local vault, preferences, cooldowns, theme)
  try {
    const removed = deps.clearDeviceData();
    steps.push({
      id: 'device',
      label: 'Dữ liệu trên thiết bị này',
      status: 'done',
      detail: `Đã xóa ${removed} mục lưu trên trình duyệt.`,
    });
  } catch (error) {
    steps.push({ id: 'device', label: 'Dữ liệu trên thiết bị này', status: 'failed', detail: errorText(error) });
  }

  return { ok: steps.every((s) => s.status !== 'failed'), steps };
}
