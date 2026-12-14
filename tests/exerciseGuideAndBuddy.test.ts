import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  buildYouTubeNoCookieEmbedUrl,
  getAllExerciseGuides,
  getRecoveryGuideExercises,
  parseYouTubeVideoId,
  resolveExerciseGuide,
} from '../src/lib/exerciseGuideCatalog.ts';
import {
  buildInviteShareText,
  canSendNudgeNow,
  generateSquadInviteCode,
  isValidInviteCode,
  normalizeInviteCode,
} from '../src/lib/buddySquadStore.ts';
import { createApp } from '../src/server/createApp.ts';
import type { StrategyProfileInput } from '../src/services/aiStrategy.ts';
import type { WorkoutDay } from '../src/shared/types.ts';

function makeMinimalSchedule(): WorkoutDay[] {
  const labels = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
  return labels.map((dayLabel, idx) => {
    const dayIndex = idx + 1;
    const isRestDay = ![1, 3, 5].includes(dayIndex);
    return {
      dayIndex,
      dayLabel,
      isRestDay,
      title: isRestDay ? 'Nghỉ phục hồi chủ động' : 'Buổi tập sức mạnh nền tảng',
      focusArea: isRestDay ? 'Phục hồi' : 'Toàn thân',
      estimatedMinutes: isRestDay ? 15 : 35,
      intensity: isRestDay ? 'Nhẹ' : 'Trung bình',
      warmup: 'Xoay khớp 8 phút.',
      cooldown: 'Giãn cơ 5 phút.',
      safetyNote: 'Giữ biên độ kiểm soát, dừng nếu đau nhói.',
      exercises: isRestDay
        ? []
        : [
            {
              name: 'Chair Squat kiểm soát',
              sets: '3 hiệp',
              repsOrDuration: '12 lần',
              restSeconds: 60,
              note: 'Giữ lưng trung tính.',
            },
          ],
    };
  });
}

async function postJson(
  baseUrl: string,
  path: string,
  body: Record<string, unknown>
): Promise<{ status: number; json: Record<string, unknown> }> {
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await response.json()) as Record<string, unknown>;
  return { status: response.status, json };
}

test('resolveExerciseGuide matches Vietnamese and English exercise names + sport fallbacks', () => {
  const squat = resolveExerciseGuide('Chair Squat kiểm soát', 'home_workout');
  assert.equal(squat.id, 'squat');
  assert.equal(squat.animationType, 'squat');
  assert.equal(squat.steps.length, 3);
  assert.equal(squat.commonMistakes.length, 3);

  const pushup = resolveExerciseGuide('Chống đẩy tường nghiêng', 'home_workout');
  assert.equal(pushup.id, 'pushup');
  assert.equal(pushup.animationType, 'pushup');

  const plank = resolveExerciseGuide('Plank cơ bản siết lõi', 'home_workout');
  assert.equal(plank.id, 'plank');
  assert.equal(plank.animationType, 'plank');

  const row = resolveExerciseGuide('Seated Cable Row kéo lưng', 'gym');
  assert.equal(row.id, 'row');
  assert.equal(row.animationType, 'row');

  const running = resolveExerciseGuide('Chạy nhịp nền Zone 2 nhẹ', 'running');
  assert.equal(running.id, 'running');
  assert.equal(running.animationType, 'running');

  const gluteBridge = resolveExerciseGuide('Glute Bridge nâng hông', 'home_workout');
  assert.equal(gluteBridge.id, 'glute_bridge');

  const fallbackRunning = resolveExerciseGuide('Bài tập đặc thù chưa có tên', 'running');
  assert.equal(fallbackRunning.id, 'running');

  const allGuides = getAllExerciseGuides();
  assert.ok(allGuides.length >= 9);
  for (const item of allGuides) {
    assert.ok(item.imageUrl.startsWith('/src/assets/images/'));
    assert.ok(item.targetMuscles.length >= 2);
    assert.ok(item.defaultRestSeconds >= 15);
  }

  const recoveryGuides = getRecoveryGuideExercises();
  assert.equal(recoveryGuides.length, 2);
});

test('parseYouTubeVideoId parses standard, short, shorts, embed URLs and rejects invalid URLs', () => {
  assert.equal(
    parseYouTubeVideoId('https://www.youtube.com/watch?v=aclHkVaku9U&t=12s'),
    'aclHkVaku9U'
  );
  assert.equal(parseYouTubeVideoId('https://youtu.be/IODxDxX7oi4?si=abc'), 'IODxDxX7oi4');
  assert.equal(parseYouTubeVideoId('https://www.youtube.com/shorts/pSHjTRCQxIw'), 'pSHjTRCQxIw');
  assert.equal(
    parseYouTubeVideoId('https://www.youtube-nocookie.com/embed/GZbfZ033f74'),
    'GZbfZ033f74'
  );
  assert.equal(parseYouTubeVideoId('aclHkVaku9U'), 'aclHkVaku9U');
  assert.equal(parseYouTubeVideoId('https://example.com/watch?v=aclHkVaku9U'), null);
  assert.equal(parseYouTubeVideoId('not-a-valid-video'), null);

  const embedUrl = buildYouTubeNoCookieEmbedUrl('aclHkVaku9U');
  assert.equal(
    embedUrl,
    'https://www.youtube-nocookie.com/embed/aclHkVaku9U?rel=0&modestbranding=1'
  );
});

test('Buddy Squad invite codes and 60-minute nudge anti-spam cooldown work deterministically', () => {
  const code = generateSquadInviteCode();
  assert.equal(code.length, 6);
  assert.equal(isValidInviteCode(code), true);

  assert.equal(normalizeInviteCode(' ab-12_cd!! '), 'AB12CD');
  assert.equal(isValidInviteCode('AB12CD'), true);
  assert.equal(isValidInviteCode('AB12'), false);

  const shareText = buildInviteShareText('Nhóm 6h Sáng', 'AB12CD', 'https://coach.example.com/');
  assert.match(shareText, /AB12CD/);
  assert.match(shareText, /\?join=AB12CD/);

  const baseNow = 1_700_000_000_000;
  assert.deepEqual(canSendNudgeNow('uid-friend', {}, baseNow), {
    allowed: true,
    remainingMinutes: 0,
  });

  const blocked = canSendNudgeNow('uid-friend', { 'uid-friend': baseNow - 20 * 60_000 }, baseNow);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remainingMinutes, 40);

  const unblocked = canSendNudgeNow(
    'uid-friend',
    { 'uid-friend': baseNow - 61 * 60_000 },
    baseNow
  );
  assert.deepEqual(unblocked, { allowed: true, remainingMinutes: 0 });
});

test('POST /api/ai/strategy enforces consent, strips fullName PII, and stays stateless', async () => {
  let receivedProfile: Record<string, unknown> | null = null;
  let dbTouched = false;

  const app = createApp({
    repo: {
      providerName: 'memory',
      async getOrCreateUser() {
        dbTouched = true;
        throw new Error('DB must not be touched by stateless /api/ai/strategy');
      },
      async getUserBootstrapData() {
        dbTouched = true;
        throw new Error('DB must not be touched');
      },
      async upsertUserProfile() {
        dbTouched = true;
        throw new Error('DB must not be touched');
      },
      async upsertUserGoal() {
        dbTouched = true;
        throw new Error('DB must not be touched');
      },
      async createWorkoutPlan() {
        dbTouched = true;
        throw new Error('DB must not be touched');
      },
      async getWorkoutPlanById() {
        dbTouched = true;
        throw new Error('DB must not be touched');
      },
      async toggleWorkoutDayCompletion() {
        dbTouched = true;
        throw new Error('DB must not be touched');
      },
    },
    generateStrategy: async (profile: StrategyProfileInput, goal) => {
      receivedProfile = { ...(profile as unknown as Record<string, unknown>) };
      return {
        cautiousMode: false,
        cautionReasons: [],
        safetyAlert: 'Lắng nghe cơ thể và giữ kỹ thuật chuẩn.',
        strategySummary: 'Chiến lược kỷ luật 1 chạm chuẩn an toàn.',
        coachPrinciples: ['Tập đều 3 buổi/tuần', 'Ưu tiên đúng kỹ thuật'],
        schedule: makeMinimalSchedule(),
        sports: goal.sports ?? [goal.sport],
        aiProvider: 'gemini',
        isSimulated: false,
      };
    },
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // 1. Reject missing aiConsent
    const noConsentRes = await postJson(baseUrl, '/api/ai/strategy', {
      aiConsent: false,
      profile: {
        fullName: 'Nguyễn Văn Bí Mật',
        age: 28,
        weightKg: 68,
        heightCm: 172,
        fitnessLevel: 'beginner',
        daysPerWeek: 3,
        equipment: 'none',
        healthLimitations: [],
        healthNotes: '',
      },
      goal: { sport: 'home_workout', goalType: 'weight_loss', durationWeeks: 8 },
    });
    assert.equal(noConsentRes.status, 400);
    assert.equal(dbTouched, false);

    // 2. Reject minor without guardianConsent
    const minorRes = await postJson(baseUrl, '/api/ai/strategy', {
      aiConsent: true,
      guardianConsent: false,
      profile: {
        age: 15,
        weightKg: 52,
        heightCm: 162,
        fitnessLevel: 'beginner',
        daysPerWeek: 3,
        equipment: 'none',
        healthLimitations: [],
        healthNotes: '',
      },
      goal: { sport: 'running', goalType: 'endurance', durationWeeks: 6 },
    });
    assert.equal(minorRes.status, 400);
    assert.equal(dbTouched, false);

    // 3. Valid request strips fullName PII and returns 201 without touching DB
    const okRes = await postJson(baseUrl, '/api/ai/strategy', {
      aiConsent: true,
      profile: {
        fullName: 'Trần Thị Bảo Mật',
        age: 30,
        weightKg: 60,
        heightCm: 165,
        fitnessLevel: 'beginner',
        daysPerWeek: 3,
        equipment: 'none',
        healthLimitations: [],
        healthNotes: '',
      },
      goal: {
        sport: 'home_workout',
        sports: ['home_workout', 'running'],
        goalType: 'weight_loss',
        durationWeeks: 8,
      },
      versionNumber: 2,
    });

    assert.equal(okRes.status, 201);
    assert.equal(dbTouched, false);
    assert.ok(receivedProfile !== null);
    assert.equal('fullName' in (receivedProfile as Record<string, unknown>), false);
    const plan = okRes.json.plan as Record<string, unknown>;
    assert.equal(plan.aiProvider, 'gemini');
    assert.equal(plan.isSimulated, false);
    assert.equal(plan.versionNumber, 2);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
});
