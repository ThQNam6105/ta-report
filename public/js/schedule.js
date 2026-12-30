// Hiểu cấu trúc lịch dạy: ai đứng lớp nào, lúc nào, với giáo viên nước ngoài (GVNN) nào.
// Không đụng tới DOM hay mạng để chạy được cả trong trình duyệt lẫn trong test của Node.
//
// Mỗi tab là một tuần, mỗi trường là một khối:
//   <TÊN TRƯỜNG>
//   M | Time          | MON | TUE PK2 | ...  hàng thứ trong tuần, có thể kèm phòng
//     | T.A           | tên trợ giảng        mở đầu một buổi
//     | 07:15 - 08:00 | 6.7 - PK2 | ...      các tiết
//     | GVBN          | MR. ...              tên GVNN, kết thúc buổi; rồi lặp lại cho buổi chiều

import { shortDay, todayISO, weekday } from './text.js';

export const DAY_NAMES = ['Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy', 'Chủ nhật'];

/* ---------- Chữ tiếng Việt ---------- */

const tidy = (s) => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
const plain = (s) => tidy(s).normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toUpperCase();
const titleCase = (s) => tidy(s).toLowerCase().replace(/(^|[\s.(-])(\p{L})/gu, (_, before, ch) => before + ch.toUpperCase());

/** "THUỶ" và "THỦY" là một: tách dấu thanh ra cuối từ rồi mới so sánh. */
const TONES = /[\u0300\u0301\u0303\u0309\u0323]/g;
export const nameKey = (s) => tidy(s).toUpperCase().split(' ').map((word) => {
  const parts = word.normalize('NFD');
  return parts.replace(TONES, '').normalize('NFC') + (parts.match(TONES)?.[0] ?? '');
}).join(' ');

/* ---------- Ngày tháng, dạng "2026-12-28" ---------- */

const toDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export function dayInWeek(monday, index) {
  const date = toDate(monday);
  date.setDate(date.getDate() + index);
  return todayISO(date);
}

/** 0 = thứ hai … 6 = chủ nhật. */
export const dayIndex = (iso) => (toDate(iso).getDay() + 6) % 7;
export const mondayOf = (iso) => dayInWeek(iso, -dayIndex(iso));
export const dayMonth = (iso) => shortDay(iso).slice(0, 5);

/** Tên tab như "LỊCH WEEK 18 (28/12 - 02/01)"; trong file Excel dấu "/" bị bỏ thành "(2812 - 0201)". */
export function weekInfo(title, today = todayISO()) {
  const no = /(?:WEEK|TUAN)\s*(\d+)/.exec(plain(title));
  const range = /(\d{1,2})\/(\d{1,2})\s*[-–]\s*\d{1,2}\/\d{1,2}/.exec(title) ?? /(\d\d)(\d\d)\s*[-–]\s*\d{4}/.exec(title);
  let monday = null;
  if (range) {
    // Tên tab không ghi năm: lấy năm mà ngày đầu rơi đúng thứ hai, không có thì theo năm học hiện tại.
    const [, day, month] = range.map(Number);
    const now = toDate(today);
    const year = now.getFullYear() - (now.getMonth() < 7 ? 1 : 0) + (month < 8 ? 1 : 0);
    const first = [year, year - 1, year + 1].map((y) => new Date(y, month - 1, day)).find((d) => d.getDay() === 1);
    monday = mondayOf(todayISO(first ?? new Date(year, month - 1, day)));
  }
  return { no: no ? Number(no[1]) : null, monday };
}

/** "Tuần 18 (28/12 – 02/01)" */
export function weekLabel(week, { short = false } = {}) {
  const name = week.no === null ? week.title : `Tuần ${week.no}`;
  return short || !week.monday ? name : `${name} (${dayMonth(week.monday)} – ${dayMonth(dayInWeek(week.monday, 5))})`;
}

/* ---------- Tên trường ---------- */

// Sheet ghi tên trường không dấu. Danh sách tên thường gặp giúp thêm dấu; thiếu tên nào thì
// người dùng sửa một lần trong báo cáo và app sẽ nhớ.
const ACCENTED = new Map(`An Dương Vương|Bà Triệu|Bạch Đằng|Cao Bá Quát|Chu Văn An|Đinh Bộ Lĩnh|Đinh Tiên Hoàng
Hai Bà Trưng|Hà Huy Giáp|Hà Huy Tập|Hoàng Diệu|Hoàng Hoa Thám|Hoàng Văn Thụ|Hồng Bàng|Huỳnh Khương Ninh
Huỳnh Thúc Kháng|Kim Đồng|Lạc Long Quân|Lê Hồng Phong|Lê Lai|Lê Lợi|Lê Quý Đôn|Lê Văn Tám|Lương Thế Vinh
Lý Thường Kiệt|Lý Tự Trọng|Mạc Đĩnh Chi|Ngô Quyền|Ngô Tất Tố|Nguyễn An Khương|Nguyễn Ảnh Thủ|Nguyễn Bỉnh Khiêm
Nguyễn Du|Nguyễn Đình Chiểu|Nguyễn Gia Thiều|Nguyễn Hiền|Nguyễn Huệ|Nguyễn Hữu Cảnh|Nguyễn Khuyến
Nguyễn Thái Bình|Nguyễn Thái Học|Nguyễn Thị Định|Nguyễn Thị Minh Khai|Nguyễn Trãi|Nguyễn Tri Phương
Nguyễn Trường Tộ|Nguyễn Văn Trỗi|Nguyễn Vĩnh Nghiệp|Phan Bội Châu|Phan Chu Trinh|Phan Đình Phùng|Phan Văn Khải
Phan Văn Trị|Phạm Ngũ Lão|Quang Trung|Tô Ngọc Vân|Tô Vĩnh Diện|Thuận Kiều|Trần Đại Nghĩa|Trần Hưng Đạo|Trần Phú
Trần Quang Khải|Trần Quốc Toản|Trần Văn Ơn|Trương Định|Võ Thị Sáu|Võ Trường Toản|Võ Văn Tần`
  .split(/[|\n]/).map((n) => [plain(n), n.trim()]));

const LEVELS = [[/ SECONDARY SCHOOL.*/, 'THCS'], [/ PRIMARY SCHOOL.*/, 'Tiểu học'], [/ HIGH SCHOOL.*/, 'THPT'], [/ SCHOOL.*/, 'Trường']];

/** Khóa của trường: "NGUYEN DU SECONDARY SCHOOL", bỏ phần chữ thừa phía sau. */
const schoolKey = (cell) => plain(cell).replace(/\bSCHOOL\b.*/, 'SCHOOL');

export function schoolName(key) {
  const level = LEVELS.find(([pattern]) => pattern.test(key));
  if (!level) return titleCase(key);
  const bare = key.replace(level[0], '');
  return `${level[1]} ${ACCENTED.get(bare) ?? titleCase(bare)}`;
}

/* ---------- Các ô trong lịch ---------- */

const TIME_RANGE = /(\d{1,2})[:h](\d\d)\s*[-–]\s*(\d{1,2})[:h](\d\d)/;
// Trường học từ 7:00 đến khoảng 17:30, nên giờ nhỏ hơn 7 luôn là buổi chiều.
const minutes = (hour, minute) => (Number(hour) < 7 ? Number(hour) + 12 : Number(hour)) * 60 + Number(minute);
export const clock = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;

function headerDay(cell) {
  const text = plain(cell);
  const vn = /^(?:THU|T)\s*([2-7])\b/.exec(text);
  if (vn) return Number(vn[1]) - 2;
  if (/^(CN|CHU NHAT)/.test(text)) return 6;
  return ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].indexOf(text.slice(0, 3));
}

/** Mã lớp trong một ô. Bỏ phần trong ngoặc và số phòng ("P 5.7") vì đó không phải lớp. */
function classCodes(text) {
  const bare = tidy(text).replace(/\(.*?\)/g, ' ').replace(/(?<!\p{L})P\.?\s*\d+[./]\d+/giu, ' ');
  return [...bare.matchAll(/(?<![\d:])([1-9])[./](\d{1,2})(?!\d)/g)].map((m) => ({ raw: m[0], code: `${m[1]}.${Number(m[2])}` }));
}

const FOREIGN = /\bM(?:RS?|S|ISS)\b\.?\s*\p{L}[\p{L} ]*/iu; // "MR. TEO"
const outsideParens = (text) => tidy(text).replace(/\(.*?(\)|$)/g, ' ');

/** Lớp như ghi trong báo cáo: "6.13 - 6.14 - PK1" → tên "6.13 + 6.14", ghi chú "PK1". */
export function classLabel(text) {
  const codes = classCodes(text);
  let note = tidy(text);
  for (const { raw } of codes) note = note.replace(raw, ' ');
  const foreign = FOREIGN.exec(outsideParens(note));
  if (foreign) note = note.replace(tidy(foreign[0]), ' ');
  note = tidy(note.replace(/[()]/g, ' ')).replace(/^[\s+–-]+|[\s+–-]+$/g, '').replace(/(\s*[+-]\s*){2,}/g, ' - ');
  return { name: codes.map((c) => c.code).join(' + '), note };
}

const NOT_A_NAME = /^(OFF|STEM|NGHI|COVER|TA|T\.A|.*HOC LUC.*)$/;

/**
 * Tách ô tên thành từng người, kèm điều kiện nếu có:
 * "3.1 3.6 BÌNH AN" chỉ dạy lớp 3.1 và 3.6; "7:00 A ⏎ 9:15 B" đổi người từ 9:15.
 */
export function parseNames(text, splitName = (name) => [name]) {
  const out = [];
  let rule = null;
  let used = false;
  const fresh = () => {
    if (used || !rule) {
      rule = { codes: [], from: null, to: null };
      used = false;
    }
    return rule;
  };
  const tokens = /(\d{1,2}:\d\d)\s*[-–]\s*(\d{1,2}:\d\d)|(\d{1,2}:\d\d)|(?<!\d)([1-9])[./](\d{1,2})(?!\d)|((?:(?!\d{1,2}[:./]\d).)+)/g;
  for (const line of String(text ?? '').split('\n')) {
    if (used) {
      rule = null;
      used = false;
    }
    const lineStart = out.length;
    for (const m of line.matchAll(tokens)) {
      if (m[1]) Object.assign(fresh(), { from: minutes(...m[1].split(':')), to: minutes(...m[2].split(':')) });
      else if (m[3]) fresh().from = minutes(...m[3].split(':'));
      else if (m[4]) fresh().codes.push(`${m[4]}.${Number(m[5])}`);
      else {
        for (const raw of m[6].split(/ {2,}|[/+&,;]/)) {
          const name = tidy(raw).replace(/^[-–:.\s]+|[-–:\s]+$/g, '').replace(/\s+cover$/i, '');
          if (!name || NOT_A_NAME.test(plain(name))) continue;
          for (const n of splitName(name)) {
            out.push({ name: n, key: nameKey(n), rule });
            used = true;
          }
        }
      }
    }
    // Trường hợp viết ngược "BÌNH AN 3.1": lớp đứng sau tên trên cùng dòng.
    if (!used && rule && out.length > lineStart) {
      for (const s of out.slice(lineStart)) s.rule ??= rule;
      rule = null;
    }
  }
  // "7:00 A ⏎ 9:15 B": A dạy đến khi B bắt đầu.
  out.forEach((s, i) => {
    if (s.rule && s.rule.from !== null && s.rule.to === null) {
      s.rule.to = out.slice(i + 1).find((n) => n.rule?.from > s.rule.from)?.rule.from ?? Infinity;
    }
  });
  return out;
}

const fits = (rule, lesson) =>
  (rule.codes.length ? rule.codes.some((c) => lesson.codes.includes(c)) : lesson.start >= rule.from && lesson.start < rule.to);

/* ---------- Đọc các bảng trong một tab ---------- */

/** Mỗi khối = một trường, một buổi: { school, cols: [{ col, day, room, names, foreign, slots }] } */
function readBlocks({ cells, merges, maxRow, maxCol }) {
  const down = new Map();
  const across = new Map();
  for (const { from, to } of merges) {
    const text = cells.get(`${from.row},${from.col}`);
    if (!text) continue;
    for (let r = from.row + 1; r <= to.row; r++) down.set(`${r},${from.col}`, text);
    for (let c = from.col + 1; c <= to.col; c++) across.set(`${from.row},${c}`, text);
  }
  const at = (row, col) => cells.get(`${row},${col}`) ?? across.get(`${row},${col}`) ?? '';

  const blocks = [];
  let school = '';
  let days = [];
  let block = null;
  for (let r = 1; r <= maxRow; r++) {
    const first = plain(cells.get(`${r},1`));
    if (/\bSCHOOL\b/.test(first)) {
      school = schoolKey(first);
      days = [];
      block = null;
    }
    const second = tidy(cells.get(`${r},2`));
    const label = plain(second).replace(/[.\s]/g, '');
    const time = TIME_RANGE.exec(second);
    if (label === 'TIME') {
      block = null;
      days = [];
      for (let c = 3; c <= maxCol; c++) {
        const day = headerDay(at(r, c));
        days[c] = { day, room: day < 0 ? '' : tidy(tidy(at(r, c)).slice(3)) };
      }
    } else if (label === 'TA') {
      block = { school, cols: [] };
      for (let c = 3; c <= maxCol; c++) block.cols.push({ col: c, day: -1, room: '', ...days[c], names: at(r, c), foreign: '', slots: [] });
      blocks.push(block);
    } else if (/^GV[BN]N/.test(label)) {
      if (block) for (const col of block.cols) col.foreign = at(r, col.col);
      block = null;
    } else if (time && block) {
      for (const col of block.cols) {
        const own = cells.get(`${r},${col.col}`);
        const text = own ?? down.get(`${r},${col.col}`);
        if (!text) continue;
        col.slots.push({
          start: minutes(time[1], time[2]), end: minutes(time[3], time[4]),
          text, merged: own === undefined, codes: classCodes(text).map((c) => c.code),
        });
      }
    }
  }
  for (const b of blocks) for (const col of b.cols) placeForeign(col);
  return blocks;
}

/**
 * Gắn GVNN (chữ gốc trong sheet) cho từng tiết của một cột. Thứ tự ưu tiên:
 *   1. ghi ngay trong ô lớp: "1.2 - MR. TEO"
 *   2. tên nằm giữa cột: là người dạy các tiết phía trên nó
 *   3. hàng GVBN: người dạy các tiết còn lại, có thể kèm lớp "5.14 MR. TEO ⏎ MS. HOA"
 */
function placeForeign({ slots, foreign }) {
  let waiting = [];
  let lead = '';
  for (const slot of slots) {
    const named = FOREIGN.exec(outsideParens(slot.text));
    if (slot.codes.length) {
      if (named) slot.foreign = [tidy(named[0])];
      else waiting.push(slot);
    } else if (named && /^M/i.test(tidy(slot.text))) {
      if (!waiting.length) lead = slot.text;
      for (const s of waiting) s.foreign = foreignIn(slot.text, s);
      waiting = [];
    }
  }
  for (const s of waiting) s.foreign = foreignIn(tidy(foreign) ? foreign : lead, s);
}

function foreignIn(text, lesson) {
  const people = parseNames(text.replace(/\(.*?(\)|\n|$)/g, ' ')).filter((p) => !/^M(RS?|S|ISS)\.?$/.test(plain(p.name)));
  const own = people.filter((p) => p.rule && fits(p.rule, lesson));
  return (own.length ? own : people.filter((p) => !p.rule)).map((p) => p.name);
}

/* ---------- Tên GVNN ---------- */

const splitTitle = (raw) => {
  const m = /^(mrs?|ms|miss)\b\.?\s*(.*)$/iu.exec(tidy(raw));
  return m ? { title: titleCase(m[1]), name: m[2] } : { title: '', name: tidy(raw) };
};

const sorted = (s) => [...s].sort().join('');

/** Gõ nhầm: đảo chữ, hoặc thiếu/thừa đúng một chữ. Khác hẳn một chữ thì coi là người khác ("MARTIN" và "MARTIS"). */
function isTypo(a, b) {
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  if (a.length === b.length) return a !== b && a[0] === b[0] && sorted(a) === sorted(b);
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  return [...long].some((_, i) => long.slice(0, i) + long.slice(i + 1) === short);
}

/**
 * Hàm viết lại tên GVNN cho đúng. Danh xưng lấy theo cách ghi nhiều nhất trong cả file,
 * lỗi gõ được sửa theo tab danh sách GVNN (cột tên gọi và cột tên đầy đủ).
 */
function foreignFixer(sheets, blocks) {
  const roster = new Set();
  const votes = new Map(); // tên -> { Mr: 99, Ms: 1 }
  const vote = (raw) => {
    const { title, name } = splitTitle(raw);
    const key = plain(name);
    if (!key) return;
    const entry = votes.get(key) ?? {};
    if (title) entry[title] = (entry[title] ?? 0) + 1;
    votes.set(key, entry);
  };
  for (const sheet of sheets) {
    if ([...sheet.cells.values()].some((t) => plain(t) === 'TIME')) continue;
    for (const [at, text] of sheet.cells) {
      if (!FOREIGN.test(text) || splitTitle(text).title === '') continue;
      const [row, col] = at.split(',').map(Number);
      vote(text);
      roster.add(plain(splitTitle(text).name));
      const full = plain(sheet.cells.get(`${row},${col + 1}`));
      if (full) roster.add(full);
    }
  }
  for (const b of blocks) for (const c of b.cols) for (const s of c.slots) s.foreign?.forEach(vote);

  return (raw) => {
    const written = splitTitle(raw);
    let key = plain(written.name);
    if (!roster.has(key)) key = [...roster].find((known) => isTypo(key, known)) ?? key;
    const known = { ...votes.get(plain(written.name)) };
    for (const [title, n] of Object.entries(votes.get(key) ?? {})) known[title] = (known[title] ?? 0) + n;
    const title = Object.entries(known).sort((a, b) => b[1] - a[1])[0]?.[0] ?? written.title;
    return `${title ? `${title}. ` : ''}${titleCase(key === plain(written.name) ? written.name : key)}`;
  };
}

/* ---------- Cả file ---------- */

/**
 * Các tab đã đọc -> { weeks: [{ title, no, monday, hidden, shifts }], people: Map(khóa -> tên) }.
 * Mỗi ca: { school, day, date, room, col, team, namesText, handover, skipped, lessons }.
 * Mỗi tiết: { start, end, text, codes, merged, grade, who, teacher, foreign, foreignText, foreignFrom }
 *   who = khóa của các trợ giảng đứng lớp; teacher = giáo viên của trường kèm thay trợ giảng.
 */
export function readSchedule(sheets, today = todayISO()) {
  const tabs = sheets.map((s) => ({ title: tidy(s.title), hidden: s.hidden, blocks: readBlocks(s) })).filter((t) => t.blocks.length);
  const isWeek = (t) => /WEEK|TUAN/.test(plain(t.title));
  const weeks = tabs.some(isWeek) ? tabs.filter(isWeek) : tabs;
  const master = tabs.filter((t) => !weeks.includes(t)); // "LỊCH TỔNG": không có tên trợ giảng, chỉ dùng để tra GVNN
  const fixForeign = foreignFixer(sheets, tabs.flatMap((t) => t.blocks));

  const usual = new Map(); // "trường|thứ|lớp" -> GVNN theo lịch tổng
  for (const b of master.flatMap((t) => t.blocks)) for (const c of b.cols) for (const s of c.slots) {
    if (s.foreign?.length) for (const code of s.codes) usual.set(`${b.school}|${c.day}|${code}`, s.foreign);
  }

  // Lượt 1: gom mọi tên để biết "LÊ BÌNH AN CHI LAN" thật ra là hai người.
  const seen = new Map();
  for (const w of weeks) for (const b of w.blocks) for (const c of b.cols) {
    for (const s of parseNames(c.names)) if (!seen.has(s.key)) seen.set(s.key, s.name);
  }
  const splitWords = (words, whole) => {
    if (!words.length) return [];
    for (let i = whole ? words.length - 1 : words.length; i > 0; i--) {
      const head = words.slice(0, i).join(' ');
      if (!seen.has(nameKey(head))) continue;
      const rest = splitWords(words.slice(i), false);
      if (rest) return [head, ...rest];
    }
    return null;
  };
  const splitName = (name) => splitWords(name.split(' '), true) ?? [name];
  const people = new Map();
  for (const [key, name] of seen) if (splitName(name).length === 1) people.set(key, titleCase(name));
  const assistants = [...people.keys()].filter((k) => !/^M[RS]\b/.test(k)).sort((a, b) => b.length - a.length);
  const nameInside = (text) => {
    const padded = ` ${nameKey(tidy(text).replace(/\(.*?\)/g, ' ').replace(/[-–+,]/g, ' '))} `;
    return assistants.find((k) => padded.includes(` ${k} `));
  };

  // Lượt 2: xác định người dạy cho từng tiết.
  const readShift = (monday, school, col) => {
    let team = parseNames(col.names, splitName);
    let switched = null;
    const shift = {
      school, day: col.day, date: monday && col.day >= 0 ? dayInWeek(monday, col.day) : null, room: col.room, col: col.col,
      namesText: tidy(col.names), team, lessons: [], skipped: [], handover: null,
    };
    for (const slot of col.slots) {
      const other = nameInside(slot.text); // tên ghi ngay giữa cột: từ đây trở xuống là người này
      if (other && other !== switched) {
        switched = other;
        shift.handover = { from: slot.start, name: people.get(other) };
        team = [{ key: other, name: people.get(other), rule: null }];
      }
      if (!slot.codes.length) {
        if (!other && !/^M[RS]\b|HOC LUC/.test(plain(slot.text))) shift.skipped.push(tidy(slot.text));
        continue;
      }
      const named = team.filter((t) => t.rule && fits(t.rule, slot));
      const who = named.length ? named : team.filter((t) => !t.rule);
      const written = slot.foreign?.length ? slot.foreign : null;
      const foreign = written ?? slot.codes.map((c) => usual.get(`${school}|${col.day}|${c}`)).find(Boolean) ?? [];
      shift.lessons.push({
        ...slot,
        text: tidy(slot.text),
        grade: Number(slot.codes[0][0]),
        who: [...new Set(who.map((t) => t.key))],
        teacher: named.length ? null : /\(\s*(M[rs]s?\b[^)]*)\)/i.exec(tidy(slot.text))?.[1] ?? null,
        foreign: [...new Set(foreign.map(fixForeign))].join(', '),
        foreignText: foreign.join(', '),
        foreignFrom: written ? 'week' : 'master',
      });
    }
    // "3.4 (Ms. Na XM)" xen giữa các lớp khác: giáo viên trường kèm lớp đó, không phải trợ giảng.
    // Nhưng nếu cả cột đều ghi như vậy mà vẫn có tên trợ giảng thì trợ giảng vào dạy thay, vẫn tính.
    if (shift.lessons.every((l) => l.teacher)) for (const l of shift.lessons) l.teacher = null;
    return team.length || shift.handover ? shift : null;
  };

  const out = weeks.map((w) => {
    const info = weekInfo(w.title, today);
    return {
      title: w.title, hidden: w.hidden, ...info,
      shifts: w.blocks.flatMap((b) => b.cols.map((c) => readShift(info.monday, b.school, c))).filter(Boolean),
    };
  });
  out.sort((a, b) => (a.monday && b.monday ? a.monday.localeCompare(b.monday) : (a.no ?? 1e9) - (b.no ?? 1e9)));
  return { weeks: out, people };
}

/* ---------- Ca dạy của một người ---------- */

/** Ca dạy để làm báo cáo: gộp các tiết liền nhau của cùng một lớp. */
export function shiftsOf(week, person) {
  const shifts = [];
  for (const shift of week.shifts) {
    const lessons = shift.lessons.filter((l) => l.who.includes(person) && !l.teacher);
    if (!lessons.length || shift.day < 0) continue;
    const classes = new Map();
    for (const l of lessons) {
      const { name, note } = classLabel(l.text);
      if (!classes.has(name)) classes.set(name, { name, note: note || shift.room, foreign: l.foreign });
    }
    const named = lessons.filter((l) => l.foreign);
    shifts.push({
      school: shift.school, day: shift.day, start: clock(lessons[0].start), end: clock(lessons.at(-1).end),
      classes: [...classes.values()],
      teacher: [...new Set(named.map((l) => l.foreign))].join(', '),
      teacherText: [...new Set(named.map((l) => l.foreignText))].join(', '),
      teacherFrom: named.some((l) => l.foreignFrom === 'master') ? 'master' : 'week',
    });
  }
  return shifts.sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
}

/** Tuần nên mở sẵn: tuần này; chủ nhật thì ưu tiên tuần sau; chưa có thì tuần gần nhất. */
export function currentWeek(weeks, today = todayISO()) {
  const wanted = mondayOf(dayIndex(today) === 6 ? dayInWeek(today, 1) : today);
  const dated = weeks.filter((w) => w.monday);
  return dated.find((w) => w.monday === wanted)
    ?? dated.find((w) => w.monday === mondayOf(today))
    ?? dated.find((w) => w.monday > wanted)
    ?? dated.at(-1) ?? weeks.at(-1) ?? null;
}

/** Những gì vừa đổi trong lịch của một người, từ hôm nay trở đi: ["Đã có lịch tuần 19…", …] */
export function scheduleNews(before, after, person, today, label = schoolName) {
  const news = [];
  const classText = (s) => s.classes.map((c) => c.name).join(', ');
  for (const week of after.weeks) {
    if (!week.monday || dayInWeek(week.monday, 6) < today) continue;
    const old = before.weeks.find((w) => w.monday === week.monday);
    const now = shiftsOf(week, person);
    if (!old) {
      news.push(`Đã có lịch ${weekLabel(week).toLowerCase()}: ${now.length ? `bạn có ${now.length} ca` : 'bạn không có ca nào'}.`);
      continue;
    }
    const past = shiftsOf(old, person);
    const changes = [];
    const say = (s, text) => {
      const date = dayInWeek(week.monday, s.day);
      if (date >= today) changes.push([s.day, `${weekday(date)} ${dayMonth(date)}, ${label(s.school)}: ${text}.`]);
    };
    const left = [...past];
    const take = (match) => {
      const i = left.findIndex(match);
      return i < 0 ? null : left.splice(i, 1)[0];
    };
    const pairs = now.map((s) => [s, take((p) => p.day === s.day && p.school === s.school && p.start === s.start)]);
    for (const pair of pairs) {
      pair[1] ??= take((p) => p.day === pair[0].day && p.school === pair[0].school);
      const [s, p] = pair;
      if (!p) {
        say(s, `thêm ca ${s.start}, lớp ${classText(s)}${s.teacher ? `, ${s.teacher}` : ''}`);
        continue;
      }
      if (s.start !== p.start || s.end !== p.end) say(s, `đổi giờ ${p.start}–${p.end} thành ${s.start}–${s.end}`);
      if (classText(s) !== classText(p)) say(s, `đổi lớp ${classText(p)} thành ${classText(s)}`);
      if (s.teacher !== p.teacher) say(s, `GVNN ${p.teacher || 'chưa có tên'} đổi thành ${s.teacher || 'chưa có tên'}`);
    }
    for (const p of left) say(p, `bỏ ca ${p.start}, lớp ${classText(p)}`);
    news.push(...changes.sort((a, b) => a[0] - b[0]).map(([, text]) => text));
  }
  return news;
}
