import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMessage, findMissing, isUntouched, lockReason, togglePhrase, weekday, shortDay, todayISO,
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
  r.classes.push({ ...r.classes[0], id: 'b', name: '6.3', present: 40, total: 42, absent: 'Lê An, Trần Bình', equipment: 'issue', equipmentNote: 'Loa rè' });
  const text = buildMessage(r);
  assert.match(text, /\n\n2\/ Lớp 6\.3: 40\/42\n- Vắng 2: Lê An, Trần Bình\n- Nhận xét/);
  assert.match(text, /- Thiết bị dạy học: Loa rè/);
});

test('ngày và thứ', () => {
  assert.equal(shortDay('2026-01-05'), '05/01/2026');
  assert.equal(weekday('2026-12-13'), 'Chủ nhật');
  assert.equal(weekday('2026-12-14'), 'Thứ hai');
  assert.equal(todayISO(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});

test('chỉ tạo được báo cáo trong đúng ngày dạy', () => {
  assert.equal(lockReason('2027-01-02', '2027-01-02'), '');
  assert.equal(lockReason('2027-01-01', '2027-01-02'), 'Đã quá hạn');
  assert.equal(lockReason('2026-12-31', '2027-01-01'), 'Đã quá hạn');
  assert.equal(lockReason('2027-01-04', '2027-01-02'), 'Chưa đến hạn');
  assert.equal(lockReason(todayISO()), '');
});

test('chỉ coi là chưa điền gì khi người dùng chưa sửa gì', () => {
  const label = 'THCS Nguyễn Du';
  const fresh = (more = {}, cls = {}) => ({
    date: '2026-12-31', shiftId: '2026-12-31|NGUYEN DU|07:15', school: label, teacher: 'Mr. John', sheetTeacher: 'Mr. John', teacherNote: '',
    createdAt: 1000, updatedAt: 90000, exportedAt: null, sheetClasses: [{ name: '6.2', total: 43 }], ...more,
    classes: [{
      name: '6.2', present: null, total: 43, totalUnknown: false, absent: '', mood: '', equipment: null, equipmentNote: '', photos: [], ...cls,
    }],
  });
  assert.equal(isUntouched(fresh(), label), true);
  const edits = [
    { teacher: 'Mr. Tom' }, { teacherNote: 'Tốt' }, { school: 'Khác' }, { exportedAt: 5 }, { date: '2027-01-07' }, { shiftId: undefined },
    { sheetClasses: [] }, // thêm lớp
  ];
  for (const more of edits) assert.equal(isUntouched(fresh(more), label), false, JSON.stringify(more));
  const classEdits = [
    { name: '6.3' }, { present: 0 }, { total: 42 }, { totalUnknown: true }, { absent: 'Lê An' }, { mood: 'Ngoan' }, { equipment: 'ok' },
    { equipmentNote: 'Loa rè' }, { photos: ['p1'] },
  ];
  for (const cls of classEdits) assert.equal(isUntouched(fresh({}, cls), label), false, JSON.stringify(cls));

  // Báo cáo tạo từ bản cũ: không biết sĩ số là app điền hay người dùng gõ, trừ khi chưa sửa lần nào.
  const old = { sheetClasses: undefined };
  assert.equal(isUntouched(fresh(old, { total: null }), label), true);
  assert.equal(isUntouched(fresh(old), label), false);
  assert.equal(isUntouched(fresh({ ...old, updatedAt: 1001 }), label), true);
});

test('báo cáo đủ thì không còn mục thiếu', () => {
  assert.deepEqual(findMissing(sample()), []);
});

test('phát hiện mục thiếu và số học sinh vô lý', () => {
  const r = sample();
  r.classes[0].photos = ['p1'];
  r.classes[0].present = 44;
  const missing = findMissing(r);
  assert.deepEqual(missing.map((m) => m.text), ['Lớp 6.2: thiếu 1 ảnh', 'Lớp 6.2: số hiện diện lớn hơn sĩ số']);
});

test('không nắm sĩ số thì chỉ ghi hiện diện, không đòi tên vắng', () => {
  const r = sample();
  Object.assign(r.classes[0], { present: 40, total: null });
  assert.deepEqual(findMissing(r).map((m) => m.text), ['Lớp 6.2: chưa có sĩ số']);
  r.classes[0].totalUnknown = true;
  assert.deepEqual(findMissing(r), []);
  assert.match(buildMessage(r), /\n1\/ Lớp 6\.2: hiện diện 40\n- Nhận xét/);

  Object.assign(r.classes[0], { total: 43, absent: 'Lê An' }); // số và tên còn sót từ lúc chọn "Có sĩ số"
  assert.deepEqual(findMissing(r), []);
  assert.match(buildMessage(r), /Lớp 6\.2: hiện diện 40\n- Nhận xét/);
  r.classes[0].present = null;
  assert.deepEqual(findMissing(r).map((m) => m.text), ['Lớp 6.2: chưa có số hiện diện']);
});

test('có bạn vắng thì phải ghi đủ tên', () => {
  const r = sample();
  const missing = (absent) => {
    Object.assign(r.classes[0], { present: 40, absent });
    return findMissing(r).map((m) => m.text);
  };
  assert.deepEqual(missing(undefined), ['Lớp 6.2: chưa ghi tên 3 bạn vắng']);
  assert.deepEqual(missing('Lê An\n , '), ['Lớp 6.2: chưa ghi tên 2 bạn vắng']);
  assert.deepEqual(missing('Lê An, Trần Bình, Đỗ Chi, Hồ Dũng'), ['Lớp 6.2: vắng 3 bạn nhưng ghi 4 tên']);
  assert.deepEqual(missing('1. Lê  An\n2) Trần Bình\n- Đỗ Chi'), []);
  assert.match(buildMessage(r), /Lớp 6\.2: 40\/43\n- Vắng 3: Lê An, Trần Bình, Đỗ Chi\n/);
  r.classes[0].present = 43; // đủ lớp thì tên ghi trước đó không vào báo cáo
  assert.doesNotMatch(buildMessage(r), /Vắng/);
});

test('mỗi mục bỏ trống đều bị báo thiếu', () => {
  const blank = { school: '', teacher: '', teacherNote: '' };
  for (const [key, value] of Object.entries(blank)) assert.equal(findMissing({ ...sample(), [key]: value }).length, 1, key);
  assert.equal(findMissing({ ...sample(), classes: [] }).length, 1);
  for (const [key, value] of Object.entries({ name: '', photos: [], present: null, total: null, mood: ' ', equipment: null })) {
    const r = sample();
    r.classes[0][key] = value;
    assert.equal(findMissing(r).length, 1, key);
  }
});

test('không có học sinh nào (0) vẫn là số hợp lệ', () => {
  const r = sample();
  Object.assign(r.classes[0], { present: 0, absent: Array.from({ length: 43 }, (_, i) => `Bạn ${i}`).join('\n') });
  assert.deepEqual(findMissing(r), []);
  assert.match(buildMessage(r), /Lớp 6\.2: 0\/43/);
});

test('bật rồi tắt câu mẫu trả về nội dung cũ', () => {
  const on = togglePhrase('Lớp ngoan.', 'Hăng hái phát biểu.');
  assert.equal(on, 'Lớp ngoan. Hăng hái phát biểu.');
  assert.equal(togglePhrase(on, 'Hăng hái phát biểu.'), 'Lớp ngoan.');
  assert.equal(togglePhrase('', 'A.'), 'A.');
});
