import {
  buildStrategyV2Blueprint,
  normalizeSchedulePreferences,
  normalizeSportsList,
} from '../services/strategyEngineV2.ts';
import { validateWorkoutStrategy } from '../services/strategyValidator.ts';
import {
  EQUIPMENT_LABELS,
  FITNESS_LEVEL_LABELS,
  GOAL_LABELS,
  SPORT_LABELS,
  TIME_SLOT_LABELS,
  evaluateSafetyProfile,
  type GoalData,
  type ProfileData,
  type WorkoutDay,
  type WorkoutPlanData,
} from '../shared/types.ts';
import { DRIVE_GEMINI_CONTEXT_FILENAME, DRIVE_ROOT_FOLDER_NAME } from './googleDriveStorage.ts';

export const GEMINI_WEB_APP_URL = 'https://gemini.google.com/app';

interface ParsedGeminiStrategyPayload {
  strategySummary: string;
  safetyAlert: string;
  coachPrinciples: string[];
  days: WorkoutDay[];
}

/**
 * Generates a privacy-minimized prompt (zero PII: never includes fullName or email)
 * ready to paste into the user's own https://gemini.google.com/ chat.
 */
export function buildPersonalGeminiStrategyPrompt(
  profile: ProfileData,
  goal: GoalData,
  revisionReason?: string
): string {
  const safety = evaluateSafetyProfile({
    age: profile.age,
    weightKg: profile.weightKg,
    heightCm: profile.heightCm,
    fitnessLevel: profile.fitnessLevel,
    daysPerWeek: profile.daysPerWeek,
    healthLimitations: profile.healthLimitations,
    healthNotes: profile.healthNotes,
  });

  const sports = normalizeSportsList(goal.sport, goal.sports);
  const sportsText = sports.map((s) => SPORT_LABELS[s]?.label ?? s).join(' + ');
  const schedulePrefs = normalizeSchedulePreferences(goal.schedulePreferences);
  const slotInfo = TIME_SLOT_LABELS[schedulePrefs.preferredTimeSlot];
  const ageGroupLabel =
    profile.age < 16
      ? 'Thiếu niên (<16 tuổi — cần giám sát người lớn)'
      : profile.age < 18
        ? 'Vị thành niên (16-17 tuổi)'
        : profile.age >= 60
          ? 'Trên 60 tuổi (ưu tiên bảo vệ khớp & tim mạch)'
          : 'Trưởng thành (18-59 tuổi)';

  const bmi =
    profile.heightCm > 0
      ? Math.round((profile.weightKg / Math.pow(profile.heightCm / 100, 2)) * 10) / 10
      : 0;

  return [
    'Bạn là AI Discipline Coach — Huấn luyện viên kỷ luật thể thao cá nhân.',
    'Hãy lập chiến lược toàn thời hạn và lịch tập Tuần 1 bằng tiếng Việt, trả lời đầy đủ 8 câu hỏi chiến lược (Mục tiêu cuối cùng, Năng lực hiện tại, Các giai đoạn, Khối lượng từng môn, Nhiệm vụ hôm nay, Lịch đánh giá lại, Dữ liệu cần theo dõi, Ngưỡng dừng an toàn).',
    '',
    '### Hồ sơ thể chất đã tối giản (không PII):',
    `- Nhóm tuổi: ${ageGroupLabel}`,
    `- Chiều cao / Cân nặng / BMI tham khảo: ${profile.heightCm} cm / ${profile.weightKg} kg (BMI ${bmi})`,
    `- Trình độ: ${FITNESS_LEVEL_LABELS[profile.fitnessLevel]?.label ?? profile.fitnessLevel}`,
    `- Số ngày tập mỗi tuần: đúng ${profile.daysPerWeek} buổi tập chính và ${7 - profile.daysPerWeek} ngày nghỉ phục hồi`,
    `- Dụng cụ: ${EQUIPMENT_LABELS[profile.equipment]?.label ?? profile.equipment}`,
    `- Giới hạn sức khỏe: ${profile.healthLimitations.length > 0 ? profile.healthLimitations.join(', ') : 'Không có'}`,
    `- Chế độ thận trọng bắt buộc: ${safety.cautiousMode ? `CÓ (${safety.cautionReasons.join('; ')})` : 'Không'}`,
    '',
    '### Mục tiêu cá nhân:',
    `- Bộ môn: ${sportsText}`,
    `- Trọng tâm: ${GOAL_LABELS[goal.goalType]?.label ?? goal.goalType}`,
    `- Thời hạn lộ trình: ${goal.durationWeeks} tuần`,
    goal.measurableGoal
      ? `- Mục tiêu đo lường: ${goal.measurableGoal.targetLabel} (từ ${goal.measurableGoal.currentValue} đến ${goal.measurableGoal.targetValue} ${goal.measurableGoal.unit})`
      : '- Mục tiêu đo lường: Xây nền kỷ luật đều đặn hằng tuần',
    `- Lịch ưu tiên: ${slotInfo.label} (${slotInfo.window}), tối đa ${schedulePrefs.minutesPerSessionBudget} phút/buổi`,
    revisionReason?.trim() ? `- Yêu cầu điều chỉnh phiên bản này: ${revisionReason.trim()}` : '',
    '',
    '### Yêu cầu định dạng đầu ra để nhập tự động về AI Discipline Coach:',
    'Sau phần tư vấn ngắn gọn, hãy trả về ĐÚNG 1 khối mã ```json ... ``` theo đúng cấu trúc sau (đủ 7 ngày dayIndex từ 1 đến 7, đúng số buổi tập chính, intensity chỉ dùng "Nhẹ", "Trung bình", hoặc "Cao"; nếu chế độ thận trọng = CÓ thì KHÔNG dùng cường độ "Cao" và không kê bài bật nhảy/va đập mạnh):',
    '```json',
    JSON.stringify(
      {
        strategySummary: 'Tóm tắt chiến lược 2-3 câu rõ ràng',
        safetyAlert: 'Lưu ý an toàn cốt lõi và ngưỡng dừng tập',
        coachPrinciples: ['Nguyên tắc kỷ luật 1', 'Nguyên tắc kỷ luật 2', 'Nguyên tắc kỷ luật 3'],
        days: [
          {
            dayIndex: 1,
            dayLabel: 'Thứ 2',
            title: 'Tên buổi tập ngắn gọn',
            focusArea: 'Nhóm cơ hoặc mục tiêu buổi tập',
            isRestDay: false,
            estimatedMinutes: Math.min(45, schedulePrefs.minutesPerSessionBudget),
            intensity: safety.cautiousMode ? 'Nhẹ' : 'Trung bình',
            warmup: 'Khởi động khớp 5 phút',
            exercises: [
              {
                name: 'Tên bài tập phù hợp dụng cụ',
                sets: '3 hiệp',
                repsOrDuration: '10 lần',
                restSeconds: safety.cautiousMode ? 75 : 60,
                note: 'Ghi chú kỹ thuật ngắn',
              },
            ],
            cooldown: 'Giãn cơ 5 phút',
            safetyNote: 'Dừng ngay nếu đau nhói khớp hoặc chóng mặt.',
          },
        ],
      },
      null,
      2
    ),
    '```',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Generates a 1-tap `@Google Drive` coaching prompt so the customer can ask their own
 * https://gemini.google.com/ account to read their Drive folder directly.
 */
export function buildGeminiDriveReviewPrompt(): string {
  return [
    `@Google Drive Hãy tìm tệp "${DRIVE_GEMINI_CONTEXT_FILENAME}" trong thư mục "${DRIVE_ROOT_FOLDER_NAME}" trên Google Drive của tôi.`,
    'Dựa trên hồ sơ thể trạng, mục tiêu và tiến độ check-in trong tệp đó:',
    '1. Đánh giá mức độ duy trì kỷ luật hiện tại của tôi.',
    '2. Đề xuất 3 điều chỉnh thực tế cho tuần tới sao cho an toàn với giới hạn sức khỏe đã ghi.',
    '3. Nhắc tôi ngưỡng dừng tập hoặc phục hồi cần lưu ý.',
  ].join('\n');
}

function extractJsonCandidate(rawText: string): string {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch && fencedMatch[1]) {
    return fencedMatch[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export interface ImportedGeminiPlanResult {
  ok: true;
  plan: WorkoutPlanData;
  warnings: string[];
}

export interface ImportedGeminiPlanError {
  ok: false;
  errors: string[];
}

/**
 * Parses a reply copied from the customer's own https://gemini.google.com/ chat,
 * validates it through the AI-independent safety validator, and wraps it into a
 * full Strategy v2 WorkoutPlanData object ready to save directly to Google Drive.
 */
export function parsePersonalGeminiStrategyReply(
  rawText: string,
  profile: ProfileData,
  goal: GoalData,
  versionMeta: {
    versionNumber: number;
    parentPlanId: number | null;
    revisionReason: string;
  }
): ImportedGeminiPlanResult | ImportedGeminiPlanError {
  if (!rawText || !rawText.trim()) {
    return {
      ok: false,
      errors: ['Vui lòng dán nội dung JSON kế hoạch mà bạn vừa nhận từ gemini.google.com.'],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJsonCandidate(rawText));
  } catch {
    return {
      ok: false,
      errors: [
        'Không tìm thấy khối JSON hợp lệ trong nội dung đã dán. Hãy bảo Gemini trả về khối ```json ... ``` đúng mẫu rồi dán lại.',
      ],
    };
  }

  const safetyProfile = evaluateSafetyProfile({
    age: profile.age,
    weightKg: profile.weightKg,
    heightCm: profile.heightCm,
    fitnessLevel: profile.fitnessLevel,
    daysPerWeek: profile.daysPerWeek,
    healthLimitations: profile.healthLimitations,
    healthNotes: profile.healthNotes,
  });

  const validation = validateWorkoutStrategy(parsed, profile, goal);

  if (!validation.valid) {
    return {
      ok: false,
      errors: [
        'Kế hoạch từ Gemini chưa vượt qua Bộ kiểm định an toàn độc lập:',
        ...validation.errors,
      ],
    };
  }

  const payload = parsed as ParsedGeminiStrategyPayload;
  const sports = normalizeSportsList(goal.sport, goal.sports);
  const normalizedDays =
    validation.normalizedDays.length === 7
      ? validation.normalizedDays
      : [...payload.days].sort((a, b) => a.dayIndex - b.dayIndex);

  const strategyV2 = buildStrategyV2Blueprint({
    profile,
    goal: { ...goal, sport: sports[0], sports },
    schedule: normalizedDays,
  });

  const plan: WorkoutPlanData = {
    id: Date.now(),
    weekNumber: 1,
    sport: sports[0],
    sports,
    goalType: goal.goalType,
    durationWeeks: goal.durationWeeks,
    strategySummary: payload.strategySummary.trim(),
    safetyAlert: payload.safetyAlert.trim(),
    cautiousMode: safetyProfile.cautiousMode,
    cautionReasons: safetyProfile.cautionReasons,
    coachPrinciples: payload.coachPrinciples,
    scheduleJson: normalizedDays,
    completedDays: [],
    aiProvider: 'gemini',
    isSimulated: false,
    versionNumber: versionMeta.versionNumber,
    parentPlanId: versionMeta.parentPlanId,
    revisionReason:
      versionMeta.revisionReason.trim() ||
      `Nhập từ tài khoản gemini.google.com cá nhân (v${versionMeta.versionNumber})`,
    strategyV2,
    createdAt: new Date().toISOString(),
  };

  return {
    ok: true,
    plan,
    warnings: validation.warnings,
  };
}
