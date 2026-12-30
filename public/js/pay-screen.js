// Màn hình tính lương: tổng theo tuần hoặc tháng, chi tiết từng tiết, và đơn giá.

import { boardTop, h, live, stepper } from './ui.js';
import { settings, saveSettings } from './settings.js';
import { todayISO } from './text.js';
import { DAY_NAMES, clock, currentWeek, dayInWeek, dayMonth, weekLabel } from './schedule.js';
import { me, onScheduleChange, openScheduleFile, schedule, schoolLabel } from './schedule-store.js';
import { refreshButton, updatedText } from './schedule-panel.js';
import { counted, listMonths, monthOfWeek, payMonth, payWeek, weekInMonth } from './pay.js';

const money = (n) => `${Math.round(n).toLocaleString('vi-VN')} đ`;
const hours = (m) => `${Math.floor(m / 60)}h${String(Math.round(m % 60)).padStart(2, '0')}`;
const hoursLong = (m) => `${Math.floor(m / 60)} giờ${m % 60 ? ` ${Math.round(m % 60)} phút` : ''}`;
const hasRate = () => settings.pay.base !== null;
const amount = (n) => (hasRate() ? money(n) : '–');

const picked = { week: null, month: null }; // tên tab và "2026-12"; giữ nguyên khi rời màn hình rồi quay lại

export function filePicker(text) {
  return h('label', { class: 'btn outline file-btn' }, text, h('input', {
    type: 'file', class: 'file', accept: '.xlsx',
    onchange: (e) => {
      if (e.target.files[0]) openScheduleFile(e.target.files[0]);
      e.target.value = '';
    },
  }));
}

/** Gom mọi thứ cần để vẽ, tính lại mỗi lần vẽ vì lịch, đơn giá và các tiết được chọn đều có thể đổi. */
function compute() {
  const { weeks } = schedule.data;
  const person = me();
  const flips = new Set(settings.payFlips);
  const months = listMonths(weeks);
  const now = currentWeek(weeks);
  const week = weeks.find((w) => w.title === picked.week) ?? now;
  const thisMonth = months.find((m) => m.key === todayISO().slice(0, 7))?.key ?? monthOfWeek(now);
  const month = months.find((m) => m.key === picked.month) ?? months.find((m) => m.key === thisMonth) ?? months.at(-1);
  const byMonth = settings.payMode === 'month' && !!month;
  const ofWeek = (w) => payWeek(w, person, settings.pay, flips, { label: schoolLabel });
  const ofMonth = (m) => payMonth(weeks, m.key, person, settings.pay, flips, { label: schoolLabel });
  return {
    weeks, months, week, month, byMonth, person, flips, ofWeek, ofMonth, result: byMonth ? ofMonth(month) : ofWeek(week),
  };
}

const ready = () => schedule.data && settings.assistant;

/* ---------- Bảng đầu trang: tổng tiền và chọn kỳ ---------- */

function headerView(refreshAll) {
  if (!ready()) {
    return h('header', { class: 'board' }, boardTop('#/pay'),
      h('h1', null, 'Tính lương'),
      h('p', { class: 'board-date' }, 'Từ lịch dạy của trung tâm'));
  }
  const { weeks, months, week, month, byMonth, result } = compute();

  const setMode = (mode) => {
    if (mode === settings.payMode) return;
    // Đổi kiểu xem thì đứng yên tại khoảng thời gian đang xem.
    if (mode === 'month') picked.month = monthOfWeek(week);
    else if (!weekInMonth(week, month.key)) picked.week = weeks.find((w) => weekInMonth(w, month.key))?.title ?? null;
    settings.payMode = mode;
    saveSettings();
    refreshAll();
  };
  const modeButton = (mode, text) => h('button', {
    type: 'button', 'aria-pressed': String(byMonth === (mode === 'month')), disabled: mode === 'month' && !month, onclick: () => setMode(mode),
  }, text);

  const list = byMonth ? months : weeks;
  return h('header', { class: 'board pay-board' }, boardTop('#/pay'),
    h('h1', null, hasRate() ? money(result.pay) : `${result.count} tiết`),
    h('p', { class: 'board-date' }, result.count ? `${hasRate() ? `${result.count} tiết, ` : ''}${hoursLong(result.minutes)}`
      : `Không có tiết nào trong ${byMonth ? 'tháng' : 'tuần'} này`),
    h('div', { class: 'period' },
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Xem theo' }, modeButton('month', 'Tháng'), modeButton('week', 'Tuần')),
      stepper({
        unit: byMonth ? 'Tháng' : 'Tuần', label: byMonth ? month.name : weekLabel(week),
        index: list.indexOf(byMonth ? month : week), last: list.length - 1,
        go: (i) => {
          if (byMonth) picked.month = months[i].key;
          else picked.week = weeks[i].title;
          refreshAll();
        },
      })));
}

/* ---------- Nội dung ---------- */

function weekGrid({ week, person, flips, result }, refreshAll) {
  const days = [0, 1, 2, 3, 4, 5];
  if (result.shifts.some((s) => s.day === 6)) days.push(6);
  if (result.shifts.some((s) => s.day < 0)) days.push(-1);

  const toggle = (id) => {
    const key = `${person}|${id}`;
    settings.payFlips = flips.has(key) ? settings.payFlips.filter((k) => k !== key) : [...settings.payFlips, key];
    saveSettings();
    refreshAll();
    document.querySelector(`[data-lesson="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  };
  const lessonRow = (l) => {
    const on = counted(l, person, flips);
    return h('label', { class: `lesson ${on ? '' : 'off'}` },
      h('input', { type: 'checkbox', 'data-lesson': l.id, checked: on, onchange: () => toggle(l.id) }),
      h('span', null, h('span', { class: 'lesson-name' }, l.text), h('span', { class: 'sub' }, `${clock(l.start)}–${clock(l.end)}`)));
  };

  return h('section', { class: 'pay-week', style: `--days:${days.length}`, 'aria-label': 'Lịch trong tuần' }, days.map((d) => {
    const shifts = result.shifts.filter((s) => s.day === d);
    const date = week.monday && d >= 0 ? `, ${dayMonth(dayInWeek(week.monday, d))}` : '';
    return h('div', { class: `pay-day ${shifts.length ? '' : 'none'}` },
      h('h3', null, `${DAY_NAMES[d] ?? 'Không rõ ngày'}${date}`),
      h('span', { class: 'sub' }, shifts.length ? amount(shifts.reduce((t, s) => t + s.pay, 0)) : 'Không có tiết'),
      shifts.map((s) => h('div', { class: 'pay-shift' },
        h('h4', null, s.school ? schoolLabel(s.school) : 'Không rõ trường'),
        h('span', { class: 'sub' }, `${s.count} tiết, ${hours(s.minutes)}`, s.isHigh && h('span', { class: 'rate' }, 'giá cao')),
        s.lessons.map(lessonRow))));
  }));
}

function monthGrid({ month, result }, openWeek) {
  const names = DAY_NAMES.slice(0, result.shifts.some((s) => s.day === 6) ? 7 : 6);
  const cell = ({ week, result: r }, d) => {
    const date = dayInWeek(week.monday, d);
    const shifts = r.shifts.filter((s) => s.day === d);
    const when = h('span', { class: 'date' }, h('span', { class: 'wd' }, `${DAY_NAMES[d]}, `), dayMonth(date));
    if (!date.startsWith(month.key)) return h('div', { class: 'cell out' }, when);
    if (!shifts.length) return h('div', { class: 'cell' }, when);
    const sum = (k) => shifts.reduce((t, s) => t + s[k], 0);
    return h('button', { class: 'cell', type: 'button', onclick: () => openWeek(week) },
      when, h('strong', null, amount(sum('pay'))), h('span', null, `${sum('count')} tiết`));
  };
  return h('section', { class: 'month', style: `--days:${names.length}`, 'aria-label': 'Lịch trong tháng' },
    h('div', { class: 'month-head', 'aria-hidden': 'true' }, h('span', null, 'Tuần'), names.map((n) => h('span', null, n))),
    result.weeks.map((x) => h('div', { class: 'month-row' },
      h('div', { class: 'month-week' },
        h('button', { class: 'link', type: 'button', onclick: () => openWeek(x.week) }, weekLabel(x.week, { short: true })),
        h('span', { class: 'sub' }, amount(x.result.pay))),
      names.map((_, d) => cell(x, d)))));
}

const table = (title, head, rows, total) => h('section', { class: 'card' },
  h('h2', null, title),
  h('table', null,
    h('thead', null, h('tr', null, head.map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', null, rows.map(({ on, cells }) => h('tr', { class: on ? 'on' : null }, cells.map((c) => h('td', null, c))))),
    h('tfoot', null, h('tr', null, total.map((t) => h('td', null, t))))));

function schoolTable({ result }) {
  const rows = [...result.schools].sort((a, b) => b[1].pay - a[1].pay || b[1].count - a[1].count);
  return table('Theo trường', ['Trường', 'Tiết', 'Giờ', 'Tiền'], rows.map(([key, s]) => ({
    cells: [
      [key ? schoolLabel(key) : 'Không rõ trường', hasRate() && h('span', { class: 'sub' }, `${s.rate.toLocaleString('vi-VN')} đ/giờ`)],
      s.count, hours(s.minutes), amount(s.pay),
    ],
  })), ['Cộng', result.count, hours(result.minutes), amount(result.pay)]);
}

function periodTable({ byMonth, months, weeks, month, week, ofMonth, ofWeek }, open) {
  const rows = byMonth
    ? months.map((m) => ({ item: m, on: m === month, name: m.name, extra: m.part && 'chưa đủ tháng', r: ofMonth(m) }))
    : weeks.map((w) => ({ item: w, on: w === week, name: weekLabel(w, { short: true }), extra: w.monday && `từ ${dayMonth(w.monday)}`, r: ofWeek(w) }));
  const sum = (k) => rows.reduce((t, x) => t + x.r[k], 0);
  return table(byMonth ? 'Các tháng' : 'Các tuần', [byMonth ? 'Tháng' : 'Tuần', 'Tiết', 'Giờ', 'Tiền'], rows.map(({ item, on, name, extra, r }) => ({
    on,
    cells: [
      [h('button', { class: 'link', type: 'button', 'aria-current': on ? 'true' : null, onclick: () => open(item) }, name),
        extra && h('span', { class: 'sub' }, extra)],
      r.count, hours(r.minutes), amount(r.pay),
    ],
  })), ['Cộng', sum('count'), hours(sum('minutes')), amount(sum('pay'))]);
}

function bodyView(refreshAll) {
  const { data, error, loading } = schedule;
  const problem = error && h('p', { class: 'error gutter', role: 'alert' }, error);
  if (!data) {
    return h('div', { class: 'contents' }, problem, loading || settings.sheetLink
      ? !error && h('p', { class: 'empty' }, 'Đang tải lịch…')
      : h('section', {
        class: 'card stack',
        ondrop: (e) => {
          e.preventDefault();
          if (e.dataTransfer.files[0]) openScheduleFile(e.dataTransfer.files[0]);
        },
      },
      h('h2', null, 'Chưa có lịch để tính'),
      h('p', { class: 'sub' }, 'Nối Google Sheet để lịch tự cập nhật, hoặc mở file Excel lịch dạy có sẵn trên máy.'),
      h('div', { class: 'row wrap' }, h('a', { class: 'btn primary', href: '#/settings' }, 'Nối lịch làm'), filePicker('Mở file Excel'))));
  }
  if (!settings.assistant) {
    return h('div', { class: 'contents' }, problem, h('section', { class: 'card' },
      h('a', { class: 'link', href: '#/settings' }, 'Chọn tên của bạn trong lịch')));
  }

  const view = compute();
  const { byMonth, month, result } = view;
  const jump = (change) => {
    change();
    refreshAll();
    scrollTo(0, 0);
  };
  const openWeek = (w) => jump(() => {
    picked.week = w.title;
    settings.payMode = 'week';
    saveSettings();
  });
  const openMonth = (m) => jump(() => {
    picked.month = m.key;
  });

  return h('div', { class: 'contents' },
    problem,
    byMonth && month.part && h('p', { class: 'sub gutter' },
      `Lịch mới có từ ${dayMonth(month.part[0])} đến ${dayMonth(month.part[1])}, chưa đủ cả tháng.`),
    result.notes.length > 0 && h('section', { class: 'card alert' },
      h('h2', null, 'Nên xem lại'), h('ul', { class: 'notes' }, result.notes.map((n) => h('li', null, n)))),
    result.shifts.length > 0 && (byMonth ? monthGrid(view, openWeek) : weekGrid(view, refreshAll)),
    result.shifts.length > 0 && h('p', { class: 'sub gutter' }, byMonth
      ? 'Bấm vào một ngày để mở tuần đó và bỏ chọn tiết bạn không dạy.'
      : 'Hôm nào không dạy thì bỏ chọn tiết đó, tiền sẽ tính lại ngay.'),
    h('div', { class: 'cols' }, result.count > 0 && schoolTable(view), periodTable(view, byMonth ? openMonth : openWeek)),
    h('div', { class: 'gutter list-head' }, h('p', { class: 'sub' }, updatedText()), refreshButton()));
}

/* ---------- Đơn giá ---------- */

const NUMBERS = [
  ['base', 'Đơn giá thường (đ/giờ)', 1000], ['high', 'Đơn giá cao, nếu có (đ/giờ)', 1000],
  ['primary', 'Phút mỗi tiết, lớp 1–5', 1], ['secondary', 'Phút mỗi tiết, lớp 6–9', 1],
];

function ratesView(refreshAll) {
  if (!ready()) return h('div', { class: 'contents' });
  const { pay } = settings;
  const change = (patch) => {
    Object.assign(pay, patch);
    saveSettings();
    refreshAll();
  };
  const number = ([key, label, step]) => h('div', { class: 'field' },
    h('label', { for: `pay-${key}` }, label),
    h('input', {
      id: `pay-${key}`, type: 'number', inputmode: 'numeric', min: 0, step, value: pay[key] ?? '',
      onchange: (e) => {
        const value = e.target.value === '' ? null : Number(e.target.value);
        const optional = key === 'base' || key === 'high';
        if (value === null ? !optional : !(value >= 0)) e.target.value = pay[key] ?? '';
        else change({ [key]: value });
      },
    }));
  const schools = [...new Set([...schedule.data.weeks.flatMap((w) => w.shifts.map((s) => s.school)), ...pay.highSchools])]
    .filter(Boolean).sort((a, b) => schoolLabel(a).localeCompare(schoolLabel(b), 'vi'));

  return h('details', { class: 'card', open: !hasRate() },
    h('summary', null, hasRate() ? 'Đơn giá và số phút mỗi tiết' : 'Nhập đơn giá để tính tiền'),
    h('div', { class: 'rates' }, NUMBERS.map(number)),
    h('fieldset', null, h('legend', { class: 'label' }, 'Trường áp dụng đơn giá cao'),
      h('div', { class: 'checks' }, schools.map((key) => h('label', null,
        h('input', {
          type: 'checkbox', checked: pay.highSchools.includes(key),
          onchange: (e) => change({
            highSchools: e.target.checked ? [...pay.highSchools, key] : pay.highSchools.filter((k) => k !== key),
          }),
        }), schoolLabel(key))))),
    h('p', { class: 'sub' }, 'Đơn giá chỉ lưu trong trình duyệt này.'));
}

export function payScreen() {
  // Khối đơn giá đứng riêng: vẽ lại nó lúc đang gõ thì chữ vừa gõ sẽ mất.
  const refreshAll = () => {
    header.refresh();
    body.refresh();
  };
  const header = live(() => headerView(refreshAll));
  const body = live(() => bodyView(refreshAll));
  const rates = live(() => ratesView(refreshAll));
  const ratesFirst = !hasRate();
  let hadData = ready();
  onScheduleChange(() => {
    refreshAll();
    if (!hadData && ready()) rates.refresh();
    hadData = ready();
  });
  return ratesFirst ? [header.el, rates.el, body.el] : [header.el, body.el, rates.el];
}
