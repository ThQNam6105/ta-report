// Tên người trong tệp này là tên bịa. Không đưa lịch thật vào kho công khai.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classLabel, currentWeek, dayInWeek, mondayOf, nameKey, parseNames, readSchedule, scheduleNews, schoolName, shiftsOf, weekInfo, weekLabel,
} from '../public/js/schedule.js';
import { sheet } from './helpers.mjs';

const TODAY = '2026-12-30';
const DU = 'NGUYEN DU\nSECONDARY SCHOOL';
const XOM = 'XOM MOI\n PRIMARY SCHOOL ';

const week = (title, change = (rows) => rows) => sheet(title, change([
  [DU, '', 'Note'],
  ['M', 'Time', 'MON', 'TUE', 'TUE PK2', 'SAT', 'SAT'],
  ['', 'T.A', '', 'BÌNH AN\nCHI LAN', 'BÌNH AN HỒ', 'BÌNH AN', 'CHI LAN'],
  ['', '07:15 - 8:00 am', '', '6.7 - PK2', '8.12 - 8.13', '6.2', '9.1'],
  ['', '8:00 - 08:45 am', '', '6.7 - PK2', '8.12 - 8.13', '6.2', 'MR. TEO'],
  ['', '09:15 - 10:00 am', '', '6.8 - P 6.7', '', '', '9.2'],
  ['', 'GVBN', '', 'MR. HOA', 'MS. HOA (COVER)', 'MS. HOA\nMR. TEO', 'MS. HOA'],
  ['A', 'TA', 'BÌNH AN', '', '', 'off'],
  ['', '1:15- 2:00 pm', '7.1', '', '', '7.9'],
  ['', '2:00 - 02:45 pm', '7.2', '', '', ''],
  ['', 'GVBN', '7.1 MR. TEO\nMR. IVANOV'],
  [XOM],
  ['M', 'Time', 'WED', 'THU'],
  ['', 'TA', '3.2 BÌNH AN\n2.3 CHI LAN', 'CHI LAN'],
  ['', '7:45 - 8:20 am', '3.2', '1.2 - MR. TEO'],
  ['', '8:25 - 9:00 am', '2.3', '1.3 (Ms. Na XM)'],
  ['', '9:35 - 10:10 am', 'vào học lúc 9:40', '1.4'],
  ['', 'GVBN', 'MR.', 'MR. IVNAOV'],
]));

const MASTER = sheet('LỊCH TỔNG', [
  [XOM],
  ['M', 'Time', 'WED'],
  ['', 'TA'],
  ['', '7:45 - 8:20 am', '3.2'],
  ['', '8:25 - 9:00 am', '2.3'],
  ['', 'GVBN', 'MS. HOA'],
]);
const ROSTER = sheet('GVNN', [['No.', 'Foreign teacher', 'Full Name'], ['1', 'Ms.Hoa', 'Hoa Smith'], ['2', 'Mr Ivanov', '']], { hidden: true });

const W18 = 'LỊCH WEEK 18 (2812 - 0201)';
const book = readSchedule([ROSTER, week('LỊCH WEEK 17 (2112 - 2612)'), MASTER, week(W18)], TODAY);
const w18 = book.weeks.at(-1);
const of = (name, w = w18) => shiftsOf(w, nameKey(name));

test('chỉ lấy các tab tuần, xếp theo ngày; biết đủ tên người', () => {
  assert.deepEqual(book.weeks.map((w) => [w.no, w.monday]), [[17, '2026-12-21'], [18, '2026-12-28']]);
  assert.deepEqual([...book.people.values()].sort(), ['Bình An', 'Bình An Hồ', 'Chi Lan']);
});

test('ca của một người: giờ, lớp, phòng', () => {
  assert.deepEqual(of('bình an').map((s) => [s.day, schoolName(s.school), s.start, s.end, s.classes.map((c) => [c.name, c.note])]), [
    [0, 'THCS Nguyễn Du', '13:15', '14:45', [['7.1', ''], ['7.2', '']]],
    [1, 'THCS Nguyễn Du', '07:15', '10:00', [['6.7', 'PK2'], ['6.8', 'P 6.7']]],
    [2, 'Tiểu học Xom Moi', '07:45', '08:20', [['3.2', '']]],
    [5, 'THCS Nguyễn Du', '07:15', '08:45', [['6.2', '']]],
  ]);
  assert.deepEqual(of('BÌNH AN HỒ').map((s) => s.classes.map((c) => [c.name, c.note])), [[['8.12 + 8.13', 'PK2']]]);
  assert.equal(of('OFF').length, 0);
});

test('tên GVNN theo từng ca', () => {
  const teachers = (name) => of(name).map((s) => [s.day, s.teacher, s.teacherFrom]);
  assert.deepEqual(teachers('BÌNH AN'), [
    [0, 'Mr. Teo, Mr. Ivanov', 'week'], // "7.1 MR. TEO ⏎ MR. IVANOV": mỗi lớp một người
    [1, 'Ms. Hoa', 'week'], // sheet ghi nhầm "MR. HOA"
    [2, 'Ms. Hoa', 'master'], // tab tuần chỉ ghi "MR.", lấy theo lịch tổng
    [5, 'Ms. Hoa, Mr. Teo', 'week'],
  ]);
  const lessons = (day) => of('CHI LAN').find((s) => s.day === day).classes.map((c) => [c.name, c.foreign]);
  assert.deepEqual(lessons(5), [['9.1', 'Mr. Teo'], ['9.2', 'Ms. Hoa']]); // tên giữa cột là của lớp phía trên
  assert.deepEqual(lessons(3), [['1.2', 'Mr. Teo'], ['1.4', 'Mr. Ivanov']]); // ghi trong ô; gõ nhầm "IVNAOV"
  assert.equal(of('BÌNH AN')[1].teacherText, 'MR. HOA');
});

test('tên gần giống nhưng là người khác thì không sửa', () => {
  const rows = (rosterName, written) => readSchedule([
    sheet('GVNN', [['1', `Mr. ${rosterName}`]]),
    sheet('WEEK 1 (3108 - 0509)', [[DU], ['M', 'Time', 'MON'], ['', 'TA', 'BÌNH AN'], ['', '7:15 - 8:00', '6.1'], ['', 'GVBN', `MR. ${written}`]]),
  ], TODAY).weeks[0].shifts[0].lessons[0].foreign;
  assert.equal(rows('MARTIS', 'MARTIN'), 'Mr. Martin');
  assert.equal(rows('MARTIN', 'MARTN'), 'Mr. Martin');
  assert.equal(rows('TEO', 'TOE'), 'Mr. Toe');
});

test('ô trợ giảng: phân công theo lớp, theo giờ', () => {
  const read = (cell) => parseNames(cell).map((p) => [p.name, p.rule?.codes ?? [], p.rule?.from ?? null, p.rule?.to ?? null]);
  assert.deepEqual(read('3.1 3.6 Chi  Lan'), [['Chi', ['3.1', '3.6'], null, null], ['Lan', ['3.1', '3.6'], null, null]]);
  assert.deepEqual(read('CHI LAN 3.1'), [['CHI LAN', ['3.1'], null, null]]);
  assert.deepEqual(read('7:00 BÌNH AN\n9:15 CHI LAN'), [['BÌNH AN', [], 420, 555], ['CHI LAN', [], 555, Infinity]]);
  assert.deepEqual(read('off'), []);
});

test('ô lớp: lớp ghép, phòng, ghi chú', () => {
  const read = (cell) => Object.values(classLabel(cell));
  assert.deepEqual(read('6.13 - 6.14  - PK1'), ['6.13 + 6.14', 'PK1']);
  assert.deepEqual(read('7.10 - P 6.7'), ['7.10', 'P 6.7']);
  assert.deepEqual(read('7.13 + 7.14 (P 7.14)'), ['7.13 + 7.14', 'P 7.14']);
  assert.deepEqual(read('1.2 - MR. TEO'), ['1.2', '']);
  assert.deepEqual(read('SPEAKING TEST\n3.2'), ['3.2', 'SPEAKING TEST']);
});

test('tên trường: thêm dấu nếu biết, không thì viết hoa đầu từ', () => {
  assert.equal(schoolName('NGUYEN DU SECONDARY SCHOOL'), 'THCS Nguyễn Du');
  assert.equal(schoolName('XOM MOI PRIMARY SCHOOL'), 'Tiểu học Xom Moi');
});

test('tên tab: có hoặc không có dấu /, vắt qua năm mới', () => {
  assert.deepEqual(weekInfo('LỊCH WEEK 18 (28/12 - 02/01)', '2027-01-02'), { no: 18, monday: '2026-12-28' });
  assert.deepEqual(weekInfo('LỊCH WEEK 1 (3108 - 0509)', TODAY), { no: 1, monday: '2026-08-31' });
  assert.deepEqual(weekInfo('Lịch', TODAY), { no: null, monday: null });
  assert.equal(weekLabel(w18), 'Tuần 18 (28/12 – 02/01)');
  assert.equal(mondayOf('2027-01-03'), '2026-12-28');
  assert.equal(dayInWeek('2026-12-28', 5), '2027-01-02');
});

test('tuần mở sẵn: tuần này; chủ nhật là tuần sau nếu đã có', () => {
  const weeks = ['2026-12-21', '2026-12-28', '2027-01-04'].map((monday) => ({ monday }));
  const at = (today, list = weeks) => currentWeek(list, today)?.monday;
  assert.equal(at('2026-12-28'), '2026-12-28');
  assert.equal(at('2027-01-02'), '2026-12-28');
  assert.equal(at('2027-01-03'), '2027-01-04');
  assert.equal(at('2027-01-03', weeks.slice(0, 2)), '2026-12-28');
  assert.equal(at('2027-02-10'), '2027-01-04');
  assert.equal(at(TODAY, []), undefined);
});

test('báo khi có lịch tuần mới và khi ca của mình đổi', () => {
  const an = nameKey('BÌNH AN');
  const only17 = { weeks: book.weeks.slice(0, 1) };
  assert.deepEqual(scheduleNews(only17, book, an, '2026-12-26'), ['Đã có lịch tuần 18 (28/12 – 02/01): bạn có 4 ca.']);
  assert.deepEqual(scheduleNews(book, book, an, TODAY), []);

  const changed = readSchedule([ROSTER, MASTER, week(W18, (rows) => {
    rows[2][3] = 'CHI LAN'; // thứ ba đã qua: không báo
    rows[4][5] = '6.3';
    rows[6][5] = 'MR. TEO';
    rows[13][3] = 'BÌNH AN';
    rows[13][2] = '2.3 CHI LAN';
    return rows;
  })], TODAY);
  assert.deepEqual(scheduleNews(book, changed, an, TODAY), [
    'Thứ tư 30/12, Tiểu học Xom Moi: bỏ ca 07:45, lớp 3.2.',
    'Thứ năm 31/12, Tiểu học Xom Moi: thêm ca 07:45, lớp 1.2, 1.4, Mr. Teo, Mr. Ivanov.',
    'Thứ bảy 02/01, THCS Nguyễn Du: đổi lớp 6.2 thành 6.2, 6.3.',
    'Thứ bảy 02/01, THCS Nguyễn Du: GVNN Ms. Hoa, Mr. Teo đổi thành Mr. Teo.',
  ]);
});
