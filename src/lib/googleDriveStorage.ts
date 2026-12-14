import type { DailyGoalData } from './dailyGoal.ts';
import type { ReminderSettings } from './firestoreReminder.ts';
import type { SmartwatchConnectionData } from './smartwatch.ts';
import {
  CONSENT_POLICY_VERSION,
  GOAL_LABELS,
  SPORT_LABELS,
  type ConsentRecord,
  type GoalData,
  type ProfileData,
  type WorkoutPlanData,
} from '../shared/types.ts';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';

export const DRIVE_ROOT_FOLDER_NAME = 'AI Discipline Coach';
export const DRIVE_PLANS_FOLDER_NAME = 'Ke hoach & Du lieu';
export const DRIVE_IMAGES_FOLDER_NAME = 'Hinh anh tien do';
export const DRIVE_STATE_FILENAME = 'coach-state.json';
export const DRIVE_GEMINI_CONTEXT_FILENAME = 'AI-Discipline-Coach-Context.md';

export const MAX_PROGRESS_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

export interface DriveWorkspaceFolders {
  rootFolderId: string;
  rootFolderUrl: string;
  plansFolderId: string;
  plansFolderUrl: string;
  imagesFolderId: string;
  imagesFolderUrl: string;
}

export interface DriveProgressImage {
  id: string;
  name: string;
  mimeType: string;
  createdTime: string;
  sizeBytes: number;
  webViewLink: string;
}

export interface DriveVaultState {
  schemaVersion: string;
  updatedAt: string;
  profile: ProfileData | null;
  goal: GoalData | null;
  consent: ConsentRecord;
  plans: WorkoutPlanData[];
  dailyGoals: DailyGoalData[];
  reminder: ReminderSettings | null;
  smartwatchConnection: SmartwatchConnectionData | null;
}

export function buildDriveFolderUrl(folderId: string): string {
  return `https://drive.google.com/drive/folders/${encodeURIComponent(folderId)}`;
}

export function buildDriveFileUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`;
}

export function createEmptyDriveVaultState(): DriveVaultState {
  return {
    schemaVersion: '2026-drive-v1',
    updatedAt: new Date().toISOString(),
    profile: null,
    goal: null,
    consent: {
      policyVersion: CONSENT_POLICY_VERSION,
      aiHealthDataConsent: false,
      guardianConsentConfirmed: false,
      medicalClearanceAcknowledged: false,
    },
    plans: [],
    dailyGoals: [],
    reminder: null,
    smartwatchConnection: null,
  };
}

/**
 * Privacy-minimized Markdown summary stored in the user's own Google Drive
 * so they can reference it via `@Google Drive` inside https://gemini.google.com/.
 * Never writes fullName or email into this AI context document.
 */
export function buildGeminiContextMarkdown(state: DriveVaultState): string {
  const latestPlan = state.plans[0] ?? null;
  const ageGroup = !state.profile
    ? 'chưa cập nhật'
    : state.profile.age < 16
      ? 'thiếu niên (<16)'
      : state.profile.age < 18
        ? 'vị thành niên (16-17)'
        : state.profile.age >= 60
          ? 'trên 60 tuổi'
          : 'người trưởng thành (18-59)';

  const sportsList = state.goal?.sports?.length
    ? state.goal.sports
    : state.goal?.sport
      ? [state.goal.sport]
      : [];
  const sportsText = sportsList.map((s) => SPORT_LABELS[s]?.label ?? s).join(' + ') || 'Chưa chọn';
  const goalLabel = state.goal
    ? GOAL_LABELS[state.goal.goalType]?.label ?? state.goal.goalType
    : 'Chưa thiết lập';

  const completedGoalsCount = state.dailyGoals.filter((g) => g.completed).length;

  const lines: string[] = [
    '# AI Discipline Coach — Hồ sơ Chiến lược Cá nhân (Google Drive Context)',
    '',
    `> Cập nhật gần nhất: ${state.updatedAt}`,
    '> Lưu ý quyền riêng tư: Tệp này đã loại bỏ họ tên và email để bạn có thể yên tâm đính kèm hoặc gọi `@Google Drive` trực tiếp trên gemini.google.com.',
    '',
    '## 1. Thể trạng & Ngưỡng an toàn (tối giản)',
  ];

  if (state.profile) {
    lines.push(`- Nhóm tuổi: ${ageGroup}`);
    lines.push(`- Chiều cao / Cân nặng: ${state.profile.heightCm} cm / ${state.profile.weightKg} kg`);
    lines.push(`- Trình độ hiện tại: ${state.profile.fitnessLevel}`);
    lines.push(`- Tần suất mong muốn: ${state.profile.daysPerWeek} buổi/tuần`);
    lines.push(`- Dụng cụ sẵn có: ${state.profile.equipment}`);
    lines.push(
      `- Giới hạn sức khỏe: ${
        state.profile.healthLimitations.length > 0
          ? state.profile.healthLimitations.join(', ')
          : 'Không có giới hạn đặc biệt'
      }`
    );
  } else {
    lines.push('- Chưa thiết lập hồ sơ thể chất.');
  }

  lines.push('', '## 2. Mục tiêu hiện tại');
  if (state.goal) {
    lines.push(`- Bộ môn: ${sportsText}`);
    lines.push(`- Mục tiêu trọng tâm: ${goalLabel}`);
    lines.push(`- Thời hạn lộ trình: ${state.goal.durationWeeks} tuần`);
    if (state.goal.measurableGoal) {
      lines.push(
        `- Chỉ số đo lường: ${state.goal.measurableGoal.targetLabel} (${state.goal.measurableGoal.currentValue} -> ${state.goal.measurableGoal.targetValue} ${state.goal.measurableGoal.unit})`
      );
    }
  } else {
    lines.push('- Chưa thiết lập mục tiêu.');
  }

  lines.push('', '## 3. Chiến lược & Tiến độ gần nhất');
  if (latestPlan) {
    const workoutDays = latestPlan.scheduleJson.filter((d) => !d.isRestDay);
    const checkedWorkouts = workoutDays.filter((d) =>
      latestPlan.completedDays.includes(d.dayIndex)
    ).length;
    lines.push(`- Phiên bản kế hoạch: v${latestPlan.versionNumber ?? 1} (Tuần ${latestPlan.weekNumber})`);
    lines.push(`- Tóm tắt chiến lược: ${latestPlan.strategySummary}`);
    lines.push(`- Chế độ thận trọng: ${latestPlan.cautiousMode ? 'Đang bật' : 'Tiêu chuẩn'}`);
    lines.push(`- Check-in ngày tập tuần hiện tại: ${checkedWorkouts}/${workoutDays.length} buổi`);
    lines.push(`- Lưu ý an toàn: ${latestPlan.safetyAlert}`);
  } else {
    lines.push('- Chưa có kế hoạch tập luyện nào được tạo.');
  }

  lines.push('', '## 4. Kỷ luật mục tiêu nhỏ hằng ngày');
  lines.push(
    `- Tổng mục tiêu nhỏ đã hoàn thành: ${completedGoalsCount}/${state.dailyGoals.length} ngày ghi nhận`
  );
  lines.push('');

  return lines.join('\n');
}

export function buildPlanMarkdownDocument(plan: WorkoutPlanData): string {
  const sports = (plan.sports?.length ? plan.sports : [plan.sport])
    .map((s) => SPORT_LABELS[s]?.label ?? s)
    .join(' + ');
  const goalLabel = GOAL_LABELS[plan.goalType]?.label ?? plan.goalType;

  const lines: string[] = [
    `# Kế hoạch AI Discipline Coach — Phiên bản v${plan.versionNumber ?? 1}`,
    '',
    `- **Ngày tạo**: ${plan.createdAt}`,
    `- **Bộ môn**: ${sports}`,
    `- **Mục tiêu**: ${goalLabel} (${plan.durationWeeks} tuần)`,
    `- **Chế độ thận trọng**: ${plan.cautiousMode ? 'Bật' : 'Tiêu chuẩn'}`,
    `- **Lý do phiên bản**: ${plan.revisionReason || 'Khởi tạo chiến lược'}`,
    '',
    '## Tóm tắt chiến lược',
    plan.strategySummary,
    '',
    '## Lưu ý an toàn',
    plan.safetyAlert,
    '',
  ];

  if (plan.strategyV2) {
    lines.push('## Lộ trình giai đoạn (Strategy v2)');
    for (const phase of plan.strategyV2.phases) {
      lines.push(
        `- **Giai đoạn ${phase.phaseNumber} (${phase.name} · Tuần ${phase.weekStart}–${phase.weekEnd})**: ${phase.objective} — Cột mốc: ${phase.milestone}`
      );
    }
    lines.push('');
  }

  lines.push('## Lịch tập chi tiết 7 ngày');
  for (const day of plan.scheduleJson) {
    lines.push(
      '',
      `### ${day.dayLabel}: ${day.title} (${day.isRestDay ? 'Ngày nghỉ' : `${day.estimatedMinutes} phút · Cường độ ${day.intensity}`})`
    );
    lines.push(`- Trọng tâm: ${day.focusArea}`);
    lines.push(`- Khởi động: ${day.warmup}`);
    if (day.exercises.length > 0) {
      for (const ex of day.exercises) {
        lines.push(
          `  - **${ex.name}**: ${ex.sets} × ${ex.repsOrDuration} (Nghỉ ${ex.restSeconds}s) — ${ex.note}`
        );
      }
    }
    lines.push(`- Giãn cơ: ${day.cooldown}`);
    lines.push(`- An toàn buổi tập: ${day.safetyNote}`);
  }
  lines.push('');
  return lines.join('\n');
}

function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function driveFetchJson<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.headers ?? {}),
    },
  });

  if (res.status === 401) {
    throw new Error(
      'Phiên kết nối Google Drive đã hết hạn. Vui lòng nhấn "Kết nối lại Google Drive" để tiếp tục.'
    );
  }

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
    };
    throw new Error(
      errBody.error?.message || `Không thể truy cập Google Drive (mã lỗi ${res.status}).`
    );
  }

  if (res.status === 204) {
    return {} as T;
  }

  return (await res.json()) as T;
}

async function findFolderByName(
  accessToken: string,
  name: string,
  parentId?: string
): Promise<{ id: string; webViewLink?: string } | null> {
  const clauses = [
    `name = '${escapeDriveQueryValue(name)}'`,
    `mimeType = '${FOLDER_MIME}'`,
    'trashed = false',
  ];
  if (parentId) {
    clauses.push(`'${escapeDriveQueryValue(parentId)}' in parents`);
  }
  const params = new URLSearchParams({
    q: clauses.join(' and '),
    fields: 'files(id, name, webViewLink)',
    pageSize: '5',
    orderBy: 'createdTime asc',
  });
  const data = await driveFetchJson<{
    files?: Array<{ id: string; name: string; webViewLink?: string }>;
  }>(`${DRIVE_API_BASE}/files?${params.toString()}`, accessToken);

  return data.files && data.files.length > 0 ? data.files[0] : null;
}

async function createFolder(
  accessToken: string,
  name: string,
  parentId?: string
): Promise<{ id: string; webViewLink?: string }> {
  const metadata: Record<string, unknown> = {
    name,
    mimeType: FOLDER_MIME,
  };
  if (parentId) {
    metadata.parents = [parentId];
  }
  return driveFetchJson<{ id: string; webViewLink?: string }>(
    `${DRIVE_API_BASE}/files?fields=id,name,webViewLink`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(metadata),
    }
  );
}

async function ensureFolder(
  accessToken: string,
  name: string,
  parentId?: string
): Promise<{ id: string; url: string }> {
  const existing = await findFolderByName(accessToken, name, parentId);
  if (existing) {
    return {
      id: existing.id,
      url: existing.webViewLink || buildDriveFolderUrl(existing.id),
    };
  }
  const created = await createFolder(accessToken, name, parentId);
  return {
    id: created.id,
    url: created.webViewLink || buildDriveFolderUrl(created.id),
  };
}

export async function ensureDriveWorkspaceFolders(
  accessToken: string
): Promise<DriveWorkspaceFolders> {
  const root = await ensureFolder(accessToken, DRIVE_ROOT_FOLDER_NAME);
  const [plans, images] = await Promise.all([
    ensureFolder(accessToken, DRIVE_PLANS_FOLDER_NAME, root.id),
    ensureFolder(accessToken, DRIVE_IMAGES_FOLDER_NAME, root.id),
  ]);

  return {
    rootFolderId: root.id,
    rootFolderUrl: root.url,
    plansFolderId: plans.id,
    plansFolderUrl: plans.url,
    imagesFolderId: images.id,
    imagesFolderUrl: images.url,
  };
}

async function findFileInFolder(
  accessToken: string,
  fileName: string,
  folderId: string
): Promise<{ id: string; webViewLink?: string } | null> {
  const q = [
    `name = '${escapeDriveQueryValue(fileName)}'`,
    `'${escapeDriveQueryValue(folderId)}' in parents`,
    'trashed = false',
  ].join(' and ');
  const params = new URLSearchParams({
    q,
    fields: 'files(id, name, webViewLink)',
    pageSize: '5',
    orderBy: 'modifiedTime desc',
  });
  const data = await driveFetchJson<{
    files?: Array<{ id: string; name: string; webViewLink?: string }>;
  }>(`${DRIVE_API_BASE}/files?${params.toString()}`, accessToken);
  return data.files && data.files.length > 0 ? data.files[0] : null;
}

async function upsertTextFileInFolder(
  accessToken: string,
  folderId: string,
  fileName: string,
  mimeType: string,
  content: string
): Promise<{ id: string; webViewLink: string }> {
  const existing = await findFileInFolder(accessToken, fileName, folderId);

  if (existing) {
    const updated = await driveFetchJson<{ id: string; webViewLink?: string }>(
      `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(existing.id)}?uploadType=media&fields=id,webViewLink`,
      accessToken,
      {
        method: 'PATCH',
        headers: { 'Content-Type': `${mimeType}; charset=UTF-8` },
        body: content,
      }
    );
    return {
      id: updated.id,
      webViewLink: updated.webViewLink || existing.webViewLink || buildDriveFileUrl(updated.id),
    };
  }

  const boundary = `adc_boundary_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const metadata = JSON.stringify({
    name: fileName,
    mimeType,
    parents: [folderId],
  });

  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    `Content-Type: ${mimeType}; charset=UTF-8`,
    '',
    content,
    `--${boundary}--`,
  ].join('\r\n');

  const created = await driveFetchJson<{ id: string; webViewLink?: string }>(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,webViewLink`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    }
  );

  return {
    id: created.id,
    webViewLink: created.webViewLink || buildDriveFileUrl(created.id),
  };
}

export async function loadDriveVaultState(
  accessToken: string,
  plansFolderId: string
): Promise<DriveVaultState> {
  const existing = await findFileInFolder(accessToken, DRIVE_STATE_FILENAME, plansFolderId);
  if (!existing) {
    return createEmptyDriveVaultState();
  }

  const res = await fetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(existing.id)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (res.status === 401) {
    throw new Error('Phiên kết nối Google Drive đã hết hạn. Vui lòng kết nối lại Google Drive.');
  }
  if (!res.ok) {
    throw new Error(`Không thể đọc dữ liệu từ Google Drive (mã lỗi ${res.status}).`);
  }

  const parsed = (await res.json().catch(() => null)) as Partial<DriveVaultState> | null;
  const fallback = createEmptyDriveVaultState();
  if (!parsed || typeof parsed !== 'object') {
    return fallback;
  }

  return {
    schemaVersion: typeof parsed.schemaVersion === 'string' ? parsed.schemaVersion : fallback.schemaVersion,
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : fallback.updatedAt,
    profile: parsed.profile ?? null,
    goal: parsed.goal ?? null,
    consent: parsed.consent ?? fallback.consent,
    plans: Array.isArray(parsed.plans) ? parsed.plans : [],
    dailyGoals: Array.isArray(parsed.dailyGoals) ? parsed.dailyGoals : [],
    reminder: parsed.reminder ?? null,
    smartwatchConnection: parsed.smartwatchConnection ?? null,
  };
}

export async function saveDriveVaultState(
  accessToken: string,
  plansFolderId: string,
  state: DriveVaultState
): Promise<DriveVaultState> {
  const nextState: DriveVaultState = {
    ...state,
    updatedAt: new Date().toISOString(),
  };

  await Promise.all([
    upsertTextFileInFolder(
      accessToken,
      plansFolderId,
      DRIVE_STATE_FILENAME,
      'application/json',
      JSON.stringify(nextState, null, 2)
    ),
    upsertTextFileInFolder(
      accessToken,
      plansFolderId,
      DRIVE_GEMINI_CONTEXT_FILENAME,
      'text/markdown',
      buildGeminiContextMarkdown(nextState)
    ),
  ]);

  return nextState;
}

export async function savePlanMarkdownToDrive(
  accessToken: string,
  plansFolderId: string,
  plan: WorkoutPlanData
): Promise<{ id: string; webViewLink: string; fileName: string }> {
  const datePart = (plan.createdAt || new Date().toISOString()).slice(0, 10);
  const fileName = `Ke-hoach-v${plan.versionNumber ?? 1}-${datePart}.md`;
  const saved = await upsertTextFileInFolder(
    accessToken,
    plansFolderId,
    fileName,
    'text/markdown',
    buildPlanMarkdownDocument(plan)
  );
  return { ...saved, fileName };
}

export async function listDriveProgressImages(
  accessToken: string,
  imagesFolderId: string
): Promise<DriveProgressImage[]> {
  const q = [
    `'${escapeDriveQueryValue(imagesFolderId)}' in parents`,
    "mimeType contains 'image/'",
    'trashed = false',
  ].join(' and ');
  const params = new URLSearchParams({
    q,
    fields: 'files(id, name, mimeType, createdTime, size, webViewLink)',
    pageSize: '24',
    orderBy: 'createdTime desc',
  });
  const data = await driveFetchJson<{
    files?: Array<{
      id: string;
      name: string;
      mimeType: string;
      createdTime?: string;
      size?: string;
      webViewLink?: string;
    }>;
  }>(`${DRIVE_API_BASE}/files?${params.toString()}`, accessToken);

  return (data.files ?? []).map((item) => ({
    id: item.id,
    name: item.name,
    mimeType: item.mimeType,
    createdTime: item.createdTime || new Date().toISOString(),
    sizeBytes: Number(item.size) || 0,
    webViewLink: item.webViewLink || buildDriveFileUrl(item.id),
  }));
}

export async function uploadDriveProgressImage(
  accessToken: string,
  imagesFolderId: string,
  file: File
): Promise<DriveProgressImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WebP).');
  }
  if (file.size > MAX_PROGRESS_IMAGE_BYTES) {
    throw new Error('Ảnh vượt quá giới hạn 10 MB. Vui lòng chọn ảnh nhẹ hơn.');
  }

  const todayStamp = new Date().toISOString().slice(0, 10);
  const safeBaseName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64) || 'progress.jpg';
  const finalName = `${todayStamp}_${safeBaseName}`;

  const metadata = new Blob(
    [
      JSON.stringify({
        name: finalName,
        mimeType: file.type,
        parents: [imagesFolderId],
      }),
    ],
    { type: 'application/json' }
  );

  const formData = new FormData();
  formData.append('metadata', metadata);
  formData.append('file', file);

  const created = await driveFetchJson<{
    id: string;
    name: string;
    mimeType: string;
    createdTime?: string;
    size?: string;
    webViewLink?: string;
  }>(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,mimeType,createdTime,size,webViewLink`,
    accessToken,
    {
      method: 'POST',
      body: formData,
    }
  );

  return {
    id: created.id,
    name: created.name,
    mimeType: created.mimeType || file.type,
    createdTime: created.createdTime || new Date().toISOString(),
    sizeBytes: Number(created.size) || file.size,
    webViewLink: created.webViewLink || buildDriveFileUrl(created.id),
  };
}

export async function fetchDriveImageBlobUrl(
  accessToken: string,
  fileId: string
): Promise<string | null> {
  const res = await fetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) return null;
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

/**
 * Lists every top-level "AI Discipline Coach" folder this app created in the user's Drive.
 * With the drive.file scope Drive only returns files the app itself created, so this never
 * touches the user's other files.
 */
export async function listDriveAppRootFolderIds(accessToken: string): Promise<string[]> {
  const params = new URLSearchParams({
    q: [
      `name = '${escapeDriveQueryValue(DRIVE_ROOT_FOLDER_NAME)}'`,
      `mimeType = '${FOLDER_MIME}'`,
      "'root' in parents",
      'trashed = false',
    ].join(' and '),
    fields: 'files(id)',
    pageSize: '20',
  });
  const data = await driveFetchJson<{ files?: Array<{ id: string }> }>(
    `${DRIVE_API_BASE}/files?${params.toString()}`,
    accessToken
  );
  return (data.files ?? []).map((f) => f.id);
}

export async function deleteDriveFile(accessToken: string, fileId: string): Promise<void> {
  await driveFetchJson<Record<string, never>>(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}`,
    accessToken,
    { method: 'DELETE' }
  );
}
