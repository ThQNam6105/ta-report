// Lịch dạy trên trang chính, và việc ghép ca dạy với báo cáo.

import { h, icon, live, stepper } from './ui.js';
import { settings } from './settings.js';
import { lockReason, shortDay, statusText, timeOf, todayISO, weekday } from './text.js';
import { currentWeek, dayIndex, dayInWeek, dayMonth, mondayOf, shiftsOf, weekLabel } from './schedule.js';
import { dismissNews, me, onScheduleChange, refreshSchedule, schedule, schoolLabel } from './schedule-store.js';

export const shiftId = (date, shift) => `${date}|${shift.school}|${shift.start}`;

const classNames = (item) => item.classes.map((c) => c.name.trim()).filter(Boolean);
const shareClass = (a, b) => classNames(a).some((name) => classNames(b).includes(name));

/** Báo cáo đã tạo cho một ca. Lịch đổi giờ sau khi tạo thì nhận ra nhờ trùng lớp. */
function reportOf(reports, date, shift) {
  return reports.find((r) => r.shiftId === shiftId(date, shift))
    ?? reports.find((r) => r.shiftId?.startsWith(`${date}|${shift.school}|`) && shareClass(r, shift));
}

/** Các ca của mình đúng ngày và trường của báo cáo, kể cả báo cáo tự nhập tay. */
export function shiftsFor(report) {
  if (!schedule.data || !settings.assistant) return [];
  const { weeks } = schedule.data;
  const week = weeks.find((w) => w.monday === mondayOf(report.date)) ?? (weeks.length === 1 && !weeks[0].monday ? weeks[0] : null);
  if (!week) return [];
  return shiftsOf(week, me()).filter((s) => s.day === dayIndex(report.date)
    && (s.school === report.sheetSchool || schoolLabel(s.school) === report.school.trim()));
}

/** Ca ứng với báo cáo; null nếu không có hoặc chưa rõ là ca nào. */
export function shiftOf(report) {
  const here = shiftsFor(report);
  return here.find((s) => shiftId(report.date, s) === report.shiftId)
    ?? here.find((s) => shareClass(report, s))
    ?? (here.length === 1 ? here[0] : null);
}

function newsBlock(refresh) {
  if (!schedule.news.length) return null;
  return h('div', { class: 'news', role: 'status' },
    h('h2', null, 'Lịch vừa có thay đổi'),
    h('ul', null, schedule.news.map((text) => h('li', null, text))),
    h('button', {
      class: 'btn primary small', type: 'button',
      onclick: () => {
        dismissNews();
        refresh();
      },
    }, 'Đã xem'));
}

export function updatedText() {
  const { fetchedAt, file } = schedule.data;
  const day = todayISO(new Date(fetchedAt));
  const when = `${timeOf(fetchedAt)}${day === todayISO() ? '' : ` ngày ${dayMonth(day)}`}`;
  return file ? `Đọc từ file ${file} lúc ${when}` : `Cập nhật lúc ${when}`;
}

export const refreshButton = () => settings.sheetLink && h('button', {
  class: 'link', type: 'button', disabled: schedule.loading, onclick: () => refreshSchedule(),
}, schedule.loading ? 'Đang tải…' : 'Cập nhật');

/** `start(date, shift)` tạo báo cáo mới từ một ca. */
export function schedulePanel(reports, start) {
  let pickedWeek = null; // ngày thứ hai của tuần đang xem; null = tuần này
  let pickedDay = null; // 0 = thứ hai; null = tự chọn

  const shiftRow = (date, shift) => {
    const report = reportOf(reports, date, shift);
    const locked = report ? '' : lockReason(date);
    const inside = [
      h('span', { class: 'hours' }, h('span', null, shift.start), h('span', null, shift.end)),
      h('span', { class: 'grow' },
        h('strong', null, schoolLabel(shift.school)),
        h('span', { class: 'sub' }, shift.teacher || 'Lịch chưa ghi tên GVNN'),
        h('span', { class: 'sub' }, `Lớp ${shift.classes.map((c) => c.name + (c.note ? ` (${c.note})` : '')).join(', ')}`)),
      h('span', { class: `status ${report ? (report.exportedAt && !report.editedAfterExport ? 'done' : '') : locked ? 'done' : 'new'}` },
        report ? statusText(report) : locked || 'Tạo báo cáo'),
      icon(locked ? 'lock' : 'next'),
    ];
    if (locked) return h('li', null, h('div', { class: 'report-row locked' }, inside));
    return h('li', null, report
      ? h('a', { class: 'report-row', href: `#/r/${report.id}` }, inside)
      : h('button', { class: 'report-row', type: 'button', onclick: () => start(date, shift) }, inside));
  };

  const weekView = (week, refresh) => {
    const today = todayISO();
    const { weeks } = schedule.data;
    const monday = week.monday ?? mondayOf(today);
    const mine = shiftsOf(week, me());
    const inWeek = mondayOf(today) === monday;
    const day = pickedDay ?? (inWeek ? dayIndex(today) : mine[0]?.day ?? 0);
    const date = dayInWeek(monday, day);
    const shifts = mine.filter((s) => s.day === day);
    const lastDay = Math.max(5, ...mine.map((s) => s.day), inWeek ? dayIndex(today) : 0);
    const wanted = mondayOf(dayIndex(today) === 6 ? dayInWeek(today, 1) : today);
    const notReleased = week.monday && week.monday < wanted && !weeks.some((w) => w.monday === wanted);

    return {
      title: date === today ? 'Lịch dạy hôm nay' : `Lịch dạy ${weekday(date).toLowerCase()}, ${dayMonth(date)}`,
      body: [
        notReleased && h('p', { class: 'sub' },
          `Chưa có lịch tuần ${dayMonth(wanted)} – ${dayMonth(dayInWeek(wanted, 5))}.${settings.sheetLink ? ' App sẽ tự lấy khi trung tâm phát hành.' : ''}`),
        weeks.length > 1 && stepper({
          unit: 'Tuần', label: weekLabel(week), index: weeks.indexOf(week), last: weeks.length - 1,
          go: (i) => {
            pickedWeek = weeks[i].title;
            pickedDay = null;
            refresh();
          },
        }),
        h('div', { class: 'days', role: 'group', 'aria-label': 'Chọn ngày' }, Array.from({ length: lastDay + 1 }, (_, i) => {
          const iso = dayInWeek(monday, i);
          const count = mine.filter((s) => s.day === i).length;
          return h('button', {
            class: `day ${iso === today ? 'today' : ''}`, type: 'button', 'aria-pressed': String(i === day),
            'aria-label': `${weekday(iso)} ${shortDay(iso)}, ${count} ca`,
            onclick: () => {
              pickedDay = i;
              refresh();
            },
          },
          h('span', null, i === 6 ? 'CN' : `T${i + 2}`),
          h('strong', null, String(Number(iso.slice(8)))),
          h('span', { class: 'dots', 'aria-hidden': 'true' }, Array.from({ length: count }, () => h('i'))));
        })),
        shifts.length
          ? h('ul', null, shifts.map((s) => shiftRow(date, s)))
          : h('p', { class: 'sub' }, mine.length
            ? `${date === today ? 'Hôm nay' : weekday(date)} không có ca dạy.`
            : `Không thấy ${settings.assistant} trong tuần này.`),
      ],
    };
  };

  const panel = live((refresh) => {
    const { data, error } = schedule;
    if (!data && !settings.sheetLink) {
      return h('section', { class: 'list' },
        h('h2', null, 'Lịch dạy'),
        h('p', { class: 'sub' }, 'Nối với Google Sheet lịch làm để tự điền trường, lớp, giáo viên và tính lương.'),
        h('a', { class: 'link', href: '#/settings' }, 'Nối lịch làm'));
    }
    let view = { title: 'Lịch dạy hôm nay', body: !error && h('p', { class: 'sub' }, 'Đang tải lịch…') };
    if (data && !settings.assistant) view.body = h('a', { class: 'link', href: '#/settings' }, 'Chọn tên của bạn trong lịch');
    else if (data) view = weekView(data.weeks.find((w) => w.title === pickedWeek) ?? currentWeek(data.weeks), refresh);

    return h('section', { class: 'list' },
      newsBlock(refresh),
      h('div', { class: 'list-head' }, h('h2', null, view.title), refreshButton()),
      error && h('p', { class: 'error', role: 'alert' }, error),
      view.body,
      data && h('p', { class: 'sub' }, updatedText()));
  });
  onScheduleChange(panel.refresh);
  return panel.el;
}
