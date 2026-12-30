import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMessage, findMissing, togglePhrase, weekday, shortDay, todayISO,
} from '../public/js/text.js';

const sample = () => ({
  date: '2026-12-12',
  school: 'THCS Nguyễn Du',
  teacher: 'Mr. John',
  teacherNote: 'Theo sát nội dung, tác phong lịch sự, nhiệt tình giảng dạy.',
  classes: [{
    id: 'a',
    name: '6.2',
    present: 43,
    total: 43,
    mood: 'Các bạn tích cực tham gia và xây dựng bài giảng cùng giáo viên.',
    equipment: 'ok',
    equipmentNote: '',
    photos: ['p1', 'p2'],
  }],
});

test('tin nhắn khớp mẫu báo cáo đang gửi trên Zalo', () => {
  assert.equal(buildMessage(sample()), [
    'Dạ em gửi báo cáo ngày 12/12/2026 (Thứ bảy)',
    'Trường: THCS Nguyễn Du',
    '',
    '+ GVNN: Mr. John',
    '',
    '1/ Lớp 6.2: 43/43',
    '- Nhận xét học sinh và không khí lớp học: Các bạn tích cực tham gia và xây dựng bài giảng cùng giáo viên.',
    '- Thiết bị dạy học: Ổn định',
    '',
    'Nhận xét GVNN:',
    '- Theo sát nội dung, tác phong lịch sự, nhiệt tình giảng dạy.',
  ].join('\n'));
});

test('nhiều lớp được đánh số, thiết bị hỏng ghi đúng ghi chú', () => {
  const r = sample();
  r.classes.push({ ...r.classes[0], id: 'b', name: '6.3', present: 40, total: 42, equipment: 'issue', equipmentNote: 'Loa rè' });
  const text = buildMessage(r);
  assert.match(text, /\n\n2\/ Lớp 6\.3: 40\/42\n/);
  assert.match(text, /- Thiết bị dạy học: Loa rè/);
});

test('ngày và thứ', () => {
  assert.equal(shortDay('2026-01-05'), '05/01/2026');
  assert.equal(weekday('2026-12-13'), 'Chủ nhật');
  assert.equal(weekday('2026-12-14'), 'Thứ hai');
  assert.equal(todayISO(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});

test('báo cáo đủ thì không còn mục thiếu', () => {
  assert.deepEqual(findMissing(sample()), []);
});

test('phát hiện mục thiếu và số học sinh vô lý', () => {
  const r = sample();
  r.classes[0].photos = ['p1'];
  r.classes[0].present = 44;
  const missing = findMissing(r);
  assert.deepEqual(missing.map((m) => m.text), ['Lớp 6.2: thiếu 1 ảnh', 'Lớp 6.2: số có mặt lớn hơn sĩ số']);
  assert.equal(missing[0].hard, false);
  assert.equal(missing[1].hard, true);
});

test('không có học sinh nào (0) vẫn là số hợp lệ', () => {
  const r = sample();
  r.classes[0].present = 0;
  assert.deepEqual(findMissing(r), []);
  assert.match(buildMessage(r), /Lớp 6\.2: 0\/43/);
});

test('bật rồi tắt câu mẫu trả về nội dung cũ', () => {
  const on = togglePhrase('Lớp ngoan.', 'Hăng hái phát biểu.');
  assert.equal(on, 'Lớp ngoan. Hăng hái phát biểu.');
  assert.equal(togglePhrase(on, 'Hăng hái phát biểu.'), 'Lớp ngoan.');
  assert.equal(togglePhrase('', 'A.'), 'A.');
});
