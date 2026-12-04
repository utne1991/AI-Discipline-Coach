import {
  buildStrategyV2Blueprint,
  normalizeSchedulePreferences,
  normalizeSportsList,
} from '../services/strategyEngineV2.ts';
import { validateWorkoutStrategy } from '../services/strategyValidator.ts';
import {
  GOAL_LABELS,
  SPORT_LABELS,
  evaluateSafetyProfile,
  type GoalData,
  type ProfileData,
  type SportOption,
  type WorkoutDay,
  type WorkoutExercise,
  type WorkoutPlanData,
} from '../shared/types.ts';

const DAY_LABELS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];

function pickExercisesForSport(
  sport: SportOption,
  equipment: ProfileData['equipment'],
  cautiousMode: boolean,
  isMinor: boolean
): WorkoutExercise[] {
  const rest = cautiousMode ? 75 : 60;
  const sets = cautiousMode || isMinor ? '2 hiệp' : '3 hiệp';

  if (sport === 'running') {
    return [
      {
        name: cautiousMode ? 'Đi bộ nhanh nâng nhịp nhẹ nhàng' : 'Chạy nhẹ Zone 2 kiểm soát nhịp thở',
        sets: '1 hiệp',
        repsOrDuration: cautiousMode ? '15 phút' : '20 phút',
        restSeconds: rest,
        note: 'Giữ nhịp thở nói chuyện được, tiếp đất êm dưới trọng tâm.',
      },
      {
        name: 'Đi bộ thả lỏng & nâng gối chậm kiểm soát',
        sets,
        repsOrDuration: '10 lần mỗi chân',
        restSeconds: rest,
        note: 'Giữ lưng thẳng, ổn định khớp hông và cổ chân.',
      },
      {
        name: 'Đứng nhón gót bắp chân chậm (Calf Raises)',
        sets,
        repsOrDuration: '12 lần',
        restSeconds: rest,
        note: 'Bảo vệ gân Achilles và cổ chân khi tăng dần quãng đường.',
      },
    ];
  }

  if (sport === 'gym' && equipment === 'gym') {
    return [
      {
        name: 'Đẩy ngực với máy hoặc tạ đơn nhẹ (Chest Press)',
        sets,
        repsOrDuration: '10 lần',
        restSeconds: rest,
        note: 'Ưu tiên biên độ chuẩn và hạ tạ chậm 2 giây.',
      },
      {
        name: 'Kéo lưng với máy cáp ngồi (Seated Cable Row)',
        sets,
        repsOrDuration: '10 lần',
        restSeconds: rest,
        note: 'Ép bả vai gọn, giữ cột sống trung lập.',
      },
      {
        name: 'Đạp chân máy (Leg Press) hoặc Goblet Squat kiểm soát',
        sets,
        repsOrDuration: '10 lần',
        restSeconds: rest,
        note: 'Không khóa gối hoàn toàn, dừng nếu thấy căng khớp.',
      },
      {
        name: 'Plank cẳng tay ổn định lõi',
        sets,
        repsOrDuration: cautiousMode ? '25 giây' : '35 giây',
        restSeconds: rest,
        note: 'Siết nhẹ bụng, không võng thắt lưng.',
      },
    ];
  }

  const usesHomeEquipment = equipment === 'home';
  return [
    {
      name: usesHomeEquipment ? 'Squat cầm tạ đơn nhẹ kiểm soát' : 'Squat trọng lượng cơ thể kiểm soát',
      sets,
      repsOrDuration: '10 lần',
      restSeconds: rest,
      note: 'Đầu gối hướng theo mũi chân, giữ gót chân bám sàn.',
    },
    {
      name: cautiousMode ? 'Chống đẩy tựa tường hoặc mặt phẳng cao' : 'Chống đẩy kiểm soát nhịp',
      sets,
      repsOrDuration: '8-10 lần',
      restSeconds: rest,
      note: 'Giữ thân người thẳng một trục, không gồng cổ.',
    },
    {
      name: usesHomeEquipment ? 'Chèo tạ đơn từng tay (Dumbbell Row)' : 'Nâng hông Glute Bridge chậm',
      sets,
      repsOrDuration: '12 lần',
      restSeconds: rest,
      note: 'Kiểm soát chuyển động đều, thở ra khi phát lực.',
    },
    {
      name: 'Dead Bug hoặc Plank quỳ gối ổn định lõi',
      sets,
      repsOrDuration: '30 giây',
      restSeconds: rest,
      note: 'Ép lưng dưới áp sàn nhẹ nhàng, thở đều không nín thở.',
    },
  ];
}

function distributeWorkoutIndices(daysPerWeek: number): Set<number> {
  const safeCount = Math.max(1, Math.min(6, Math.round(daysPerWeek)));
  const patterns: Record<number, number[]> = {
    1: [1],
    2: [1, 4],
    3: [1, 3, 5],
    4: [1, 2, 4, 6],
    5: [1, 2, 4, 5, 6],
    6: [1, 2, 3, 5, 6, 7],
  };
  return new Set(patterns[safeCount] ?? [1, 3, 5]);
}

/**
 * Pure client-side Strategy v2 baseline plan generator (zero server storage, zero PII sent).
 * Always clearly labeled as simulated baseline (`isSimulated: true`) until the user generates
 * or imports a custom strategy from their own https://gemini.google.com/ account.
 */
export function buildClientBaselinePlan(
  profile: ProfileData,
  goal: GoalData,
  versionMeta: {
    versionNumber: number;
    parentPlanId: number | null;
    revisionReason: string;
  }
): WorkoutPlanData {
  const safetyProfile = evaluateSafetyProfile({
    age: profile.age,
    weightKg: profile.weightKg,
    heightCm: profile.heightCm,
    fitnessLevel: profile.fitnessLevel,
    daysPerWeek: profile.daysPerWeek,
    healthLimitations: profile.healthLimitations,
    healthNotes: profile.healthNotes,
  });

  const sports = normalizeSportsList(goal.sport, goal.sports);
  const schedulePrefs = normalizeSchedulePreferences(goal.schedulePreferences);
  const effectiveDaysPerWeek = Math.max(1, Math.min(6, Math.round(profile.daysPerWeek)));
  const workoutIndices = distributeWorkoutIndices(effectiveDaysPerWeek);
  const sessionMinutes = Math.max(
    20,
    Math.min(
      schedulePrefs.minutesPerSessionBudget,
      safetyProfile.loadLimits.maxSessionMinutes,
      safetyProfile.cautiousMode ? 35 : 45
    )
  );

  let sportCursor = 0;
  const days: WorkoutDay[] = DAY_LABELS.map((dayLabel, idx) => {
    const dayIndex = idx + 1;
    const isWorkout = workoutIndices.has(dayIndex);
    if (!isWorkout) {
      return {
        dayIndex,
        dayLabel,
        title: 'Ngày nghỉ phục hồi chủ động',
        focusArea: 'Phục hồi thần kinh cơ & giữ nhịp kỷ luật nhẹ',
        isRestDay: true,
        estimatedMinutes: 15,
        intensity: 'Nhẹ',
        warmup: 'Đi bộ thả lỏng và xoay khớp nhẹ 5 phút.',
        exercises: [],
        cooldown: 'Giãn cơ tĩnh nhẹ 5-10 phút và uống đủ nước.',
        safetyNote: 'Ưu tiên giấc ngủ 7-8 giờ để cơ thể thích nghi tốt với khối lượng tập.',
      };
    }

    const activeSport = sports[sportCursor % sports.length];
    sportCursor += 1;
    const sportTitle = SPORT_LABELS[activeSport]?.label ?? activeSport;
    const exercises = pickExercisesForSport(
      activeSport,
      profile.equipment,
      safetyProfile.cautiousMode,
      safetyProfile.isMinor
    );

    return {
      dayIndex,
      dayLabel,
      title: `${sportTitle} · Nền tảng kỷ luật buổi ${sportCursor}`,
      focusArea:
        activeSport === 'running'
          ? 'Sức bền hiếu khí & kỹ thuật tiếp đất êm'
          : 'Kỹ thuật chuẩn, kiểm soát nhịp thở & ổn định lõi',
      isRestDay: false,
      estimatedMinutes: sessionMinutes,
      intensity: safetyProfile.cautiousMode || safetyProfile.isMinor ? 'Nhẹ' : 'Trung bình',
      warmup: 'Xoay khớp cổ chân, gối, hông, vai và làm ấm nhẹ 5-7 phút.',
      exercises,
      cooldown: 'Giãn cơ toàn thân chậm rãi 5 phút, điều hòa nhịp tim.',
      safetyNote: safetyProfile.cautiousMode
        ? 'Chế độ thận trọng: dừng ngay nếu thấy đau nhói khớp, tức ngực hoặc chóng mặt.'
        : 'Giữ biên độ kiểm soát, không đánh đổi kỹ thuật để tăng tốc độ.',
    };
  });

  const sportsLabel = sports.map((s) => SPORT_LABELS[s]?.label ?? s).join(' + ');
  const goalLabel = GOAL_LABELS[goal.goalType]?.label ?? goal.goalType;

  const strategySummary = `Chiến lược nền tảng ${goal.durationWeeks} tuần cho bộ môn ${sportsLabel} hướng tới mục tiêu ${goalLabel.toLowerCase()}, phân bổ ${effectiveDaysPerWeek} buổi/tuần an toàn để xây dựng thói quen kỷ luật bền vững.`;
  const safetyAlert = safetyProfile.cautiousMode
    ? `Chế độ thận trọng đang bật (${safetyProfile.cautionReasons.join('; ')}). Giới hạn cường độ Nhẹ, ưu tiên kiểm soát kỹ thuật và tham khảo ý kiến bác sĩ khi có dấu hiệu bất thường.`
    : 'Khởi động kỹ trước buổi tập, tăng tải từ từ tối đa 10%/tuần và dừng ngay nếu đau nhói khớp hoặc choáng váng.';
  const coachPrinciples = [
    'Đều đặn quan trọng hơn cường độ bộc phát trong 4 tuần đầu.',
    'Check-in trung thực mỗi ngày để theo dõi nhịp kỷ luật dài hạn.',
    'Bạn có thể dùng tài khoản gemini.google.com cá nhân ở mục Mục tiêu để tinh chỉnh sâu hơn rồi nhập trực tiếp vào kế hoạch.',
  ];

  const normalizedProfile: ProfileData = { ...profile, daysPerWeek: effectiveDaysPerWeek };
  const normalizedGoal: GoalData = { ...goal, sport: sports[0], sports };

  // Run independent safety check before returning
  const validation = validateWorkoutStrategy(
    { strategySummary, safetyAlert, coachPrinciples, days },
    normalizedProfile,
    normalizedGoal
  );
  if (!validation.valid) {
    console.warn('Baseline plan safety check note:', validation.errors);
  }

  const finalDays = validation.valid && validation.normalizedDays.length === 7 ? validation.normalizedDays : days;

  const strategyV2 = buildStrategyV2Blueprint({
    profile: normalizedProfile,
    goal: normalizedGoal,
    schedule: finalDays,
  });

  return {
    id: Date.now(),
    weekNumber: 1,
    sport: sports[0],
    sports,
    goalType: goal.goalType,
    durationWeeks: goal.durationWeeks,
    strategySummary,
    safetyAlert,
    cautiousMode: safetyProfile.cautiousMode,
    cautionReasons: safetyProfile.cautionReasons,
    coachPrinciples,
    scheduleJson: finalDays,
    completedDays: [],
    aiProvider: 'mock',
    isSimulated: true,
    versionNumber: versionMeta.versionNumber,
    parentPlanId: versionMeta.parentPlanId,
    revisionReason:
      versionMeta.revisionReason.trim() || `Khởi tạo khung chiến lược v${versionMeta.versionNumber}`,
    strategyV2,
    createdAt: new Date().toISOString(),
  };
}
