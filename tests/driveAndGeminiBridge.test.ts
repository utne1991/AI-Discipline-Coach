import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDriveFolderUrl,
  buildGeminiContextMarkdown,
  buildPlanMarkdownDocument,
  createEmptyDriveVaultState,
} from '../src/lib/googleDriveStorage.ts';
import {
  buildGeminiDriveReviewPrompt,
  buildPersonalGeminiStrategyPrompt,
  parsePersonalGeminiStrategyReply,
} from '../src/lib/personalGeminiBridge.ts';
import { buildClientBaselinePlan } from '../src/lib/localPlanGenerator.ts';
import { generateMockWeekOneStrategy } from '../src/services/aiStrategy.ts';
import type { GoalData, ProfileData } from '../src/shared/types.ts';

const SAMPLE_PROFILE: ProfileData = {
  fullName: 'Nguyen Van Bi Mat',
  age: 32,
  weightKg: 72,
  heightCm: 174,
  fitnessLevel: 'beginner',
  daysPerWeek: 3,
  equipment: 'none',
  healthLimitations: [],
  healthNotes: '',
};

const SAMPLE_GOAL: GoalData = {
  sport: 'home_workout',
  sports: ['home_workout', 'running'],
  goalType: 'endurance',
  durationWeeks: 8,
  measurableGoal: {
    metricKey: 'run_distance_km',
    targetLabel: 'Chạy liên tục 5km đều đặn',
    currentValue: 2,
    targetValue: 5,
    unit: 'km',
  },
};

test('buildDriveFolderUrl returns valid Google Drive folder URL and empty vault initializes safely', () => {
  const url = buildDriveFolderUrl('folder_123_abc');
  assert.equal(url, 'https://drive.google.com/drive/folders/folder_123_abc');

  const empty = createEmptyDriveVaultState();
  assert.equal(empty.profile, null);
  assert.equal(empty.plans.length, 0);
  assert.equal(empty.consent.aiHealthDataConsent, false);
});

test('buildGeminiContextMarkdown and buildPersonalGeminiStrategyPrompt exclude PII fullName', () => {
  const state = createEmptyDriveVaultState();
  state.profile = SAMPLE_PROFILE;
  state.goal = SAMPLE_GOAL;

  const md = buildGeminiContextMarkdown(state);
  assert.ok(!md.includes(SAMPLE_PROFILE.fullName), 'Context markdown must never include fullName');
  assert.ok(md.includes('AI Discipline Coach'));

  const prompt = buildPersonalGeminiStrategyPrompt(SAMPLE_PROFILE, SAMPLE_GOAL, 'Tối ưu lịch sáng');
  assert.ok(!prompt.includes(SAMPLE_PROFILE.fullName), 'Gemini prompt must never include fullName');
  assert.ok(prompt.includes('8 câu hỏi chiến lược'));
  assert.ok(prompt.includes('```json'));

  const drivePrompt = buildGeminiDriveReviewPrompt();
  assert.ok(drivePrompt.includes('@Google Drive'));
});

test('parsePersonalGeminiStrategyReply imports valid fenced JSON from gemini.google.com and runs safety validation', () => {
  const baseline = buildClientBaselinePlan(SAMPLE_PROFILE, SAMPLE_GOAL, {
    versionNumber: 1,
    parentPlanId: null,
    revisionReason: 'Khởi tạo thử nghiệm',
  });
  assert.equal(baseline.scheduleJson.length, 7);
  assert.equal(baseline.isSimulated, true);
  assert.ok(baseline.strategyV2);

  const generated = generateMockWeekOneStrategy(SAMPLE_PROFILE, SAMPLE_GOAL);

  const markdownPlan = buildPlanMarkdownDocument({
    id: 1,
    weekNumber: 1,
    sport: 'home_workout',
    sports: ['home_workout', 'running'],
    goalType: 'endurance',
    durationWeeks: 8,
    strategySummary: generated.strategySummary,
    safetyAlert: generated.safetyAlert,
    cautiousMode: false,
    cautionReasons: [],
    coachPrinciples: generated.coachPrinciples,
    scheduleJson: generated.schedule,
    completedDays: [],
    createdAt: '2026-12-01T00:00:00.000Z',
  });
  assert.ok(markdownPlan.includes('Kế hoạch AI Discipline Coach'));

  const replyText = [
    'Dưới đây là chiến lược dành riêng cho bạn:',
    '```json',
    JSON.stringify(
      {
        strategySummary: generated.strategySummary,
        safetyAlert: generated.safetyAlert,
        coachPrinciples: generated.coachPrinciples,
        days: generated.schedule,
      },
      null,
      2
    ),
    '```',
  ].join('\n');

  const imported = parsePersonalGeminiStrategyReply(replyText, SAMPLE_PROFILE, SAMPLE_GOAL, {
    versionNumber: 2,
    parentPlanId: 1,
    revisionReason: 'Tạo từ Gemini cá nhân',
  });

  assert.equal(imported.ok, true);
  if (imported.ok) {
    assert.equal(imported.plan.versionNumber, 2);
    assert.equal(imported.plan.aiProvider, 'gemini');
    assert.equal(imported.plan.isSimulated, false);
    assert.ok(imported.plan.strategyV2);
    assert.equal(imported.plan.scheduleJson.length, 7);
  }

  const invalid = parsePersonalGeminiStrategyReply('Không có JSON ở đây', SAMPLE_PROFILE, SAMPLE_GOAL, {
    versionNumber: 2,
    parentPlanId: null,
    revisionReason: '',
  });
  assert.equal(invalid.ok, false);
});
