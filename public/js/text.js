// Các hàm thuần: dựng nội dung báo cáo, kiểm tra mục còn thiếu.
// Không đụng tới DOM để chạy được cả trong trình duyệt lẫn trong test của Node.

export const PHOTOS_PER_CLASS = 2;
export const DEFAULT_OPENING = 'Dạ em gửi báo cáo ngày';

const WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

const pad = (n) => String(n).padStart(2, '0');
const clean = (s) => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();

function parseDay(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayISO(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function weekday(iso) {
  return WEEKDAYS[parseDay(iso).getDay()];
}

export function shortDay(iso) {
  const d = parseDay(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** Chỉ tạo được báo cáo trong đúng ngày dạy. Trả về lý do khóa, hoặc '' nếu được tạo. */
export function lockReason(date, today = todayISO()) {
  if (date === today) return '';
  return date < today ? 'Đã quá hạn' : 'Chưa đến hạn';
}

/**
 * Báo cáo tạo từ ca dạy mà chưa ai điền gì thêm; `label` là tên trường app tự điền.
 * Chỉ trả về true khi chắc chắn, vì báo cáo như vậy của ngày khác sẽ bị xóa.
 */
export function isUntouched(report, label) {
  if (report.exportedAt || !report.shiftId?.startsWith(`${report.date}|`)) return false;
  if (report.updatedAt - report.createdAt < 50) return true; // chưa sửa lần nào từ lúc tạo
  const was = report.sheetClasses; // báo cáo tạo từ bản cũ không có mục này
  return report.school === label && report.teacher === report.sheetTeacher && !report.teacherNote.trim()
    && (!was || was.length === report.classes.length)
    && report.classes.every((c, i) => c.name === (was ? was[i].name : c.name) && c.total === (was ? was[i].total : null)
      && !c.photos.length && !hasCount(c.present) && !c.totalUnknown && !c.absent?.trim()
      && !c.mood.trim() && !c.equipment && !c.equipmentNote.trim());
}

export function hasCount(value) {
  return Number.isInteger(value) && value >= 0;
}

/** "40/43", hoặc chỉ "40" khi không nắm sĩ số (`totalUnknown`). */
export function countText(cls) {
  if (!hasCount(cls.present)) return '';
  return hasCount(cls.total) && !cls.totalUnknown ? `${cls.present}/${cls.total}` : String(cls.present);
}

/** Như trên nhưng đọc riêng vẫn hiểu, dùng trong tin nhắn và trên ảnh: "hiện diện 40". */
export function countLabel(cls) {
  const text = countText(cls);
  return text && !text.includes('/') ? `hiện diện ${text}` : text;
}

/** Số bạn vắng; 0 khi không nắm sĩ số hoặc chưa nhập đủ hai số. */
export function absentCount(cls) {
  if (cls.totalUnknown || !hasCount(cls.present) || !hasCount(cls.total)) return 0;
  return Math.max(0, cls.total - cls.present);
}

/** Tên các bạn vắng: mỗi tên một dòng, hoặc cách nhau bằng dấu phẩy. */
export function absentNames(cls) {
  return String(cls.absent ?? '').split(/[\n,;]/).map((name) => clean(name).replace(/^(?:[-+•]|\d+[.)/])\s*/, '')).filter(Boolean);
}

export function equipmentText(cls) {
  if (cls.equipment === 'ok') return 'Ổn định';
  if (cls.equipment === 'issue') return clean(cls.equipmentNote) || 'Có vấn đề';
  return '';
}

/** Dựng nội dung tin nhắn theo đúng mẫu đang dùng. Mục nào trống thì bỏ dòng đó. */
export function buildMessage(report, opening = DEFAULT_OPENING) {
  const blocks = [];

  blocks.push([
    `${clean(opening) || DEFAULT_OPENING} ${shortDay(report.date)} (${weekday(report.date)})`,
    `Trường: ${clean(report.school)}`,
  ].join('\n'));

  if (clean(report.teacher)) blocks.push(`+ GVNN: ${clean(report.teacher)}`);

  report.classes.forEach((cls, i) => {
    const count = countLabel(cls);
    const lines = [`${i + 1}/ Lớp ${clean(cls.name)}${count ? `: ${count}` : ''}`];
    const names = absentNames(cls);
    if (absentCount(cls) && names.length) lines.push(`- Vắng ${absentCount(cls)}: ${names.join(', ')}`);
    if (clean(cls.mood)) lines.push(`- Nhận xét học sinh và không khí lớp học: ${clean(cls.mood)}`);
    if (equipmentText(cls)) lines.push(`- Thiết bị dạy học: ${equipmentText(cls)}`);
    blocks.push(lines.join('\n'));
  });

  const remarks = String(report.teacherNote ?? '').split('\n').map(clean).filter(Boolean);
  if (remarks.length) {
    blocks.push(['Nhận xét GVNN:', ...remarks.map((line) => `- ${line.replace(/^-\s*/, '')}`)].join('\n'));
  }

  return blocks.join('\n\n');
}

/** Liệt kê mục còn thiếu. Còn bất kỳ mục nào thì chưa xuất được báo cáo. */
export function findMissing(report) {
  const out = [];
  if (!clean(report.school)) out.push({ text: 'Tên trường' });
  if (!clean(report.teacher)) out.push({ text: 'Tên GVNN' });
  if (!report.classes.length) out.push({ text: 'Chưa có lớp nào' });

  report.classes.forEach((cls, i) => {
    const name = clean(cls.name);
    const label = name ? `Lớp ${name}` : `Lớp thứ ${i + 1}`;
    const add = (text) => out.push({ text: `${label}: ${text}`, classId: cls.id });

    if (!name) add('chưa có tên lớp');
    const lack = PHOTOS_PER_CLASS - cls.photos.length;
    if (lack > 0) add(`thiếu ${lack} ảnh`);
    const needTotal = !cls.totalUnknown && !hasCount(cls.total);
    if (!hasCount(cls.present)) add(needTotal ? 'chưa có số học sinh' : 'chưa có số hiện diện');
    else if (needTotal) add('chưa có sĩ số');
    else if (!cls.totalUnknown && cls.present > cls.total) add('số hiện diện lớn hơn sĩ số');
    const absent = absentCount(cls);
    const names = absent ? absentNames(cls).length : 0;
    if (names < absent) add(`chưa ghi tên ${absent - names} bạn vắng`);
    else if (names > absent) add(`vắng ${absent} bạn nhưng ghi ${names} tên`);
    if (!clean(cls.mood)) add('chưa nhận xét không khí lớp');
    if (!cls.equipment) add('chưa ghi thiết bị dạy học');
    else if (cls.equipment === 'issue' && !clean(cls.equipmentNote)) add('chưa ghi rõ thiết bị bị gì');
  });

  if (!clean(report.teacherNote)) out.push({ text: 'Nhận xét GVNN' });
  return out;
}

export function missingInClass(report, classId) {
  return findMissing(report).filter((item) => item.classId === classId);
}

export function timeOf(ms) {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function statusText(report) {
  if (!report.exportedAt) {
    const n = findMissing(report).length;
    return n ? `Còn ${n} mục` : 'Sẵn sàng xuất';
  }
  if (report.editedAfterExport) return 'Đã sửa sau khi xuất';
  return `Đã xuất ${timeOf(report.exportedAt)}`;
}

/** Bật/tắt một câu mẫu trong ô nhận xét. */
export function togglePhrase(text, phrase, glue = ' ') {
  const current = String(text ?? '').trim();
  if (current.includes(phrase)) {
    return current
      .replace(phrase, '')
      .split('\n')
      .map((line) => line.replace(/ {2,}/g, ' ').trim())
      .filter(Boolean)
      .join('\n');
  }
  return current ? current + glue + phrase : phrase;
}
