import type { SportOption } from '../shared/types.ts';

export type ExerciseAnimationType =
  | 'squat'
  | 'pushup'
  | 'plank'
  | 'row'
  | 'running'
  | 'mobility';

export type ExerciseGuideCategory = 'home_workout' | 'gym' | 'running' | 'recovery';

export interface ExerciseVisualGuide {
  id: string;
  canonicalTitle: string;
  category: ExerciseGuideCategory;
  sports: SportOption[];
  difficultyLabel: string;
  defaultSets: string;
  defaultReps: string;
  defaultRestSeconds: number;
  imageUrl: string;
  imageAlt: string;
  animationType: ExerciseAnimationType;
  targetMuscles: string[];
  tempoCue: string;
  breathingCue: string;
  steps: [string, string, string];
  commonMistakes: [string, string, string];
  easierVariation: string;
  youtubeVideoId: string;
  youtubeSearchQuery: string;
}

const GUIDE_IMAGES = {
  squat: '/src/assets/images/guide_squat_form_1796743315854.jpg',
  lunge: '/src/assets/images/hero_home_discipline_1796129437286.jpg',
  pushup: '/src/assets/images/guide_pushup_form_1796743462335.jpg',
  chest_press: '/src/assets/images/guide_chest_press_1796916159977.jpg',
  plank: '/src/assets/images/guide_plank_core_1796743314060.jpg',
  row: '/src/assets/images/guide_row_strength_1796743338762.jpg',
  running: '/src/assets/images/guide_running_stride_1796743429326.jpg',
  mobility: '/src/assets/images/guide_mobility_stretch_1796916160630.jpg',
  gym_hero: '/src/assets/images/hero_gym_strength_1796129437382.jpg',
} as const;

const CUSTOM_VIDEO_STORAGE_KEY = 'adc_custom_exercise_videos_v1';

const GUIDE_CATALOG: Record<string, ExerciseVisualGuide> = {
  squat: {
    id: 'squat',
    canonicalTitle: 'Squat kiểm soát biên độ gối',
    category: 'home_workout',
    sports: ['home_workout', 'gym'],
    difficultyLabel: 'Cơ bản',
    defaultSets: '3 hiệp',
    defaultReps: '12 lần',
    defaultRestSeconds: 60,
    imageUrl: GUIDE_IMAGES.squat,
    imageAlt: 'Minh họa tư thế Squat giữ lưng trung tính và đầu gối thẳng hàng mũi chân',
    animationType: 'squat',
    targetMuscles: ['Đùi trước', 'Mông', 'Cơ lõi'],
    tempoCue: 'Hạ 3 giây · Giữ 1 giây · Đứng lên 1 giây',
    breathingCue: 'Hít sâu bằng mũi khi hạ hông · Thở ra đều khi đứng thẳng',
    steps: [
      'Đứng hai chân rộng bằng vai, mũi chân mở nhẹ khoảng 15 độ, mắt nhìn thẳng phía trước.',
      'Đẩy hông ra sau như đang ngồi xuống ghế, giữ ngực mở và lưng thẳng tự nhiên.',
      'Đạp chắc cả bàn chân (trọng tâm giữa bàn chân và gót) để đứng thẳng dậy, không khóa cứng khớp gối.',
    ],
    commonMistakes: [
      'Đầu gối chụm vào trong khi hạ hoặc đứng dậy.',
      'Kiễng gót chân khiến áp lực dồn mạnh lên khớp gối trước.',
      'Cong gù lưng dưới khi cố hạ quá sâu vượt biên độ khớp.',
    ],
    easierVariation:
      'Chair Squat: Đặt một chiếc ghế chắc phía sau, hạ hông chạm nhẹ mặt ghế rồi đứng dậy để bảo vệ khớp gối.',
    youtubeVideoId: 'aclHkVaku9U',
    youtubeSearchQuery: 'huong dan tap squat dung ky thuat cho nguoi moi',
  },
  lunge: {
    id: 'lunge',
    canonicalTitle: 'Chùng chân kiểm soát (Split Squat / Lunge)',
    category: 'home_workout',
    sports: ['home_workout', 'gym', 'running'],
    difficultyLabel: 'Trung cấp',
    defaultSets: '3 hiệp',
    defaultReps: '10 lần/chân',
    defaultRestSeconds: 60,
    imageUrl: GUIDE_IMAGES.lunge,
    imageAlt: 'Minh họa tư thế tập thân dưới ổn định hông và khớp gối',
    animationType: 'squat',
    targetMuscles: ['Đùi trước', 'Mông', 'Ổn định cổ chân'],
    tempoCue: 'Hạ 2 giây · Dừng 1 giây · Đẩy lên 1 giây',
    breathingCue: 'Hít vào khi hạ gối sau · Thở ra khi đẩy người lên',
    steps: [
      'Bước một chân lên trước rộng vừa phải, giữ thân người thẳng và hai hông cân bằng.',
      'Hạ gối sau thẳng xuống gần mặt sàn theo phương dọc, gối trước không đổ vào trong.',
      'Đạp chắc bàn chân trước để đẩy người đứng thẳng lại vị trí ban đầu.',
    ],
    commonMistakes: [
      'Đặt hai chân thẳng hàng như đi trên dây khiến mất thăng bằng.',
      'Đổ thân trên quá gập về phía trước làm giảm kiểm soát cơ mông.',
      'Dập mạnh đầu gối sau xuống sàn cứng.',
    ],
    easierVariation:
      'Vịn nhẹ một tay vào thành ghế hoặc tường, giảm độ sâu hạ gối trong 2 tuần đầu.',
    youtubeVideoId: 'QOVaHwm-Q6U',
    youtubeSearchQuery: 'huong dan tap lunge split squat dung ky thuat',
  },
  pushup: {
    id: 'pushup',
    canonicalTitle: 'Chống đẩy chuẩn thân người (Push-up)',
    category: 'home_workout',
    sports: ['home_workout'],
    difficultyLabel: 'Cơ bản',
    defaultSets: '3 hiệp',
    defaultReps: '10 lần',
    defaultRestSeconds: 60,
    imageUrl: GUIDE_IMAGES.pushup,
    imageAlt: 'Minh họa tư thế chống đẩy thẳng trục vai hông cổ chân',
    animationType: 'pushup',
    targetMuscles: ['Ngực', 'Vai trước', 'Tay sau', 'Cơ lõi'],
    tempoCue: 'Hạ 2 giây · Giữ 1 giây · Đẩy lên 1 giây',
    breathingCue: 'Hít vào khi hạ ngực xuống · Thở ra dứt khoát khi đẩy người lên',
    steps: [
      'Đặt hai bàn tay rộng hơn vai một chút, các ngón tay xòe bám chắc, thân người thẳng từ đầu đến gót.',
      'Gập khuỷu tay khép góc khoảng 45 độ so với thân (hình mũi tên, không dang ngang 90 độ), hạ ngực có kiểm soát.',
      'Đẩy thẳng tay trở lại vị trí ban đầu trong khi vẫn giữ siết nhẹ bụng và mông.',
    ],
    commonMistakes: [
      'Võng lưng dưới hoặc đẩy mông lên quá cao làm mất trục cơ lõi.',
      'Dang khuỷu tay ngang 90 độ gây áp lực lớn lên khớp vai.',
      'Gục đầu nhìn xuống chân khiến cổ không thẳng hàng cột sống.',
    ],
    easierVariation:
      'Wall Push-up hoặc Incline Push-up: Chống tay lên tường hoặc mép bàn chắc chắn để giảm tải trọng lên cổ tay và vai.',
    youtubeVideoId: 'IODxDxX7oi4',
    youtubeSearchQuery: 'huong dan hit dat push up dung ky thuat cho nguoi moi',
  },
  chest_press: {
    id: 'chest_press',
    canonicalTitle: 'Đẩy ngực kiểm soát (Dumbbell Chest Press)',
    category: 'gym',
    sports: ['gym'],
    difficultyLabel: 'Trung cấp',
    defaultSets: '3 hiệp',
    defaultReps: '10 lần',
    defaultRestSeconds: 75,
    imageUrl: GUIDE_IMAGES.chest_press,
    imageAlt: 'Minh họa kỹ thuật đẩy ngực trên ghế phẳng và giữ trục khuỷu tay 45 độ an toàn',
    animationType: 'pushup',
    targetMuscles: ['Ngực', 'Vai trước', 'Tay sau'],
    tempoCue: 'Hạ 3 giây · Dừng nhẹ · Đẩy lên 1 giây',
    breathingCue: 'Hít vào khi hạ tạ · Thở ra đều khi đẩy lên (không nín thở)',
    steps: [
      'Ổn định hai bả vai ép nhẹ xuống ghế, bàn chân đặt chắc chắn trên sàn.',
      'Hạ tay chậm với khuỷu tay chếch khoảng 45 độ so với thân để bảo vệ khớp vai.',
      'Đẩy thẳng lên có kiểm soát, dừng ngay trước khi khóa cứng khớp khuỷu.',
    ],
    commonMistakes: [
      'Nín thở kéo dài (Valsalva) khi nâng tạ làm tăng huyết áp đột ngột.',
      'Bật nảy tạ khỏi ngực hoặc thả rơi tạ quá nhanh.',
      'Nhấc bổng hông khỏi ghế để lấy đà.',
    ],
    easierVariation:
      'Giảm mức tạ 20–30% hoặc dùng máy đẩy ngực ngồi (Seated Chest Press Machine) để cố định quỹ đạo khớp vai.',
    youtubeVideoId: 'VmB1G1K7v94',
    youtubeSearchQuery: 'huong dan tap chest press day nguc dung ky thuat',
  },
  plank: {
    id: 'plank',
    canonicalTitle: 'Plank & Ổn định cơ lõi (Core Stability)',
    category: 'home_workout',
    sports: ['home_workout', 'gym', 'running'],
    difficultyLabel: 'Mọi trình độ',
    defaultSets: '3 hiệp',
    defaultReps: '35 giây',
    defaultRestSeconds: 45,
    imageUrl: GUIDE_IMAGES.plank,
    imageAlt: 'Minh họa tư thế Plank thẳng trục tai vai hông cổ chân',
    animationType: 'plank',
    targetMuscles: ['Cơ bụng sâu', 'Lưng dưới', 'Ổn định vai'],
    tempoCue: 'Giữ tĩnh ổn định · Thở nhịp đều 4–4',
    breathingCue: 'Hít thở đều liên tục qua mũi và miệng, tuyệt đối không nín thở',
    steps: [
      'Đặt khuỷu tay thẳng ngay dưới khớp vai, cẳng tay song song hoặc đan nhẹ trước ngực.',
      'Siết nhẹ cơ bụng và cơ mông để tạo đường thẳng mượt từ đỉnh đầu qua vai, hông đến gót chân.',
      'Giữ mắt nhìn xuống khoảng trống giữa hai tay, duy trì nhịp thở êm cho đến hết thời gian.',
    ],
    commonMistakes: [
      'Thả lỏng bụng làm võng thắt lưng gây đau lưng dưới.',
      'Đẩy mông quá cao tạo hình chữ V làm giảm kích hoạt cơ lõi.',
      'Rụt vai lên sát tai gây mỏi cổ và vai gáy.',
    ],
    easierVariation:
      'Knee Plank hoặc Bird-Dog: Hạ hai đầu gối chạm thảm êm hoặc tập Bird-Dog luân phiên tay-chân để giảm áp lực lưng dưới.',
    youtubeVideoId: 'ASdvN_XEl_c',
    youtubeSearchQuery: 'huong dan tap plank dung ky thuat khong dau lung',
  },
  row: {
    id: 'row',
    canonicalTitle: 'Kéo lưng kiểm soát bả vai (Seated / Dumbbell Row)',
    category: 'gym',
    sports: ['gym', 'home_workout'],
    difficultyLabel: 'Cơ bản',
    defaultSets: '3 hiệp',
    defaultReps: '12 lần',
    defaultRestSeconds: 60,
    imageUrl: GUIDE_IMAGES.row,
    imageAlt: 'Minh họa kỹ thuật kéo lưng thẳng cột sống và ép bả vai',
    animationType: 'row',
    targetMuscles: ['Lưng xô', 'Giữa lưng', 'Vai sau', 'Tay trước'],
    tempoCue: 'Kéo 1 giây · Giữ ép bả vai 1 giây · Nhả 2–3 giây',
    breathingCue: 'Thở ra khi kéo về thân · Hít vào khi duỗi tay có kiểm soát',
    steps: [
      'Giữ lưng trung tính, ngực mở nhẹ, hai vai hạ thấp xa tai trước khi bắt đầu kéo.',
      'Dẫn lực bằng khuỷu tay kéo sát dọc thân người, chủ động ép nhẹ hai bả vai vào nhau.',
      'Duỗi tay chậm rãi có kiểm soát về vị trí ban đầu, không gù tròn lưng theo lực tạ.',
    ],
    commonMistakes: [
      'Đung đưa thân người quá mạnh để giật tạ bằng lưng dưới.',
      'Nhún vai lên sát tai thay vì dùng cơ lưng kéo.',
      'Thả tạ giật ngược quá nhanh làm giãn đột ngột khớp vai.',
    ],
    easierVariation:
      'Dùng dây kháng lực ngồi trên sàn/ghế hoặc giảm mức tạ máy kéo lưng để cảm nhận rõ chuyển động bả vai.',
    youtubeVideoId: 'GZbfZ033f74',
    youtubeSearchQuery: 'huong dan tap seated row keo lung dung ky thuat',
  },
  running: {
    id: 'running',
    canonicalTitle: 'Chạy nhịp nền Zone 2 & Kỹ thuật đáp chân êm',
    category: 'running',
    sports: ['running'],
    difficultyLabel: 'Mọi trình độ',
    defaultSets: '1 phiên',
    defaultReps: '25 phút nhẹ',
    defaultRestSeconds: 60,
    imageUrl: GUIDE_IMAGES.running,
    imageAlt: 'Minh họa tư thế chạy bộ thẳng thân người, đánh tay 90 độ và đáp giữa bàn chân',
    animationType: 'running',
    targetMuscles: ['Tim mạch', 'Bắp chân', 'Đùi', 'Cơ mông'],
    tempoCue: 'Guồng chân gọn 165–175 bước/phút · Tốc độ nói chuyện được',
    breathingCue: 'Hít 2–3 bước · Thở ra 2–3 bước nhịp nhàng qua mũi và miệng',
    steps: [
      'Giữ thân người thẳng, đổ nhẹ toàn thân về trước từ mắt cá chân, mắt nhìn xa 15–20m.',
      'Gập khuỷu tay khoảng 90 độ, đánh tay nhịp nhàng trước–sau sát thân, thả lỏng vai và bàn tay.',
      'Bước gọn đáp êm dưới trọng tâm hông, tránh sải chân quá dài đập mạnh gót xuống mặt đường.',
    ],
    commonMistakes: [
      'Chạy quá nhanh ngay từ đầu khiến nhịp tim vọt cao và nhanh hụt hơi.',
      'Sải chân quá dài phía trước đầu gối làm tăng chấn động lên khớp gối.',
      'Gồng cứng vai và đánh tay vắt ngang trước ngực gây tốn sức.',
    ],
    easierVariation:
      'Chạy–Đi bộ luân phiên (Run-Walk): Chạy nhẹ 2 phút xen kẽ đi bộ nhanh 1–2 phút, giữ nhịp tim luôn dễ chịu.',
    youtubeVideoId: '_kGESn8ArrU',
    youtubeSearchQuery: 'ky thuat chay bo dung cach cho nguoi moi khong dau goi',
  },
  mobility: {
    id: 'mobility',
    canonicalTitle: 'Giãn cơ toàn thân & Phục hồi khớp hông',
    category: 'recovery',
    sports: ['running', 'home_workout', 'gym'],
    difficultyLabel: 'Mọi trình độ',
    defaultSets: '2 vòng',
    defaultReps: '30 giây/bên',
    defaultRestSeconds: 20,
    imageUrl: GUIDE_IMAGES.mobility,
    imageAlt: 'Minh họa tư thế giãn cơ gân kheo và mở khớp hông chậm rãi có kiểm soát trên thảm',
    animationType: 'mobility',
    targetMuscles: ['Độ linh hoạt khớp', 'Gân kheo', 'Hông', 'Cột sống'],
    tempoCue: 'Di chuyển chậm · Giữ mỗi tư thế giãn 20–30 giây',
    breathingCue: 'Hít sâu 4 giây · Thở ra chậm 6 giây để thả lỏng cơ',
    steps: [
      'Thực hiện động tác trong biên độ êm ái, chỉ cảm nhận độ căng nhẹ dễ chịu ở nhóm cơ mục tiêu.',
      'Giữ nhịp thở bụng chậm và sâu; mỗi nhịp thở ra cho phép cơ thể thả lỏng thêm một chút.',
      'Tuyệt đối không bật giật mạnh; dừng lại ngay nếu thấy đau nhói ở khớp.',
    ],
    commonMistakes: [
      'Bật giật (ballistic bounce) khi đang kéo giãn dễ gây rách sợi cơ nhỏ.',
      'Nín thở khi giữ tư thế giãn khiến cơ càng co cứng.',
      'Ép khớp vượt quá giới hạn thoải mái khi cơ còn lạnh.',
    ],
    easierVariation:
      'Giảm biên độ động tác 30%, sử dụng khăn hoặc ghế làm điểm tựa ổn định.',
    youtubeVideoId: 'g_tea8ZNk5A',
    youtubeSearchQuery: 'bai tap gian co toan than phuc hoi sau khi tap 10 phut',
  },
  glute_bridge: {
    id: 'glute_bridge',
    canonicalTitle: 'Nâng hông kích hoạt mông (Glute Bridge)',
    category: 'home_workout',
    sports: ['home_workout', 'running'],
    difficultyLabel: 'Cơ bản',
    defaultSets: '3 hiệp',
    defaultReps: '15 lần',
    defaultRestSeconds: 45,
    imageUrl: GUIDE_IMAGES.gym_hero,
    imageAlt: 'Minh họa bài tập kích hoạt mông và thân dưới bảo vệ lưng dưới',
    animationType: 'plank',
    targetMuscles: ['Mông', 'Gân kheo', 'Ổn định lưng dưới'],
    tempoCue: 'Nâng 1 giây · Siết đỉnh 2 giây · Hạ chậm 2 giây',
    breathingCue: 'Thở ra khi đẩy hông lên · Hít vào khi hạ hông nhẹ nhàng',
    steps: [
      'Nằm ngửa co gối, hai bàn chân đặt rộng bằng hông cách mông khoảng một gang tay.',
      'Đạp chắc gót chân nâng hông lên đến khi vai, hông và đầu gối tạo thành đường thẳng, siết nhẹ cơ mông.',
      'Hạ hông chậm rãi xuống sát thảm rồi lặp lại mà không ưỡn cong quá mức vùng thắt lưng.',
    ],
    commonMistakes: [
      'Đẩy hông quá cao làm ưỡn đau thắt lưng thay vì siết cơ mông.',
      'Đặt chân quá xa mông khiến chuột rút bắp đùi sau.',
      'Thả rơi hông quá nhanh sau mỗi lần tập.',
    ],
    easierVariation:
      'Giảm biên độ nâng hông và giữ nghỉ 1 giây trên sàn giữa mỗi lần lặp để giữ lưng dưới luôn êm ái.',
    youtubeVideoId: 'OUgsJ8-Vi0E',
    youtubeSearchQuery: 'huong dan tap glute bridge nang hong dung ky thuat',
  },
};

export function getAllExerciseGuides(): ExerciseVisualGuide[] {
  return Object.values(GUIDE_CATALOG);
}

export function getRecoveryGuideExercises(): Array<{
  name: string;
  sets: string;
  repsOrDuration: string;
  restSeconds: number;
  note: string;
  guide: ExerciseVisualGuide;
}> {
  return [
    {
      name: GUIDE_CATALOG.mobility.canonicalTitle,
      sets: GUIDE_CATALOG.mobility.defaultSets,
      repsOrDuration: GUIDE_CATALOG.mobility.defaultReps,
      restSeconds: GUIDE_CATALOG.mobility.defaultRestSeconds,
      note: 'Giãn cơ gân kheo, hông và vai gáy chậm rãi giúp phục hồi cơ nhanh hơn.',
      guide: GUIDE_CATALOG.mobility,
    },
    {
      name: GUIDE_CATALOG.plank.canonicalTitle,
      sets: '2 hiệp nhẹ',
      repsOrDuration: '25 giây',
      restSeconds: 40,
      note: 'Kích hoạt nhẹ cơ lõi và nhịp thở bụng sâu trong ngày phục hồi.',
      guide: GUIDE_CATALOG.plank,
    },
  ];
}

function normalizeVietnameseText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveExerciseGuide(
  exerciseName: string,
  sport?: SportOption
): ExerciseVisualGuide {
  const normalized = normalizeVietnameseText(exerciseName);

  if (
    normalized.includes('chay') ||
    normalized.includes('di bo') ||
    normalized.includes('run') ||
    normalized.includes('jog') ||
    normalized.includes('zone 2') ||
    normalized.includes('stride') ||
    normalized.includes('tempo')
  ) {
    return GUIDE_CATALOG.running;
  }

  if (
    normalized.includes('lunge') ||
    normalized.includes('split squat') ||
    normalized.includes('chung chan') ||
    normalized.includes('step up') ||
    normalized.includes('buoc len')
  ) {
    return GUIDE_CATALOG.lunge;
  }

  if (
    normalized.includes('glute bridge') ||
    normalized.includes('nang hong') ||
    normalized.includes('hip thrust')
  ) {
    return GUIDE_CATALOG.glute_bridge;
  }

  if (
    normalized.includes('squat') ||
    normalized.includes('ngoi xuong') ||
    normalized.includes('dung len') ||
    normalized.includes('leg press')
  ) {
    return GUIDE_CATALOG.squat;
  }

  if (
    normalized.includes('chest press') ||
    normalized.includes('bench press') ||
    normalized.includes('day nguc') ||
    normalized.includes('day vai') ||
    normalized.includes('shoulder press')
  ) {
    return GUIDE_CATALOG.chest_press;
  }

  if (
    normalized.includes('push up') ||
    normalized.includes('push-up') ||
    normalized.includes('chong day') ||
    normalized.includes('hit dat')
  ) {
    return GUIDE_CATALOG.pushup;
  }

  if (
    normalized.includes('row') ||
    normalized.includes('keo lung') ||
    normalized.includes('keo xo') ||
    normalized.includes('lat pulldown') ||
    normalized.includes('pull up') ||
    normalized.includes('khang luc') ||
    normalized.includes('ba vai')
  ) {
    return GUIDE_CATALOG.row;
  }

  if (
    normalized.includes('plank') ||
    normalized.includes('bird dog') ||
    normalized.includes('bird-dog') ||
    normalized.includes('dead bug') ||
    normalized.includes('co loi') ||
    normalized.includes('bung') ||
    normalized.includes('core') ||
    normalized.includes('thang bang')
  ) {
    return GUIDE_CATALOG.plank;
  }

  if (
    normalized.includes('gian co') ||
    normalized.includes('stretch') ||
    normalized.includes('mobility') ||
    normalized.includes('nang got') ||
    normalized.includes('calf') ||
    normalized.includes('co chan') ||
    normalized.includes('khoi dong') ||
    normalized.includes('tha long') ||
    normalized.includes('tho bung')
  ) {
    return GUIDE_CATALOG.mobility;
  }

  if (sport === 'running') return GUIDE_CATALOG.running;
  if (sport === 'gym') return GUIDE_CATALOG.row;
  return GUIDE_CATALOG.squat;
}

export function parseYouTubeVideoId(rawUrlOrId: string): string | null {
  const trimmed = rawUrlOrId.trim();
  if (!trimmed) return null;

  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const candidate = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
      return /^[a-zA-Z0-9_-]{11}$/.test(candidate) ? candidate : null;
    }
    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const vParam = parsed.searchParams.get('v');
      if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) {
        return vParam;
      }
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (
        segments.length >= 2 &&
        (segments[0] === 'embed' || segments[0] === 'shorts' || segments[0] === 'live')
      ) {
        return /^[a-zA-Z0-9_-]{11}$/.test(segments[1]) ? segments[1] : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function buildYouTubeNoCookieEmbedUrl(videoId: string): string {
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?rel=0&modestbranding=1`;
}

export function buildYouTubeSearchUrl(query: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

export function getCustomExerciseVideoMap(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CUSTOM_VIDEO_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const safe: Record<string, string> = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof val === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(val)) {
        safe[key] = val;
      }
    }
    return safe;
  } catch {
    return {};
  }
}

export function saveCustomExerciseVideoId(
  exerciseKey: string,
  videoId: string | null
): Record<string, string> {
  const current = getCustomExerciseVideoMap();
  const normalizedKey = normalizeVietnameseText(exerciseKey);
  if (!normalizedKey) return current;

  if (videoId && /^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    current[normalizedKey] = videoId;
  } else {
    delete current[normalizedKey];
  }

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CUSTOM_VIDEO_STORAGE_KEY, JSON.stringify(current));
    } catch {
      // Ignore storage limits
    }
  }
  return current;
}

export function resolveEffectiveVideoId(
  exerciseName: string,
  guide: ExerciseVisualGuide
): { videoId: string; isCustom: boolean } {
  const normalizedKey = normalizeVietnameseText(exerciseName);
  const customMap = getCustomExerciseVideoMap();
  const customId = customMap[normalizedKey];
  if (customId) {
    return { videoId: customId, isCustom: true };
  }
  return { videoId: guide.youtubeVideoId, isCustom: false };
}
