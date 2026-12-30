// Tên người và đơn giá trong tệp này là bịa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nameKey, readSchedule } from '../public/js/schedule.js';
import { lessonId, listMonths, monthOfWeek, payMonth, payWeek } from '../public/js/pay.js';
import { sheet } from './helpers.mjs';

const RATES = { base: 6000, high: 12000, primary: 30, secondary: 60, highSchools: ['XOM MOI PRIMARY SCHOOL'] };
const { weeks } = readSchedule([sheet('WEEK 18 (2812 - 0201)', [
  ['NGUYEN DU SECONDARY SCHOOL'],
  ['M', 'Time', 'MON', 'FRI'],
  ['', 'TA', 'BÌNH AN', '7:00 CHI LAN\n8:00 BÌNH AN'],
  ['', '7:15 - 8:00', '6.1', '6.3'],
  ['', '8:00 - 8:45', '6.1', '6.3'],
  ['', '8:45 - 9:30', '6.2 (Ms. Na ND)', ''],
  ['', 'GVBN', 'MR. TEO', 'MR. TEO'],
  ['XOM MOI PRIMARY SCHOOL'],
  ['M', 'Time', 'MON', 'SAT'],
  ['', 'TA', 'BÌNH AN', 'BÌNH AN\nCHI LAN'],
  ['', '8:15 - 8:50', '3.1', '3.2'],
  ['', '8:50 - 9:25', '', ''],
  ['', 'GVBN', 'MS. HOA', 'MS. HOA'],
], { merges: [[11, 4, 12, 4]] })], '2026-12-30');
const an = nameKey('BÌNH AN');
const none = new Set();

test('lương tuần: đơn giá theo trường, số phút theo cấp học, bỏ tiết giáo viên trường kèm', () => {
  const r = payWeek(weeks[0], an, RATES, none);
  // THCS: 3 tiết × 60 phút × 6.000; tiểu học: 3 tiết × 30 phút × 12.000
  assert.deepEqual([r.count, r.minutes, r.pay], [6, 270, 36000]);
  assert.deepEqual([...r.schools.values()].map((s) => [s.count, s.pay]), [[3, 18000], [3, 18000]]);
});

test('các lời nhắc cần xem lại', () => {
  const { notes } = payWeek(weeks[0], an, RATES, none);
  for (const part of ['giáo viên của trường kèm', 'nhiều người chung ca', 'theo khung giờ đó', 'ô gộp nhiều khung giờ', 'trùng giờ giữa']) {
    assert.ok(notes.some((n) => n.includes(part)), part);
  }
});

test('bỏ chọn một tiết, chọn lại tiết giáo viên trường kèm', () => {
  const shift = weeks[0].shifts[0];
  const flip = (i) => `${an}|${lessonId(weeks[0], shift, shift.lessons[i])}`;
  assert.equal(payWeek(weeks[0], an, RATES, new Set([flip(0)])).count, 5);
  assert.equal(payWeek(weeks[0], an, RATES, new Set([flip(2)])).count, 7);
  assert.equal(payWeek(weeks[0], nameKey('CHI LAN'), RATES, new Set([flip(0)])).count, 3);
});

test('tuần vắt qua hai tháng được tách đúng tháng', () => {
  const [dec, jan] = listMonths(weeks);
  assert.deepEqual([dec.name, dec.part, jan.name, jan.part],
    ['Tháng 12/2026', ['2026-12-28', '2026-12-31'], 'Tháng 1/2027', ['2027-01-01', '2027-01-02']]);
  assert.deepEqual([dec, jan].map((m) => payMonth(weeks, m.key, an, RATES, none).count), [3, 3]);
  assert.equal(monthOfWeek(weeks[0]), '2026-12');
});

test('chưa nhập đơn giá thì vẫn đếm tiết; không có đơn giá cao thì dùng đơn giá thường', () => {
  assert.deepEqual([payWeek(weeks[0], an, { ...RATES, base: null, high: null }, none)].map((r) => [r.count, r.pay]), [[6, 0]]);
  assert.equal(payWeek(weeks[0], an, { ...RATES, high: null }, none).pay, 27000);
});
