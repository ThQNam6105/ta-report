// Tính lương từ lịch dạy đã đọc. Chỉ có hàm thuần để test được trong Node.
// Đơn giá do người dùng nhập và chỉ lưu trong trình duyệt, không ghi trong mã.

import { DAY_NAMES, clock, dayInWeek, schoolName, weekLabel } from './schedule.js';

const monthOf = (iso) => iso.slice(0, 7);

export const lessonId = (week, shift, lesson) =>
  [week.title, shift.school, shift.day, lesson.start, lesson.codes.join('+')].join('|');

/** Mặc định tính mọi tiết, trừ tiết do giáo viên trường kèm. `flips` là các tiết người dùng đã đổi lại. */
export const counted = (lesson, person, flips) => (flips.has(`${person}|${lesson.id}`) ? !!lesson.teacher : !lesson.teacher);

const blank = () => ({ shifts: [], schools: new Map(), count: 0, minutes: 0, pay: 0, notes: [] });

/** Lương một tuần. Có `month` ("2026-12") thì chỉ lấy những ngày thuộc tháng đó. */
export function payWeek(week, person, rates, flips, { month = null, label = schoolName } = {}) {
  const out = blank();
  for (const s of week.shifts) {
    if (month && !(s.date && monthOf(s.date) === month)) continue;
    const lessons = s.lessons.filter((l) => l.who.includes(person)).map((l) => ({
      ...l, id: lessonId(week, s, l), minutes: l.grade <= 5 ? rates.primary : rates.secondary,
    }));
    const listed = s.team.filter((t) => t.key === person);
    if (!lessons.length && !listed.length) continue;
    const isHigh = rates.highSchools.includes(s.school) && rates.high !== null;
    const rate = (isHigh ? rates.high : rates.base) ?? 0;
    const shift = { ...s, lessons, rate, isHigh, count: 0, minutes: 0, pay: 0 };
    for (const l of lessons) {
      if (!counted(l, person, flips)) continue;
      const row = out.schools.get(s.school) ?? { rate, count: 0, minutes: 0, pay: 0 };
      for (const t of [shift, row, out]) {
        t.count += 1;
        t.minutes += l.minutes;
        t.pay += (l.minutes * rate) / 60;
      }
      out.schools.set(s.school, row);
    }
    if (lessons.length) out.shifts.push(shift);
    out.notes.push(...shiftNotes(shift, listed, person, label));
  }
  out.notes.push(...clashNotes(out.shifts, person, flips, label));
  out.shifts.sort((a, b) => a.day - b.day || a.lessons[0].start - b.lessons[0].start);
  return out;
}

const dayName = (day) => DAY_NAMES[day] ?? 'Không rõ ngày';

function shiftNotes(s, listed, person, label) {
  const { lessons } = s;
  const where = `${dayName(s.day)}, ${s.school ? label(s.school) : 'không rõ trường'}: `;
  const notes = [];
  const taught = lessons.filter((l) => l.teacher);
  if (taught.length) notes.push(`tiết ${[...new Set(taught.map((l) => l.text))].join(', ')} do giáo viên của trường kèm nên không tính. Nếu bạn có dạy thì chọn lại tiết đó.`);
  if (lessons.some((l) => l.who.length > 1)) notes.push(`ô tên ghi “${s.namesText}”, nhiều người chung ca. Đang tính đủ ${lessons.length} tiết cho bạn; nếu chia lớp thì bỏ chọn tiết không dạy.`);
  const codes = listed.flatMap((t) => t.rule?.codes ?? []);
  if (codes.length) notes.push(`ô tên ghi “${s.namesText}” nên chỉ tính ${lessons.length} tiết của lớp ${codes.join(', ')}.`);
  else if (listed.some((t) => t.rule)) notes.push(`ô tên ghi “${s.namesText}” nên tính ${lessons.length} tiết theo khung giờ đó.`);
  if (s.handover && listed.length) notes.push(`từ ${clock(s.handover.from)} trong cột ghi tên ${s.handover.name}, các tiết sau đó không tính cho bạn.`);
  if (lessons.some((l) => l.merged)) notes.push('có ô gộp nhiều khung giờ, mỗi khung giờ được tính là một tiết.');
  if (listed.length && s.skipped.length) notes.push(`bỏ qua ô “${[...new Set(s.skipped)].join('”, “')}” vì không có mã lớp.`);
  return notes.map((n) => where + n);
}

/** Hai ca trùng giờ thì gần như chắc chắn lịch ghi nhầm. */
function clashNotes(shifts, person, flips, label) {
  const all = shifts.flatMap((s) => s.lessons.filter((l) => counted(l, person, flips)).map((l) => ({ s, l })))
    .sort((a, b) => a.s.day - b.s.day || a.l.start - b.l.start);
  const clash = new Map();
  all.forEach((x, i) => {
    const y = all[i + 1];
    if (!y || y.s === x.s || y.s.day !== x.s.day || y.l.start >= x.l.end) return;
    const pair = `${[x.s.school + x.s.col, y.s.school + y.s.col].sort().join()}${x.s.day}`;
    if (!clash.has(pair)) clash.set(pair, `${dayName(x.s.day)}: trùng giờ giữa ${label(x.s.school)} và ${label(y.s.school)} từ ${clock(y.l.start)}. Cả hai đang được tính, hãy bỏ chọn ca bạn không dạy.`);
  });
  return [...clash.values()];
}

/** Lương một tháng: cộng theo ngày dạy, nên tuần vắt qua hai tháng được tách về đúng tháng. */
export function payMonth(weeks, month, person, rates, flips, { label = schoolName } = {}) {
  const out = { ...blank(), weeks: [] };
  for (const week of weeks) {
    const undated = week.shifts.filter((s) => !s.date).flatMap((s) => s.lessons).filter((l) => l.who.includes(person)).length;
    if (undated) out.notes.push(`${weekLabel(week, { short: true })}: ${undated} tiết không rõ ngày nên chưa cộng vào tháng nào.`);
    const result = payWeek(week, person, rates, flips, { month, label });
    // Thứ hai đến thứ bảy không ngày nào thuộc tháng này thì bỏ qua, trừ khi có dạy chủ nhật.
    if (!week.monday || (!result.shifts.length && !weekInMonth(week, month))) continue;
    out.weeks.push({ week, result });
    out.shifts.push(...result.shifts);
    out.notes.push(...result.notes.map((n) => `${weekLabel(week, { short: true })}, ${n[0].toLowerCase()}${n.slice(1)}`));
    for (const [school, s] of result.schools) {
      const row = out.schools.get(school) ?? { rate: s.rate, count: 0, minutes: 0, pay: 0 };
      for (const f of ['count', 'minutes', 'pay']) row[f] += s[f];
      out.schools.set(school, row);
    }
    for (const f of ['count', 'minutes', 'pay']) out[f] += result[f];
  }
  return out;
}

export const weekInMonth = (week, month) =>
  !!week.monday && [0, 5].some((day) => monthOf(dayInWeek(week.monday, day)) === month);

/** Tuần vắt qua hai tháng thì thuộc tháng chứa thứ năm. */
export const monthOfWeek = (week) => (week?.monday ? monthOf(dayInWeek(week.monday, 3)) : null);

/** Các tháng có trong lịch. `part` là khoảng ngày thật sự có lịch, khi chưa đủ cả tháng (không kể chủ nhật). */
export function listMonths(weeks) {
  const months = new Map();
  for (const w of weeks) {
    for (let i = 0; w.monday && i < 6; i++) {
      const date = dayInWeek(w.monday, i);
      const m = months.get(monthOf(date)) ?? { key: monthOf(date), from: date, to: date };
      if (date < m.from) m.from = date;
      if (date > m.to) m.to = date;
      months.set(m.key, m);
    }
  }
  return [...months.values()].sort((a, b) => a.key.localeCompare(b.key)).map((m) => {
    const [year, month] = m.key.split('-').map(Number);
    const inner = (day, step) => (new Date(year, month - 1, day).getDay() === 0 ? day + step : day);
    const iso = (day) => `${m.key}-${String(day).padStart(2, '0')}`;
    const full = m.from <= iso(inner(1, 1)) && m.to >= iso(inner(new Date(year, month, 0).getDate(), -1));
    return { key: m.key, name: `Tháng ${month}/${year}`, part: full ? null : [m.from, m.to] };
  });
}
