import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { AI_MAX_REQUESTS_PER_WINDOW, createApp } from '../src/server/createApp.ts';
import {
  StrategyValidationError,
  generateWeekOneStrategy,
  type StrategyProfileInput,
} from '../src/services/aiStrategy.ts';
import type { WorkoutDay } from '../src/shared/types.ts';

function makeSchedule(daysPerWeek = 3, cautious = false): WorkoutDay[] {
  const labels = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
  const activeSet = new Set([1, 3, 5].slice(0, daysPerWeek));
  return labels.map((dayLabel, idx) => {
    const dayIndex = idx + 1;
    const isRestDay = !activeSet.has(dayIndex);
    return {
      dayIndex,
      dayLabel,
      isRestDay,
      title: isRestDay ? 'Nghỉ phục hồi' : 'Buổi tập nền tảng',
      focusArea: isRestDay ? 'Phục hồi' : 'Toàn thân',
      estimatedMinutes: isRestDay ? 15 : 35,
      intensity: cautious || isRestDay ? 'Nhẹ' : 'Trung bình',
      warmup: 'Xoay khớp 8 phút.',
      cooldown: 'Giãn cơ 5 phút.',
      safetyNote: 'Giữ kỹ thuật chuẩn.',
      exercises: isRestDay
        ? []
        : [
            {
              name: 'Squat cơ bản',
              sets: '3 hiệp',
              repsOrDuration: '12 lần',
              restSeconds: 60,
              note: 'Thở đều.',
            },
          ],
    };
  });
}

async function startTestServer(options?: {
  strategyMode?: 'ok' | 'mock_engine' | 'ai_error' | 'invalid_plan';
}) {
  const mode = options?.strategyMode ?? 'ok';
  const capturedStrategyProfiles: StrategyProfileInput[] = [];

  const app = createApp({
    verifyIdToken: async (token: string) => {
      if (token === 'token-user-a') {
        return { uid: 'uid-a', email: 'usera@example.com', name: 'User A' };
      }
      if (token === 'token-user-b') {
        return { uid: 'uid-b', email: 'userb@example.com', name: 'User B' };
      }
      throw new Error('Invalid token');
    },
    generateStrategy: async (profile, goal) => {
      capturedStrategyProfiles.push(profile);
      if (mode === 'mock_engine') {
        return generateWeekOneStrategy(profile, goal, { providerOverride: 'mock' });
      }
      if (mode === 'ai_error') {
        throw new Error('Upstream timeout from generativelanguage.googleapis.com key=SECRET123');
      }
      if (mode === 'invalid_plan') {
        throw new StrategyValidationError('Giáo án AI tạo ra chưa đạt chuẩn kiểm định an toàn.', [
          'Ngày 1 có cường độ "Cao", vi phạm giới hạn an toàn của Chế độ thận trọng.',
        ]);
      }
      return {
        cautiousMode: profile.age > 60 || profile.age < 18 || profile.healthLimitations.length > 0,
        cautionReasons: profile.age > 60 ? ['Độ tuổi trên 60'] : [],
        safetyAlert: 'Tuân thủ khởi động kỹ và dừng ngay nếu đau nhói khớp.',
        strategySummary: 'Chiến lược Tuần 1 xây nền kỷ luật.',
        coachPrinciples: ['Đều đặn 3 buổi', 'Ngủ đủ giấc', 'Thở đúng nhịp'],
        schedule: makeSchedule(profile.daysPerWeek, profile.age > 60 || profile.age < 18),
        aiProvider: 'mock',
        isSimulated: true,
      };
    },
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl,
    capturedStrategyProfiles,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

const ADULT_PROFILE = {
  fullName: 'Dev Synthetic User A',
  age: 28,
  weightKg: 62,
  heightCm: 168,
  fitnessLevel: 'beginner',
  daysPerWeek: 3,
  equipment: 'home',
  healthLimitations: [],
  healthNotes: '',
};
const DEFAULT_GOAL = { sport: 'home_workout', goalType: 'endurance', durationWeeks: 8 };

function authHeaders(token: string, extra: Record<string, string> = {}) {
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...extra };
}

async function postStrategy(
  baseUrl: string,
  body: Record<string, unknown>,
  headers: Record<string, string> = authHeaders('token-user-a')
) {
  return fetch(`${baseUrl}/api/ai/strategy`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

test('POST /api/ai/strategy rejects anonymous and invalid-token callers with 401 before calling AI', async () => {
  const srv = await startTestServer();
  try {
    const validBody = { aiConsent: true, profile: ADULT_PROFILE, goal: DEFAULT_GOAL };

    const noAuth = await postStrategy(srv.baseUrl, validBody, { 'Content-Type': 'application/json' });
    assert.equal(noAuth.status, 401);

    const emptyBearer = await postStrategy(srv.baseUrl, validBody, {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ',
    });
    assert.equal(emptyBearer.status, 401);

    const badAuth = await postStrategy(srv.baseUrl, validBody, authHeaders('invalid-token'));
    assert.equal(badAuth.status, 401);

    assert.equal(srv.capturedStrategyProfiles.length, 0, 'AI must not be called for rejected requests');

    const ok = await postStrategy(srv.baseUrl, validBody);
    assert.equal(ok.status, 201);
    assert.equal(ok.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(ok.headers.get('x-powered-by'), null);
  } finally {
    await srv.close();
  }
});

test('retired Postgres-backed routes are gone and return JSON 404', async () => {
  const srv = await startTestServer();
  try {
    const routes = [
      { method: 'GET', path: '/api/bootstrap' },
      { method: 'PUT', path: '/api/profile' },
      { method: 'PUT', path: '/api/goal' },
      { method: 'POST', path: '/api/plans/generate' },
      { method: 'GET', path: '/api/plans/1' },
      { method: 'PATCH', path: '/api/plans/1/days/1/toggle' },
    ];
    for (const r of routes) {
      const res = await fetch(`${srv.baseUrl}${r.path}`, {
        method: r.method,
        headers: authHeaders('token-user-a'),
      });
      assert.equal(res.status, 404, `${r.method} ${r.path} must no longer exist`);
      const body = (await res.json()) as { error: string };
      assert.ok(body.error);
    }
  } finally {
    await srv.close();
  }
});

test('AI rate limit is keyed by verified account, not by a spoofable X-Forwarded-For header', async () => {
  const srv = await startTestServer();
  try {
    const validBody = { aiConsent: true, profile: ADULT_PROFILE, goal: DEFAULT_GOAL };
    for (let i = 0; i < AI_MAX_REQUESTS_PER_WINDOW; i++) {
      const res = await postStrategy(
        srv.baseUrl,
        validBody,
        authHeaders('token-user-a', { 'X-Forwarded-For': `203.0.113.${i}` })
      );
      assert.equal(res.status, 201, `request ${i + 1} should pass`);
    }

    // Rotating the forwarded IP no longer resets the budget for the same account
    const limited = await postStrategy(
      srv.baseUrl,
      validBody,
      authHeaders('token-user-a', { 'X-Forwarded-For': '198.51.100.77' })
    );
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get('retry-after')) >= 60);

    // Another account keeps its own budget
    const otherUser = await postStrategy(srv.baseUrl, validBody, authHeaders('token-user-b'));
    assert.equal(otherUser.status, 201);
  } finally {
    await srv.close();
  }
});

test('Mock AI + Safety Validator end-to-end via /api/ai/strategy strips fullName before AI', async () => {
  const srv = await startTestServer({ strategyMode: 'mock_engine' });
  try {
    const noConsent = await postStrategy(srv.baseUrl, { profile: ADULT_PROFILE, goal: DEFAULT_GOAL });
    assert.equal(noConsent.status, 400);

    const res = await postStrategy(srv.baseUrl, {
      aiConsent: true,
      profile: { ...ADULT_PROFILE, age: 64, healthLimitations: ['Đau khớp gối'] },
      goal: DEFAULT_GOAL,
    });
    assert.equal(res.status, 201);
    const data = (await res.json()) as {
      plan: { cautiousMode: boolean; aiProvider: string; isSimulated: boolean; scheduleJson: WorkoutDay[] };
    };
    assert.equal(data.plan.cautiousMode, true);
    assert.equal(data.plan.aiProvider, 'mock');
    assert.equal(data.plan.isSimulated, true);
    assert.equal(data.plan.scheduleJson.length, 7);
    assert.equal(srv.capturedStrategyProfiles.length, 1);
    assert.equal(srv.capturedStrategyProfiles[0].fullName, undefined);
  } finally {
    await srv.close();
  }
});

test('enforces guardianConsent for minors (<18) and medicalClearanceAcknowledged for clinical risk profiles', async () => {
  const srv = await startTestServer({ strategyMode: 'mock_engine' });
  try {
    const minorProfile = { ...ADULT_PROFILE, fullName: 'Dev Minor Fixture', age: 16, weightKg: 58, heightCm: 166, equipment: 'none' };
    const goal = { ...DEFAULT_GOAL, durationWeeks: 6 };

    const minorDenied = await postStrategy(srv.baseUrl, { aiConsent: true, profile: minorProfile, goal });
    assert.equal(minorDenied.status, 400);
    assert.match(((await minorDenied.json()) as { error: string }).error, /phụ huynh|giám hộ/i);

    const minorAllowed = await postStrategy(srv.baseUrl, {
      aiConsent: true,
      guardianConsent: true,
      profile: minorProfile,
      goal,
    });
    assert.equal(minorAllowed.status, 201);
    assert.equal(srv.capturedStrategyProfiles[0].fullName, undefined);

    const cardioProfile = {
      ...ADULT_PROFILE,
      fullName: 'Dev Cardio Fixture',
      age: 48,
      weightKg: 74,
      heightCm: 170,
      equipment: 'none',
      healthLimitations: ['Tim mạch / Huyết áp'],
    };
    const medDenied = await postStrategy(srv.baseUrl, { aiConsent: true, profile: cardioProfile, goal });
    assert.equal(medDenied.status, 400);
    assert.match(((await medDenied.json()) as { error: string }).error, /bác sĩ|chuyên môn/i);

    const medAllowed = await postStrategy(srv.baseUrl, {
      aiConsent: true,
      medicalClearanceAcknowledged: true,
      profile: cardioProfile,
      goal,
    });
    assert.equal(medAllowed.status, 201);
  } finally {
    await srv.close();
  }
});

test('missing/invalid inputs, malformed JSON, and unknown API routes return clean JSON errors', async () => {
  const srv = await startTestServer();
  try {
    const missing = await postStrategy(srv.baseUrl, { aiConsent: true });
    assert.equal(missing.status, 400);

    const badProfile = await postStrategy(srv.baseUrl, {
      aiConsent: true,
      profile: { fullName: '', age: 5, weightKg: 10, heightCm: 50 },
      goal: DEFAULT_GOAL,
    });
    assert.equal(badProfile.status, 400);

    const badGoal = await postStrategy(srv.baseUrl, {
      aiConsent: true,
      profile: ADULT_PROFILE,
      goal: { sport: 'boxing', goalType: 'invalid', durationWeeks: 20 },
    });
    assert.equal(badGoal.status, 400);

    const malformedJson = await fetch(`${srv.baseUrl}/api/ai/strategy`, {
      method: 'POST',
      headers: authHeaders('token-user-a'),
      body: '{bad-json',
    });
    assert.equal(malformedJson.status, 400);
    assert.match(((await malformedJson.json()) as { error: string }).error, /JSON/i);

    const notFoundApi = await fetch(`${srv.baseUrl}/api/does-not-exist`, {
      headers: authHeaders('token-user-a'),
    });
    assert.equal(notFoundApi.status, 404);
    assert.ok(((await notFoundApi.json()) as { error: string }).error);
  } finally {
    await srv.close();
  }
});

test('AI validation rejection returns 422 with validation errors', async () => {
  const srv = await startTestServer({ strategyMode: 'invalid_plan' });
  try {
    const res = await postStrategy(srv.baseUrl, {
      aiConsent: true,
      profile: { ...ADULT_PROFILE, age: 65 },
      goal: DEFAULT_GOAL,
    });
    assert.equal(res.status, 422);
    const body = (await res.json()) as { validationErrors: string[] };
    assert.ok(body.validationErrors.length > 0);
  } finally {
    await srv.close();
  }
});

test('AI upstream failure returns a generic 503 without leaking raw upstream text', async () => {
  const srv = await startTestServer({ strategyMode: 'ai_error' });
  try {
    const originalConsoleError = console.error;
    console.error = () => {};
    let res: Response;
    try {
      res = await postStrategy(srv.baseUrl, { aiConsent: true, profile: ADULT_PROFILE, goal: DEFAULT_GOAL });
    } finally {
      console.error = originalConsoleError;
    }
    assert.equal(res.status, 503);
    const body = (await res.json()) as { error: string };
    assert.match(body.error, /Không thể tạo chiến lược/);
    assert.doesNotMatch(body.error, /Upstream|googleapis|SECRET123|key=/i);
  } finally {
    await srv.close();
  }
});
