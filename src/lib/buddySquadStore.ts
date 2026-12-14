import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from './firebase.ts';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface UserSquadMembershipRecord {
  uid: string;
  squadId: string;
  squadName: string;
  role: 'creator' | 'member';
  joinedAt: string;
  updatedAt: string;
}

export interface BuddySquadRecord {
  squadId: string;
  inviteCode: string;
  name: string;
  weeklyGoalLabel: string;
  creatorUid: string;
  memberCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface BuddySquadMemberRecord {
  uid: string;
  squadId: string;
  nickname: string;
  role: 'creator' | 'member';
  streakDays: number;
  weeklyCheckIns: number;
  lastCheckInDateKey: string;
  primarySportLabel: string;
  joinedAt: string;
  updatedAt: string;
}

export interface BuddySquadNudgeRecord {
  id: string;
  squadId: string;
  fromUid: string;
  fromNickname: string;
  toUid: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export const PRESET_NUDGE_MESSAGES = [
  'Ê bạn ơi, hôm nay chưa check-in kìa! 20 phút là xong buổi tập rồi!',
  'Đừng để đứt chuỗi kỷ luật nhé! Mình vừa tập xong, tới lượt bạn đó!',
  'Xỏ giày / trải thảm ngay thôi — chỉ cần bắt đầu 5 phút đầu tiên!',
  'Cố lên đồng đội! Hoàn thành hôm nay để giữ vững hạng nhóm tuần này!',
] as const;

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const NUDGE_COOLDOWN_MS = 60 * 60 * 1000; // 60 minutes anti-spam per target
const NUDGE_COOLDOWN_STORAGE_KEY = 'adc_buddy_nudge_cooldowns_v1';
const LOCAL_DEMO_SQUAD_STORAGE_KEY = 'adc_local_demo_buddy_squad_v1';

export function generateSquadInviteCode(randomFn: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    const idx = Math.floor(randomFn() * INVITE_ALPHABET.length);
    code += INVITE_ALPHABET[idx] ?? 'A';
  }
  return code;
}

export function normalizeInviteCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

export function isValidInviteCode(code: string): boolean {
  return /^[A-Z0-9]{6}$/.test(code);
}

export function buildInviteShareUrl(inviteCode: string, origin?: string): string {
  const safeCode = normalizeInviteCode(inviteCode);
  const base =
    origin ??
    (typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://ai-discipline-coach.app');
  const separator = base.includes('?') ? '&' : '?';
  return `${base}${separator}join=${encodeURIComponent(safeCode)}`;
}

export function buildInviteShareText(squadName: string, inviteCode: string, origin?: string): string {
  const url = buildInviteShareUrl(inviteCode, origin);
  return `🏋️ Mời bạn tham gia nhóm tập kỷ luật "${squadName}" trên AI Discipline Coach!\n🔑 Mã phòng: ${inviteCode}\n👉 Tham gia nhanh: ${url}\n(Chỉ chia sẻ chuỗi ngày & check-in, dữ liệu sức khỏe cá nhân vẫn giữ riêng 100% trên Google Drive của mỗi người.)`;
}

export function canSendNudgeNow(
  targetUid: string,
  lastSentMap: Record<string, number>,
  nowMs: number = Date.now()
): { allowed: boolean; remainingMinutes: number } {
  const lastTs = lastSentMap[targetUid];
  if (!lastTs || !Number.isFinite(lastTs)) {
    return { allowed: true, remainingMinutes: 0 };
  }
  const diff = nowMs - lastTs;
  if (diff >= NUDGE_COOLDOWN_MS) {
    return { allowed: true, remainingMinutes: 0 };
  }
  return {
    allowed: false,
    remainingMinutes: Math.max(1, Math.ceil((NUDGE_COOLDOWN_MS - diff) / 60_000)),
  };
}

export function readNudgeCooldownMap(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(NUDGE_COOLDOWN_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function recordNudgeSentTimestamp(targetUid: string, nowMs: number = Date.now()): Record<string, number> {
  const next = { ...readNudgeCooldownMap(), [targetUid]: nowMs };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(NUDGE_COOLDOWN_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage limits
    }
  }
  return next;
}

function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

function sanitizeNickname(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, 40);
  return cleaned.length > 0 ? cleaned : 'Thành viên kỷ luật';
}

function sanitizeSquadName(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, 60);
  return cleaned.length >= 2 ? cleaned : 'Nhóm Kỷ Luật Sáng';
}

function sanitizeGoalLabel(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, 100);
  return cleaned.length >= 2 ? cleaned : 'Duy trì ít nhất 3 buổi tập mỗi tuần';
}

function sanitizeSportLabel(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, 40);
  return cleaned.length > 0 ? cleaned : 'Tập tại nhà';
}

function sanitizeDateKey(raw: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : '';
}

export interface MemberProgressSnapshot {
  nickname: string;
  streakDays: number;
  weeklyCheckIns: number;
  lastCheckInDateKey: string;
  primarySportLabel: string;
}

export async function createBuddySquad(
  user: User,
  params: {
    squadName: string;
    weeklyGoalLabel: string;
    memberProgress: MemberProgressSnapshot;
  }
): Promise<BuddySquadRecord> {
  const code = generateSquadInviteCode();
  const safeName = sanitizeSquadName(params.squadName);
  const safeGoal = sanitizeGoalLabel(params.weeklyGoalLabel);
  const safeNickname = sanitizeNickname(params.memberProgress.nickname);
  const safeSport = sanitizeSportLabel(params.memberProgress.primarySportLabel);
  const safeDateKey = sanitizeDateKey(params.memberProgress.lastCheckInDateKey);
  const safeStreak = Math.max(0, Math.min(3650, Math.round(params.memberProgress.streakDays || 0)));
  const safeWeekly = Math.max(0, Math.min(7, Math.round(params.memberProgress.weeklyCheckIns || 0)));

  const squadPath = `squads/${code}`;
  try {
    const batch = writeBatch(db);
    const squadRef = doc(db, 'squads', code);
    const memberRef = doc(db, 'squads', code, 'members', user.uid);
    const membershipRef = doc(db, 'users', user.uid, 'squadMemberships', code);

    batch.set(squadRef, {
      squadId: code,
      inviteCode: code,
      name: safeName,
      weeklyGoalLabel: safeGoal,
      creatorUid: user.uid,
      memberCount: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(memberRef, {
      uid: user.uid,
      squadId: code,
      nickname: safeNickname,
      role: 'creator',
      streakDays: safeStreak,
      weeklyCheckIns: safeWeekly,
      lastCheckInDateKey: safeDateKey,
      primarySportLabel: safeSport,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(membershipRef, {
      uid: user.uid,
      squadId: code,
      squadName: safeName,
      role: 'creator',
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    const nowIso = new Date().toISOString();
    return {
      squadId: code,
      inviteCode: code,
      name: safeName,
      weeklyGoalLabel: safeGoal,
      creatorUid: user.uid,
      memberCount: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, squadPath);
  }
}

export async function joinBuddySquadByCode(
  user: User,
  rawInviteCode: string,
  memberProgress: MemberProgressSnapshot
): Promise<BuddySquadRecord> {
  const code = normalizeInviteCode(rawInviteCode);
  if (!isValidInviteCode(code)) {
    throw new Error('Mã phòng phải gồm đúng 6 ký tự chữ in hoa và số (ví dụ: K7M9P2).');
  }

  const squadPath = `squads/${code}`;
  let squadSnap;
  try {
    squadSnap = await getDoc(doc(db, 'squads', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, squadPath);
  }

  if (!squadSnap.exists()) {
    throw new Error(`Không tìm thấy nhóm tập với mã "${code}". Hãy kiểm tra lại mã mời từ bạn của bạn.`);
  }

  const data = squadSnap.data() as Record<string, unknown>;
  const existingCount = Number(data.memberCount ?? 1);
  if (existingCount >= 30) {
    throw new Error('Nhóm này đã đủ 30 thành viên tối đa.');
  }

  const squadName = sanitizeSquadName(String(data.name ?? 'Nhóm bạn tập'));
  const weeklyGoalLabel = sanitizeGoalLabel(String(data.weeklyGoalLabel ?? ''));
  const creatorUid = String(data.creatorUid ?? '');

  // Check if already a member
  const memberRef = doc(db, 'squads', code, 'members', user.uid);
  let alreadyMember = false;
  try {
    const existingMember = await getDoc(memberRef);
    alreadyMember = existingMember.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${squadPath}/members/${user.uid}`);
  }

  if (alreadyMember) {
    // Ensure membership pointer exists
    try {
      await setDoc(
        doc(db, 'users', user.uid, 'squadMemberships', code),
        {
          uid: user.uid,
          squadId: code,
          squadName,
          role: creatorUid === user.uid ? 'creator' : 'member',
          joinedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: false }
      );
    } catch {
      // Membership pointer already exists
    }
    return {
      squadId: code,
      inviteCode: code,
      name: squadName,
      weeklyGoalLabel,
      creatorUid,
      memberCount: existingCount,
      createdAt: toIsoString(data.createdAt),
      updatedAt: toIsoString(data.updatedAt),
    };
  }

  try {
    const batch = writeBatch(db);
    batch.set(memberRef, {
      uid: user.uid,
      squadId: code,
      nickname: sanitizeNickname(memberProgress.nickname),
      role: 'member',
      streakDays: Math.max(0, Math.min(3650, Math.round(memberProgress.streakDays || 0))),
      weeklyCheckIns: Math.max(0, Math.min(7, Math.round(memberProgress.weeklyCheckIns || 0))),
      lastCheckInDateKey: sanitizeDateKey(memberProgress.lastCheckInDateKey),
      primarySportLabel: sanitizeSportLabel(memberProgress.primarySportLabel),
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'squads', code), {
      memberCount: existingCount + 1,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', user.uid, 'squadMemberships', code), {
      uid: user.uid,
      squadId: code,
      squadName,
      role: 'member',
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return {
      squadId: code,
      inviteCode: code,
      name: squadName,
      weeklyGoalLabel,
      creatorUid,
      memberCount: existingCount + 1,
      createdAt: toIsoString(data.createdAt),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, squadPath);
  }
}

export async function leaveBuddySquad(user: User, squadId: string): Promise<void> {
  const code = normalizeInviteCode(squadId);
  const squadPath = `squads/${code}`;
  let currentCount = 1;
  try {
    const squadSnap = await getDoc(doc(db, 'squads', code));
    if (squadSnap.exists()) {
      currentCount = Number(squadSnap.data().memberCount ?? 1);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, squadPath);
  }

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'squads', code, 'members', user.uid));
    batch.delete(doc(db, 'users', user.uid, 'squadMemberships', code));
    if (currentCount > 1) {
      batch.update(doc(db, 'squads', code), {
        memberCount: currentCount - 1,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, squadPath);
  }
}

export async function syncMySquadProgress(
  user: User,
  squadIds: string[],
  progress: MemberProgressSnapshot
): Promise<void> {
  const uniqueIds = Array.from(new Set(squadIds.map(normalizeInviteCode).filter(isValidInviteCode)));
  if (uniqueIds.length === 0) return;

  for (const code of uniqueIds.slice(0, 5)) {
    const memberPath = `squads/${code}/members/${user.uid}`;
    try {
      await updateDoc(doc(db, 'squads', code, 'members', user.uid), {
        nickname: sanitizeNickname(progress.nickname),
        streakDays: Math.max(0, Math.min(3650, Math.round(progress.streakDays || 0))),
        weeklyCheckIns: Math.max(0, Math.min(7, Math.round(progress.weeklyCheckIns || 0))),
        lastCheckInDateKey: sanitizeDateKey(progress.lastCheckInDateKey),
        primarySportLabel: sanitizeSportLabel(progress.primarySportLabel),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      // Do not crash workout check-in if a single squad doc was removed, but log structured error
      console.warn(`Could not sync progress to squad ${memberPath}:`, error);
    }
  }
}

export async function sendBuddyNudge(
  user: User,
  params: {
    squadId: string;
    fromNickname: string;
    toUid: string;
    message: string;
  }
): Promise<void> {
  const code = normalizeInviteCode(params.squadId);
  const nudgeId = `nudge_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const nudgePath = `squads/${code}/nudges/${nudgeId}`;

  const safeMsg = params.message.replace(/\s+/g, ' ').trim().slice(0, 160);
  if (safeMsg.length < 2) {
    throw new Error('Nội dung lời nhắc cần ít nhất 2 ký tự.');
  }

  try {
    await setDoc(doc(db, 'squads', code, 'nudges', nudgeId), {
      squadId: code,
      fromUid: user.uid,
      fromNickname: sanitizeNickname(params.fromNickname),
      toUid: params.toUid,
      message: safeMsg,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, nudgePath);
  }
}

export async function markBuddyNudgeRead(squadId: string, nudgeId: string): Promise<void> {
  const code = normalizeInviteCode(squadId);
  const nudgePath = `squads/${code}/nudges/${nudgeId}`;
  try {
    await updateDoc(doc(db, 'squads', code, 'nudges', nudgeId), {
      read: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, nudgePath);
  }
}

export function subscribeUserSquadMemberships(
  uid: string,
  onData: (memberships: UserSquadMembershipRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/squadMemberships`;
  // Must include where('uid', '==', uid) to satisfy Firestore security rule `existing().uid == request.auth.uid`
  const q = query(
    collection(db, 'users', uid, 'squadMemberships'),
    where('uid', '==', uid),
    limit(10)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: UserSquadMembershipRecord[] = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          uid: String(raw.uid ?? uid),
          squadId: String(raw.squadId ?? d.id),
          squadName: String(raw.squadName ?? 'Nhóm bạn tập'),
          role: raw.role === 'creator' ? 'creator' : 'member',
          joinedAt: toIsoString(raw.joinedAt),
          updatedAt: toIsoString(raw.updatedAt),
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeSquadDetails(
  squadId: string,
  onData: (squad: BuddySquadRecord | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const code = normalizeInviteCode(squadId);
  const path = `squads/${code}`;
  return onSnapshot(
    doc(db, 'squads', code),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const raw = snap.data() as Record<string, unknown>;
      onData({
        squadId: String(raw.squadId ?? code),
        inviteCode: String(raw.inviteCode ?? code),
        name: String(raw.name ?? 'Nhóm bạn tập'),
        weeklyGoalLabel: String(raw.weeklyGoalLabel ?? ''),
        creatorUid: String(raw.creatorUid ?? ''),
        memberCount: Number(raw.memberCount ?? 1),
        createdAt: toIsoString(raw.createdAt),
        updatedAt: toIsoString(raw.updatedAt),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeSquadMembers(
  squadId: string,
  onData: (members: BuddySquadMemberRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const code = normalizeInviteCode(squadId);
  const path = `squads/${code}/members`;
  // Must include where('squadId', '==', code) to satisfy Firestore security rule `existing().squadId == squadId`
  const q = query(
    collection(db, 'squads', code, 'members'),
    where('squadId', '==', code),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: BuddySquadMemberRecord[] = snap.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          return {
            uid: String(raw.uid ?? d.id),
            squadId: String(raw.squadId ?? code),
            nickname: String(raw.nickname ?? 'Thành viên'),
            role: (raw.role === 'creator' ? 'creator' : 'member') as 'creator' | 'member',
            streakDays: Number(raw.streakDays ?? 0),
            weeklyCheckIns: Number(raw.weeklyCheckIns ?? 0),
            lastCheckInDateKey: String(raw.lastCheckInDateKey ?? ''),
            primarySportLabel: String(raw.primarySportLabel ?? 'Tập luyện'),
            joinedAt: toIsoString(raw.joinedAt),
            updatedAt: toIsoString(raw.updatedAt),
          };
        })
        .sort((a, b) => b.streakDays - a.streakDays || b.weeklyCheckIns - a.weeklyCheckIns);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeSquadNudges(
  squadId: string,
  onData: (nudges: BuddySquadNudgeRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const code = normalizeInviteCode(squadId);
  const path = `squads/${code}/nudges`;
  // Must include where('squadId', '==', code) to satisfy Firestore security rule `existing().squadId == squadId`.
  // Sort descending client-side so no composite index is required on (squadId, createdAt).
  const q = query(
    collection(db, 'squads', code, 'nudges'),
    where('squadId', '==', code),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: BuddySquadNudgeRecord[] = snap.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            squadId: String(raw.squadId ?? code),
            fromUid: String(raw.fromUid ?? ''),
            fromNickname: String(raw.fromNickname ?? 'Đồng đội'),
            toUid: String(raw.toUid ?? ''),
            message: String(raw.message ?? ''),
            read: Boolean(raw.read),
            createdAt: toIsoString(raw.createdAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 20);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

// Local device demo mode storage (used strictly when not signed into Firebase Auth)
export interface LocalDemoSquadState {
  squad: BuddySquadRecord;
  members: BuddySquadMemberRecord[];
  nudges: BuddySquadNudgeRecord[];
}

export function readLocalDemoSquad(): LocalDemoSquadState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_DEMO_SQUAD_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as LocalDemoSquadState;
  } catch {
    return null;
  }
}

export function writeLocalDemoSquad(state: LocalDemoSquadState | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!state) {
      window.localStorage.removeItem(LOCAL_DEMO_SQUAD_STORAGE_KEY);
    } else {
      window.localStorage.setItem(LOCAL_DEMO_SQUAD_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage limits
  }
}
