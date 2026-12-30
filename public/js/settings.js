// Cài đặt, câu mẫu và danh bạ trường/lớp. Lưu ở localStorage vì nhỏ và cần đọc tức thì.

import { DEFAULT_OPENING, hasCount } from './text.js';

const KEY = 'ta-report-settings';

const DEFAULTS = {
  opening: DEFAULT_OPENING,
  theme: 'auto', // 'auto' = theo máy, 'light' = cam và trắng, 'dark' = cam và xanh đen; theme.js đọc mục này
  photoMode: 'sheet', // 'sheet' = ghép mọi ảnh thành một tấm, 'each' = chép từng ảnh
  sheetLink: '', // link Google Sheet lịch làm
  assistant: '', // tên của mình trong lịch
  schoolNames: {}, // { [tên trường trong sheet]: tên người dùng đã sửa lại }
  // Đơn giá là chuyện riêng nên để trống ở đây; người dùng nhập một lần trên máy của mình.
  pay: { base: null, high: null, primary: 35, secondary: 45, highSchools: [] },
  payMode: 'month', // 'week' hoặc 'month'
  payFlips: [], // các tiết người dùng tự chọn lại: tính hoặc không tính
  phrases: {
    mood: [
      'Các bạn tích cực tham gia và xây dựng bài giảng cùng giáo viên.',
      'Lớp sôi nổi, hăng hái phát biểu.',
      'Lớp ngoan, chú ý nghe giảng.',
      'Lớp hơi trầm, các bạn còn ngại phát biểu.',
      'Một số bạn còn nói chuyện riêng, đã được nhắc nhở.',
    ],
    equipment: ['Máy chiếu không lên hình.', 'Loa không có tiếng.', 'Micro hỏng.', 'Mạng yếu.'],
    teacher: [
      'Theo sát nội dung, tác phong lịch sự, nhiệt tình giảng dạy.',
      'Đúng giờ, trang phục chỉn chu.',
      'Tương tác tốt với học sinh.',
      'Vào lớp trễ.',
    ],
  },
  schools: {}, // { [tên trường]: { teacher, usedAt, classes: { [tên lớp]: { total } } } }
  teachers: {}, // { [tên GVNN]: usedAt }
};

function load() {
  let stored = {};
  try {
    stored = JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    // Dữ liệu hỏng thì quay về mặc định thay vì làm app không mở được.
  }
  const base = structuredClone(DEFAULTS);
  for (const key of Object.keys(base)) {
    if (stored[key] !== undefined) base[key] = ['phrases', 'pay'].includes(key) ? { ...base[key], ...stored[key] } : stored[key];
  }
  return base;
}

export const settings = load();

export function saveSettings() {
  localStorage.setItem(KEY, JSON.stringify(settings));
}

const byRecent = (a, b) => b[1] - a[1];

export function recentSchools() {
  return Object.entries(settings.schools).map(([n, s]) => [n, s.usedAt]).sort(byRecent).map(([n]) => n);
}

export function recentTeachers() {
  return Object.entries(settings.teachers).sort(byRecent).map(([n]) => n);
}

export function knownClasses(school) {
  return Object.keys(settings.schools[school]?.classes ?? {})
    .sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
}

export function knownTotal(school, className) {
  return settings.schools[school]?.classes[className]?.total ?? null;
}

/** Ghi nhớ trường, GVNN, lớp và sĩ số để lần sau chỉ cần chạm chọn. */
export function remember(report) {
  const school = report.school.trim();
  const teacher = report.teacher.trim();
  const now = Date.now();
  if (teacher) settings.teachers[teacher] = now;
  if (school && report.sheetSchool) settings.schoolNames[report.sheetSchool] = school;
  if (school) {
    const entry = (settings.schools[school] ??= { classes: {} });
    entry.usedAt = now;
    if (teacher) entry.teacher = teacher;
    for (const cls of report.classes) {
      const name = cls.name.trim();
      if (name && hasCount(cls.total) && !cls.totalUnknown) entry.classes[name] = { total: cls.total };
    }
  }
  saveSettings();
}
