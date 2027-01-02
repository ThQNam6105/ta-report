import { ask, h, icon, live, mainNav, toast } from './ui.js';
import * as db from './db.js';
import { shrinkPhoto } from './photo.js';
import {
  settings, saveSettings, remember, recentSchools, recentTeachers, knownClasses, knownTotal,
} from './settings.js';
import {
  PHOTOS_PER_CLASS, absentCount, absentNames, countText, equipmentText, findMissing, hasCount,
  isUntouched, lockReason, missingInClass, shortDay, statusText, todayISO, togglePhrase, weekday,
} from './text.js';
import {
  SHARE_LIMIT, canCopyImages, copyPart, downloadFile, planParts, prepareImages, shareFiles,
} from './export.js';
import { nameKey } from './schedule.js';
import {
  me, onScheduleChange, openSchedule, schedule, schoolLabel, setAssistant, setSheetLink, watchSchedule,
} from './schedule-store.js';
import { schedulePanel, shiftId, shiftOf, shiftsFor, updatedText } from './schedule-panel.js';
import { filePicker, payScreen } from './pay-screen.js';

const KEEP_PHOTOS_DAYS = 30;
const app = document.getElementById('app');
const onPhone = matchMedia('(pointer: coarse)').matches;

/* ---------- Dữ liệu đang mở ---------- */

let current = null;
let dirty = false;
let saveTimer;

const blankClass = () => ({
  id: db.newId(), name: '', present: null, total: null, totalUnknown: false, absent: '', mood: '', equipment: null, equipmentNote: '', photos: [],
});

const blankReport = () => ({
  id: db.newId(), date: todayISO(), school: '', teacher: '', teacherNote: '', classes: [],
  createdAt: Date.now(), updatedAt: Date.now(), exportedAt: null, editedAfterExport: false, copied: [],
});

const isBlankClass = (c) =>
  !c.name.trim() && !c.photos.length && !hasCount(c.present) && !hasCount(c.total)
  && !c.mood.trim() && !c.equipment;

async function persist(report) {
  try {
    await db.putReport(report);
  } catch {
    toast('Chưa lưu được vào máy. Kiểm tra dung lượng trống của điện thoại.');
  }
}

function touch() {
  current.updatedAt = Date.now();
  if (current.exportedAt) current.editedAfterExport = true;
  dirty = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 300);
}

async function flush() {
  clearTimeout(saveTimer);
  if (!dirty || !current) return;
  dirty = false;
  await persist(current);
}

async function openReport(id) {
  if (current?.id !== id) {
    await flush();
    current = (await db.getReport(id)) ?? null;
  }
  return current;
}

const photoUrls = new Map();
async function photoUrl(id) {
  if (!photoUrls.has(id)) {
    const photo = await db.getPhoto(id);
    if (!photo) return null;
    photoUrls.set(id, URL.createObjectURL(photo.blob));
  }
  return photoUrls.get(id);
}

function dropPhotoUrls(ids) {
  for (const id of ids) {
    if (photoUrls.has(id)) URL.revokeObjectURL(photoUrls.get(id));
    photoUrls.delete(id);
  }
}

function photoImg(id, alt) {
  const img = h('img', { alt });
  photoUrl(id).then((url) => {
    if (url) img.src = url;
  });
  return img;
}

/* ---------- Điều hướng ---------- */

const trail = [];
const here = () => location.hash || '#/';

function go(hash, { replace = false } = {}) {
  if (replace) {
    trail.pop();
    location.replace(hash);
  } else {
    location.hash = hash;
  }
}

function goBack(parent) {
  if (trail.at(-2) === parent) history.back();
  else go(parent, { replace: true });
}

const topBar = (title, parent, action) =>
  h('header', { class: 'topbar' },
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Quay lại', onclick: () => goBack(parent) }, icon('back')),
    h('h1', null, title),
    action);

/* ---------- Thành phần dùng chung ---------- */

/** Hai cột trên màn hình rộng, một cột theo đúng thứ tự trên điện thoại. */
const columns = (left, right) =>
  h('div', { class: 'cols' }, h('div', { class: 'col' }, left), h('div', { class: 'col' }, right));

const section = (title, ...body) => h('section', { class: 'card' }, h('h2', null, title), body);

function chips(items, { isOn, pick, label }) {
  if (!items.length) return null;
  return h('div', { class: 'chips', role: 'group', 'aria-label': label },
    items.map((item) => h('button', {
      class: 'chip', type: 'button', 'aria-pressed': String(isOn(item)), onclick: () => pick(item),
    }, item)));
}

/**
 * Ô nhập tên kèm các lựa chọn đã dùng gần đây.
 * Ô nhập không bao giờ bị vẽ lại: nếu vẽ lại lúc rời ô thì cú chạm sang chỗ khác sẽ bị mất.
 */
function nameField({ id, label, placeholder, get, set, suggestions }) {
  const input = h('input', {
    id, type: 'text', autocomplete: 'off', placeholder, value: get(),
    oninput: () => {
      set(input.value, false);
      options.refresh();
    },
    onchange: () => set(input.value.trim(), true),
  });
  const options = live(() => {
    const value = get().trim();
    const items = suggestions();
    const nothingToPick = items.length === 1 && items[0] === value;
    return h('div', null, !nothingToPick && chips(items, {
      label: `${label} đã dùng`,
      isOn: (item) => item === value,
      pick: (item) => {
        set(item, true);
        sync();
      },
    }));
  });
  const sync = () => {
    input.value = get();
    options.refresh();
  };
  return { el: h('div', { class: 'field' }, h('label', { for: id }, label), input, options.el), sync };
}

/** Ô nhận xét kèm câu mẫu: chạm để thêm, chạm lại để bỏ. */
function phraseField({ kind, label, placeholder, get, set, glue = ' ' }) {
  const area = h('textarea', {
    rows: 2, 'aria-label': label, placeholder, value: get(),
    oninput: () => {
      set(area.value);
      sync();
    },
  });
  const options = live(() => h('div', null, chips(settings.phrases[kind], {
    label: 'Câu mẫu',
    isOn: (p) => get().includes(p),
    pick: (p) => {
      set(togglePhrase(get(), p, glue));
      area.value = get();
      sync();
    },
  })));
  const saver = live(() => {
    const text = get().trim();
    const isNew = text && !text.includes('\n') && !settings.phrases[kind].some((p) => text.includes(p));
    return h('div', null, isNew && h('button', {
      class: 'link', type: 'button',
      onclick: () => {
        settings.phrases[kind].push(text);
        saveSettings();
        sync();
        toast('Đã lưu thành câu mẫu.');
      },
    }, 'Lưu thành câu mẫu'));
  });
  const sync = () => {
    options.refresh();
    saver.refresh();
  };
  return h('div', { class: 'field' }, options.el, area, saver.el);
}

function missingList(items, reportId) {
  return h('ul', { class: 'missing' }, items.map((item) =>
    h('li', null, h('a', { href: item.classId ? `#/r/${reportId}/c/${item.classId}` : `#/r/${reportId}` }, item.text))));
}

/* ---------- Màn hình chính ---------- */

function reportRow(report) {
  const names = report.classes.map((c) => c.name.trim()).filter(Boolean).join(', ');
  return h('li', null, h('a', { class: 'report-row', href: `#/r/${report.id}` },
    h('span', { class: 'grow' },
      h('strong', null, report.school.trim() || 'Chưa có tên trường'),
      h('span', { class: 'sub' }, `${weekday(report.date)}, ${shortDay(report.date)}`),
      names && h('span', { class: 'sub' }, `Lớp ${names}`)),
    h('span', { class: `status ${report.exportedAt && !report.editedAfterExport ? 'done' : ''}` }, statusText(report)),
    icon('next')));
}

/** Báo cáo điền sẵn từ một ca dạy. `sheetTeacher` để biết tên GVNN là do lịch điền hay do người dùng sửa. */
function reportFromShift(date, shift) {
  const school = schoolLabel(shift.school);
  const classes = shift.classes.map((c) => ({ name: c.name, total: knownTotal(school, c.name) }));
  return {
    ...blankReport(),
    date,
    school,
    teacher: shift.teacher,
    sheetSchool: shift.school,
    sheetTeacher: shift.teacher,
    shiftId: shiftId(date, shift),
    sheetClasses: classes,
    classes: classes.map((c) => ({ ...blankClass(), ...c })),
  };
}

/** Ngày khác đã khóa, nên báo cáo chưa điền gì của ngày khác cũng không giữ lại. Trả về các báo cáo còn lại. */
async function dropUntouched(reports) {
  const gone = reports.filter((r) => lockReason(r.date) && isUntouched(r, schoolLabel(r.sheetSchool)));
  if (!gone.length) return reports;
  await Promise.all(gone.map((r) => db.deleteReport(r)));
  if (gone.some((r) => r.id === current?.id)) current = null;
  toast(`Đã xóa ${gone.length} báo cáo chưa điền gì của ngày khác.`);
  return reports.filter((r) => !gone.includes(r));
}

async function homeScreen() {
  await flush();
  const reports = (await dropUntouched(await db.listReports())).sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt);
  const drafts = reports.filter((r) => !r.exportedAt);
  const exported = reports.filter((r) => r.exportedAt);

  const createFrom = async (date, shift) => {
    const locked = lockReason(date); // trang có thể mở từ hôm trước
    if (locked) {
      toast(`${locked}. Chỉ tạo được báo cáo trong ngày dạy.`);
      return render();
    }
    await flush();
    current = reportFromShift(date, shift);
    await persist(current);
    go(`#/r/${current.id}`);
  };

  return [
    mainNav('#/'),
    h('h1', { class: 'unseen' }, 'Báo cáo'),
    schedulePanel(reports, createFrom),
    drafts.length > 0 && h('section', { class: 'list' }, h('h2', null, 'Đang soạn'), h('ul', null, drafts.map(reportRow))),
    exported.length > 0 && h('section', { class: 'list' }, h('h2', null, 'Đã xuất'), h('ul', null, exported.map(reportRow))),
    !reports.length && h('p', { class: 'empty' },
      'Chưa có báo cáo nào. Chạm vào ca dạy hôm nay để tạo; ca ngày khác thì khóa.'),
  ];
}

/* ---------- Soạn báo cáo ---------- */

async function reportScreen(id) {
  const report = await openReport(id);
  if (!report) return go('#/', { replace: true });
  if (report.classes.some(isBlankClass)) {
    report.classes = report.classes.filter((c) => !isBlankClass(c));
    touch();
  }

  const dayText = h('span', { class: 'sub' });
  const showDay = () => {
    dayText.textContent = `${weekday(report.date)}, ${shortDay(report.date)}`;
  };
  showDay();

  const teacher = nameField({
    id: 'teacher', label: 'Giáo viên nước ngoài', placeholder: 'VD: Mr. John',
    get: () => report.teacher,
    set: (v) => {
      report.teacher = v;
      touch();
      teacherHint.refresh();
    },
    suggestions: () => [...new Set([...shiftsFor(report).map((s) => s.teacher).filter(Boolean), ...recentTeachers()])].slice(0, 6),
  });

  /** Lấy tên GVNN từ ca dạy cùng ngày, cùng trường. Chỉ ghi đè tên do lịch điền, không đụng tên người dùng tự sửa. */
  const fillTeacher = () => {
    const name = shiftOf(report)?.teacher;
    const untouched = !report.teacher.trim() || report.teacher === report.sheetTeacher;
    if (name && !report.exportedAt && untouched && name !== report.teacher) {
      report.teacher = name;
      report.sheetTeacher = name;
      touch();
    }
    teacher.sync(); // tên gợi ý cũng theo ngày và trường
    teacherHint.refresh();
  };
  const teacherHint = live(() => {
    const shift = shiftOf(report);
    const name = shift?.teacher;
    if (!name) return h('div');
    if (report.teacher.trim() !== name) {
      return h('div', { class: 'hint' }, h('span', { class: 'sub' }, `Lịch ghi ${name}.`), h('button', {
        class: 'link', type: 'button',
        onclick: () => {
          report.teacher = name;
          report.sheetTeacher = name;
          touch();
          teacher.sync();
          teacherHint.refresh();
        },
      }, 'Dùng tên này'));
    }
    const fixed = nameKey(shift.teacherText) !== nameKey(name);
    return h('p', { class: 'sub hint' }, [
      shift.teacherFrom === 'master' ? 'Lịch tuần chưa ghi tên, lấy theo lịch tổng.' : `Theo lịch ca ${shift.start}–${shift.end}.`,
      fixed && `Lịch ghi “${shift.teacherText}”, app đã sửa lại.`,
    ].filter(Boolean).join(' '));
  });

  const school = nameField({
    id: 'school', label: 'Trường', placeholder: 'VD: THCS Nguyễn Du',
    get: () => report.school,
    set: (v, final) => {
      report.school = v;
      if (final) fillTeacher();
      const usual = settings.schools[v]?.teacher;
      if (final && usual && !report.teacher.trim()) {
        report.teacher = usual;
        teacher.sync();
      }
      touch();
    },
    suggestions: () => recentSchools().slice(0, 6),
  });

  const addClass = () => {
    const cls = blankClass();
    report.classes.push(cls);
    touch();
    go(`#/r/${id}/c/${cls.id}`);
  };

  const remove = async () => {
    const yes = await ask({
      title: 'Xóa báo cáo này?', body: 'Ảnh và nội dung trên máy sẽ mất, không khôi phục được.', yes: 'Xóa báo cáo', danger: true,
    });
    if (!yes) return;
    clearTimeout(saveTimer);
    dirty = false;
    current = null;
    dropPhotoUrls(report.classes.flatMap((c) => c.photos));
    await db.deleteReport(report);
    goBack('#/');
  };

  const classCard = (cls) => {
    const lack = missingInClass(report, cls.id).length;
    return h('li', null, h('a', { class: 'class-card', href: `#/r/${id}/c/${cls.id}` },
      h('span', { class: 'grow' },
        h('strong', null, cls.name.trim() ? `Lớp ${cls.name.trim()}` : 'Chưa có tên lớp'),
        h('span', { class: 'figure' }, countText(cls) || '–/–'),
        h('span', { class: `sub ${lack ? 'warn' : ''}` },
          lack ? `Còn ${lack} mục` : `Thiết bị: ${equipmentText(cls)}`)),
      h('span', { class: 'thumbs' }, Array.from({ length: PHOTOS_PER_CLASS }, (_, i) =>
        cls.photos[i]
          ? photoImg(cls.photos[i], `Ảnh ${i + 1} lớp ${cls.name}`)
          : h('span', { class: 'thumb-empty' }, icon('camera'))))));
  };

  fillTeacher();
  onScheduleChange((changed) => {
    if (changed) fillTeacher();
  });

  return [
    topBar('Soạn báo cáo', '#/', h('button', {
      class: 'icon-btn', type: 'button', 'aria-label': 'Xóa báo cáo', onclick: remove,
    }, icon('trash'))),
    columns([h('section', { class: 'card' },
      h('div', { class: 'field' },
        h('label', { for: 'date' }, 'Ngày'),
        h('input', {
          id: 'date', type: 'date', value: report.date,
          onchange: (e) => {
            if (!e.target.value) e.target.value = report.date;
            report.date = e.target.value;
            showDay();
            touch();
            fillTeacher();
          },
        }),
        dayText),
      school.el,
      h('div', { class: 'field' }, teacher.el, teacherHint.el)),
    h('section', { class: 'card' },
      h('h2', null, 'Các lớp'),
      report.classes.length > 0 && h('ol', { class: 'classes' }, report.classes.map(classCard)),
      h('button', { class: 'btn outline wide', type: 'button', onclick: addClass }, icon('plus'), 'Thêm lớp'))],
    section('Nhận xét GVNN', phraseField({
      kind: 'teacher', label: 'Nhận xét giáo viên nước ngoài', glue: '\n',
      placeholder: 'Tác phong, nội dung, tương tác…',
      get: () => report.teacherNote,
      set: (v) => {
        report.teacherNote = v;
        touch();
      },
    }))),
    h('footer', { class: 'bottom' },
      h('a', { class: 'btn primary wide', href: `#/r/${id}/export` }, 'Xem lại và xuất')),
  ];
}

/* ---------- Một lớp ---------- */

const takeVerb = onPhone ? 'Chụp ảnh' : 'Chọn ảnh';
const retakeVerb = onPhone ? 'Chụp lại' : 'Đổi ảnh';
const imagesIn = (transfer) => [...transfer.files].filter((f) => f.type.startsWith('image/'));
let onPastePhotos = null; // chỉ có khi đang mở màn hình của một lớp

async function classScreen(id, classId) {
  const report = await openReport(id);
  const cls = report?.classes.find((c) => c.id === classId);
  if (!cls) return go(report ? `#/r/${id}` : '#/', { replace: true });

  let busy = 0;

  const takePhotos = async (files, slot) => {
    if (!files.length || busy) return;
    const free = slot === undefined ? PHOTOS_PER_CLASS - cls.photos.length : 1;
    if (!free) {
      toast(`Lớp này đã đủ ${PHOTOS_PER_CLASS} ảnh. Xóa bớt nếu muốn thay.`);
      return;
    }
    if (files.length > free) toast(`Mỗi lớp ${PHOTOS_PER_CLASS} ảnh, chỉ lấy ${free} ảnh đầu.`);
    busy = Math.min(files.length, free);
    photos.refresh();
    try {
      for (const file of files.slice(0, free)) {
        const photo = { id: db.newId(), blob: await shrinkPhoto(file) };
        await db.putPhoto(photo);
        const old = slot === undefined ? null : cls.photos[slot];
        if (old) {
          cls.photos[slot] = photo.id;
          await db.deletePhotos([old]);
          dropPhotoUrls([old]);
        } else {
          cls.photos.push(photo.id);
        }
        report.updatedAt = Date.now();
        if (report.exportedAt) report.editedAfterExport = true;
        await persist(report);
        busy -= 1;
      }
    } catch (err) {
      toast(err instanceof Error && !(err instanceof DOMException)
        ? err.message : 'Chưa lưu được ảnh. Kiểm tra dung lượng trống của điện thoại.');
    } finally {
      busy = 0;
      photos.refresh();
    }
  };

  const picker = (props, slot) => h('input', {
    type: 'file', accept: 'image/*', class: 'file', ...props,
    onchange: (e) => {
      const files = [...e.target.files];
      e.target.value = '';
      takePhotos(files, slot);
    },
  });

  onPastePhotos = (files) => takePhotos(files);

  const photos = live((refresh) => h('div', null,
    h('div', {
      class: 'slots',
      ondrop: (e) => {
        e.preventDefault();
        takePhotos(imagesIn(e.dataTransfer));
      },
    }, Array.from({ length: PHOTOS_PER_CLASS }, (_, i) => {
      const photoId = cls.photos[i];
      if (!photoId) {
        const working = busy > 0 && i < cls.photos.length + busy;
        return h('label', { class: `slot ${working ? 'busy' : ''}` },
          !working && picker({ capture: 'environment', 'aria-label': `${takeVerb} ${i + 1}` }),
          icon('camera'),
          h('span', null, working ? 'Đang lưu ảnh…' : `${takeVerb} ${i + 1}`));
      }
      return h('div', { class: 'slot filled' },
        photoImg(photoId, `Ảnh ${i + 1}`),
        h('div', { class: 'slot-actions' },
          h('label', null, picker({ capture: 'environment', 'aria-label': `${retakeVerb} ${i + 1}` }, i), retakeVerb),
          h('button', {
            type: 'button', 'aria-label': `Xóa ảnh ${i + 1}`,
            onclick: async () => {
              cls.photos.splice(i, 1);
              touch();
              await db.deletePhotos([photoId]);
              dropPhotoUrls([photoId]);
              refresh();
            },
          }, 'Xóa')));
    })),
    cls.photos.length < PHOTOS_PER_CLASS && !busy
      && h('label', { class: 'link' }, picker({ multiple: true, 'aria-label': 'Chọn nhiều ảnh' }),
        onPhone ? 'Chọn từ thư viện' : `Chọn ${PHOTOS_PER_CLASS} ảnh cùng lúc`),
    !onPhone && cls.photos.length < PHOTOS_PER_CLASS
      && h('p', { class: 'sub' }, 'Có thể kéo ảnh thả vào đây, hoặc chép ảnh rồi bấm Ctrl+V.')));

  const count = (() => {
    const inputs = {};
    const field = (key, label) => {
      inputs[key] = h('input', {
        id: `count-${key}`, type: 'text', inputmode: 'numeric', maxlength: 3, autocomplete: 'off', placeholder: '–',
        oninput: (e) => {
          const digits = e.target.value.replace(/\D/g, '');
          cls[key] = digits === '' ? null : Number(digits);
          touch();
          sync();
        },
      });
      return h('div', { class: 'count' }, inputs[key], h('label', { for: `count-${key}` }, label));
    };
    const setPresent = (value) => {
      cls.present = value;
      touch();
      sync();
    };
    const step = (delta) => () => {
      const limit = cls.totalUnknown ? null : cls.total;
      setPresent(Math.max(0, Math.min(limit ?? 999, (cls.present ?? limit ?? 0) + delta)));
    };
    const warning = h('p', { class: 'error', role: 'alert' });
    const full = h('button', { class: 'btn outline grow', type: 'button', onclick: () => setPresent(cls.total) });
    const mode = (unknown, label) => h('button', {
      class: 'choice ok', type: 'button',
      onclick: () => {
        cls.totalUnknown = unknown;
        touch();
        sync();
      },
    }, label);
    const known = mode(false, 'Có sĩ số');
    const unknown = mode(true, 'Chỉ hiện diện');

    const names = h('textarea', {
      id: 'absent', rows: 2, autocomplete: 'off', placeholder: 'Mỗi tên một dòng, hoặc cách nhau bằng dấu phẩy', value: cls.absent ?? '',
      oninput: () => {
        cls.absent = names.value;
        touch();
        sync();
      },
    });
    const namesLabel = h('label', { for: 'absent' });
    const namesLeft = h('span', { class: 'sub', role: 'status' });
    const absent = h('div', { class: 'field' }, namesLabel, names, namesLeft);

    const sync = () => {
      for (const [key, input] of Object.entries(inputs)) {
        const text = String(cls[key] ?? '');
        if (input.value !== text) input.value = text;
      }
      known.setAttribute('aria-pressed', String(!cls.totalUnknown));
      unknown.setAttribute('aria-pressed', String(!!cls.totalUnknown));
      for (const el of [slash, totalField, full]) el.hidden = !!cls.totalUnknown;
      full.disabled = !hasCount(cls.total);
      full.textContent = hasCount(cls.total) ? `Đủ ${cls.total} bạn` : 'Nhập sĩ số trước';
      const tooMany = !cls.totalUnknown && hasCount(cls.present) && hasCount(cls.total) && cls.present > cls.total;
      warning.textContent = tooMany ? 'Số hiện diện đang lớn hơn sĩ số.' : '';
      warning.hidden = !tooMany;

      const away = absentCount(cls);
      const written = absentNames(cls).length;
      absent.hidden = !away;
      namesLabel.textContent = `Tên ${away} học sinh vắng`;
      namesLeft.classList.toggle('warn', written !== away);
      if (written < away) namesLeft.textContent = `Còn thiếu ${away - written} tên.`;
      else namesLeft.textContent = written > away ? `Vắng ${away} bạn nhưng đang ghi ${written} tên.` : `Đã đủ ${away} tên.`;
    };

    const slash = h('span', { class: 'slash', 'aria-hidden': 'true' }, '/');
    const totalField = field('total', 'Sĩ số');
    const el = h('div', null,
      h('div', { class: 'choices', role: 'group', 'aria-label': 'Cách ghi số học sinh' }, known, unknown),
      h('div', { class: 'counts' }, field('present', 'Hiện diện'), slash, totalField),
      warning,
      h('div', { class: 'row' },
        h('button', { class: 'btn outline', type: 'button', 'aria-label': 'Bớt một học sinh hiện diện', onclick: step(-1) }, '−1'),
        full,
        h('button', { class: 'btn outline', type: 'button', 'aria-label': 'Thêm một học sinh hiện diện', onclick: step(1) }, '+1')),
      absent);
    sync();
    return { el, sync };
  })();

  const name = nameField({
    id: 'class-name', label: 'Tên lớp', placeholder: 'VD: 6.2',
    get: () => cls.name,
    set: (v, final) => {
      cls.name = v;
      const total = knownTotal(report.school.trim(), v.trim());
      if (final && total !== null && !hasCount(cls.total)) {
        cls.total = total;
        count.sync();
      }
      touch();
    },
    suggestions: () => {
      const used = new Set(report.classes.filter((c) => c !== cls).map((c) => c.name.trim()));
      return knownClasses(report.school.trim()).filter((n) => !used.has(n));
    },
  });

  const equipment = live((refresh) => {
    const option = (value, label) => h('button', {
      class: `choice ${value}`, type: 'button', 'aria-pressed': String(cls.equipment === value),
      onclick: () => {
        cls.equipment = value;
        touch();
        refresh();
      },
    }, label);
    return h('div', null,
      h('div', { class: 'choices' }, option('ok', 'Ổn định'), option('issue', 'Có vấn đề')),
      cls.equipment === 'issue' && phraseField({
        kind: 'equipment', label: 'Tình trạng thiết bị', placeholder: 'Thiết bị nào, bị gì?',
        get: () => cls.equipmentNote,
        set: (v) => {
          cls.equipmentNote = v;
          touch();
        },
      }));
  });

  const finish = async (next) => {
    remember(report);
    await flush();
    if (!next) return goBack(`#/r/${id}`);
    const fresh = blankClass();
    report.classes.push(fresh);
    touch();
    go(`#/r/${id}/c/${fresh.id}`, { replace: true });
  };

  const remove = async () => {
    if (!isBlankClass(cls)) {
      const yes = await ask({
        title: `Xóa ${cls.name.trim() ? `lớp ${cls.name.trim()}` : 'lớp này'}?`,
        body: 'Ảnh và nhận xét của lớp sẽ mất.', yes: 'Xóa lớp', danger: true,
      });
      if (!yes) return;
    }
    report.classes = report.classes.filter((c) => c !== cls);
    touch();
    await db.deletePhotos(cls.photos);
    dropPhotoUrls(cls.photos);
    goBack(`#/r/${id}`);
  };

  return [
    topBar(`Lớp thứ ${report.classes.indexOf(cls) + 1}`, `#/r/${id}`, h('button', {
      class: 'icon-btn', type: 'button', 'aria-label': 'Xóa lớp', onclick: remove,
    }, icon('trash'))),
    columns([
      h('section', { class: 'card' }, name.el),
      section('Hình lớp học', photos.el),
    ], [section('Số học sinh', count.el),
    section('Không khí lớp học', phraseField({
      kind: 'mood', label: 'Nhận xét học sinh và không khí lớp học', placeholder: 'Các bạn học thế nào?',
      get: () => cls.mood,
      set: (v) => {
        cls.mood = v;
        touch();
      },
    })),
    section('Thiết bị dạy học', equipment.el)]),
    h('footer', { class: 'bottom row' },
      h('button', { class: 'btn quiet', type: 'button', onclick: () => finish(true) }, 'Thêm lớp nữa'),
      h('button', { class: 'btn primary grow', type: 'button', onclick: () => finish(false) }, 'Xong lớp này')),
  ];
}

/* ---------- Xem lại và xuất ---------- */

const capital = (text) => text[0].toUpperCase() + text.slice(1);
const verbFor = (part) => (part.kind === 'text' || canCopyImages ? 'Chép' : 'Tải');
let sheetUrl = null;

async function exportScreen(id) {
  const report = await openReport(id);
  if (!report) return go('#/', { replace: true });
  await flush();
  const missing = findMissing(report);
  const blocked = missing.length > 0;
  const photoCount = report.classes.reduce((n, c) => n + c.photos.length, 0);
  report.copied ??= [];

  let parts;
  let images;
  let shared = 0;
  const prepare = () => {
    parts = planParts(report);
    images = prepareImages(parts, report, db.getPhoto);
    shared = 0;
  };
  prepare();

  const run = async (part) => {
    try {
      if (verbFor(part) === 'Chép') await copyPart(part, images);
      else downloadFile((await images.get(part.key)).file);
    } catch (err) {
      toast(err.message);
      return;
    }
    if (!report.copied.includes(part.key)) report.copied.push(part.key);
    const left = parts.filter((p) => !report.copied.includes(p.key));
    if (!left.length) {
      Object.assign(report, { exportedAt: Date.now(), editedAfterExport: false });
      remember(report);
    }
    await persist(report);
    panel.refresh();
    const did = verbFor(part) === 'Chép' ? 'chép' : 'tải';
    toast(left.length
      ? `Đã ${did} ${part.label}. Dán vào nhóm Zalo rồi quay lại lấy ${left[0].label}.`
      : `Đã ${did} ${part.label}. Dán vào nhóm Zalo là xong.`);
  };

  const allFiles = async () =>
    (await Promise.all(parts.filter((p) => p.kind !== 'text').map((p) => images.get(p.key)))).map((i) => i.file);

  const download = async () => {
    try {
      (await allFiles()).forEach(downloadFile);
    } catch (err) {
      toast(err.message);
    }
  };

  const share = async () => {
    try {
      const files = await allFiles();
      if (!(await shareFiles(files.slice(shared, shared + SHARE_LIMIT)))) return;
      shared = shared + SHARE_LIMIT < files.length ? shared + SHARE_LIMIT : 0;
      panel.refresh();
    } catch (err) {
      toast(err.message);
    }
  };

  const setMode = (mode) => {
    settings.photoMode = mode;
    saveSettings();
    prepare();
    panel.refresh();
    preview.refresh();
  };
  const modeButton = (mode, label) => h('button', {
    class: 'choice ok', type: 'button', 'aria-pressed': String(settings.photoMode === mode), onclick: () => setMode(mode),
  }, label);

  const panel = live(() => {
    const next = parts.find((p) => !report.copied.includes(p.key));
    return h('div', { class: 'contents' },
      h('section', { class: 'card stack' },
        h('h2', null, 'Chép sang Zalo'),
        photoCount > 1 && h('div', { class: 'choices', role: 'group', 'aria-label': 'Cách chép ảnh' },
          modeButton('sheet', 'Ghép 1 ảnh'), modeButton('each', 'Từng ảnh')),
        h('ol', { class: 'parts' }, parts.map((part) => {
          const ok = report.copied.includes(part.key);
          return h('li', { class: ok ? 'ok' : '' },
            ok ? icon('check') : h('span', { class: 'dot' }),
            h('span', { class: 'grow' }, capital(part.label)),
            h('button', {
              class: 'btn quiet small', type: 'button', disabled: blocked, onclick: () => run(part),
              'aria-label': `${verbFor(part)} ${part.label}`,
            }, ok ? `${verbFor(part)} lại` : verbFor(part)));
        })),
        photoCount > 0 && h('div', { class: 'row wrap' },
          onPhone && navigator.share && h('button', { class: 'btn outline grow', type: 'button', disabled: blocked, onclick: share },
            shared ? 'Chia sẻ các ảnh tiếp theo' : 'Chia sẻ ảnh sang Zalo'),
          h('button', { class: 'btn outline grow', type: 'button', disabled: blocked, onclick: download }, 'Tải ảnh về máy'))),
      h('footer', { class: 'bottom' }, next
        ? h('button', { class: 'btn primary wide', type: 'button', disabled: blocked, onclick: () => run(next) },
          blocked ? `Còn ${missing.length} mục chưa làm` : `${verbFor(next)} ${next.label}`)
        : h('button', {
          class: 'btn outline wide', type: 'button',
          onclick: async () => {
            report.copied = [];
            await persist(report);
            panel.refresh();
          },
        }, 'Chép lại từ đầu')));
  });

  const preview = live(() => {
    const sheet = parts.find((p) => p.kind === 'sheet');
    let pictures = null;
    if (sheet) {
      pictures = h('img', { class: 'sheet', alt: 'Ảnh ghép của các lớp' });
      images.get(sheet.key).then(({ file }) => {
        if (sheetUrl) URL.revokeObjectURL(sheetUrl);
        sheetUrl = URL.createObjectURL(file);
        pictures.src = sheetUrl;
      }, (err) => toast(err.message));
    } else if (photoCount) {
      pictures = h('div', { class: 'gallery' }, report.classes.flatMap((c) =>
        c.photos.map((p, i) => photoImg(p, `Ảnh ${i + 1} lớp ${c.name}`))));
    }
    return h('section', { class: 'preview', 'aria-label': 'Nội dung báo cáo' },
      h('p', { class: 'bubble' }, parts[0].text), pictures);
  });

  return [
    topBar('Xuất báo cáo', `#/r/${id}`),
    columns([
      blocked && h('section', { class: 'card alert' },
        h('h2', null, 'Làm nốt các mục này mới xuất được'),
        missingList(missing, id)),
      preview.el,
    ], panel.el),
  ];
}

/* ---------- Cài đặt ---------- */

function phrasesBlock(kind, title) {
  return live((refresh) => {
    const list = settings.phrases[kind];
    const add = (e) => {
      e.preventDefault();
      const input = e.target.elements.phrase;
      const text = input.value.trim();
      if (!text || list.includes(text)) return;
      list.push(text);
      saveSettings();
      refresh();
    };
    return h('div', { class: 'field' },
      h('span', { class: 'label' }, title),
      h('ul', { class: 'edit-list' }, list.map((p, i) => h('li', null,
        h('span', { class: 'grow' }, p),
        h('button', {
          class: 'icon-btn', type: 'button', 'aria-label': `Xóa câu: ${p}`,
          onclick: () => {
            list.splice(i, 1);
            saveSettings();
            refresh();
          },
        }, icon('close'))))),
      h('form', { class: 'row', onsubmit: add },
        h('input', { name: 'phrase', type: 'text', autocomplete: 'off', placeholder: 'Câu mới', 'aria-label': `Câu mới cho ${title}` }),
        h('button', { class: 'btn outline', type: 'submit' }, 'Thêm')));
  }).el;
}

async function storageBlock() {
  const limit = new Date();
  limit.setDate(limit.getDate() - KEEP_PHOTOS_DAYS);
  const before = todayISO(limit);
  const old = (await db.listReports()).filter((r) => r.exportedAt && r.date < before && r.classes.some((c) => c.photos.length));

  if (!old.length) return h('p', { class: 'sub' }, `Ảnh nằm trên máy này. Ảnh đã xuất quá ${KEEP_PHOTOS_DAYS} ngày có thể xóa tại đây.`);
  return h('button', {
    class: 'btn outline wide', type: 'button',
    onclick: async (e) => {
      const button = e.currentTarget;
      const yes = await ask({
        title: `Xóa ảnh của ${old.length} báo cáo cũ?`,
        body: 'Nội dung chữ vẫn được giữ. Ảnh đã xóa không khôi phục được trên máy này.', yes: 'Xóa ảnh', danger: true,
      });
      if (!yes) return;
      for (const report of old) {
        const ids = report.classes.flatMap((c) => c.photos);
        await db.deletePhotos(ids);
        dropPhotoUrls(ids);
        report.classes.forEach((c) => {
          c.photos = [];
        });
        await persist(report);
      }
      current = null;
      button.replaceWith(h('p', { class: 'sub' }, 'Đã xóa ảnh cũ.'));
    },
  }, `Xóa ảnh của ${old.length} báo cáo xuất quá ${KEEP_PHOTOS_DAYS} ngày`);
}

function scheduleBlock() {
  const link = h('input', {
    id: 'sheet', type: 'text', inputmode: 'url', autocomplete: 'off', value: settings.sheetLink,
    placeholder: 'https://docs.google.com/spreadsheets/…',
    onchange: () => {
      const ok = setSheetLink(link.value.trim());
      wrong.textContent = ok ? '' : 'Link chưa đúng. Hãy chép link Google Sheet từ thanh địa chỉ.';
      wrong.hidden = ok;
      state.refresh();
    },
  });
  const wrong = h('p', { class: 'error', role: 'alert', hidden: true });

  const state = live(() => {
    const { data, error, loading } = schedule;
    const names = data ? [...data.people].sort((a, b) => a[1].localeCompare(b[1], 'vi')) : [];
    if (settings.assistant && !names.some(([key]) => key === me())) names.unshift([me(), settings.assistant]);
    return h('div', { class: 'stack' },
      loading && !data && h('p', { class: 'sub' }, 'Đang tải lịch…'),
      error && h('p', { class: 'error', role: 'alert' }, error),
      data && h('p', { class: 'sub' }, `Đã đọc ${data.weeks.length} tuần. ${updatedText()}.`),
      names.length > 0 && h('div', { class: 'field' },
        h('label', { for: 'assistant' }, 'Tên của bạn trong lịch'),
        h('select', { id: 'assistant', value: settings.assistant ? me() : '', onchange: (e) => setAssistant(names.find(([key]) => key === e.target.value)?.[1] ?? '') },
          h('option', { value: '' }, 'Chọn tên'), names.map(([key, name]) => h('option', { value: key }, name)))),
      !settings.sheetLink && filePicker(data ? 'Mở file Excel khác' : 'Hoặc mở file Excel'));
  });
  onScheduleChange(state.refresh);

  return h('div', { class: 'stack' },
    h('div', { class: 'field' }, h('label', { for: 'sheet' }, 'Link Google Sheet'), link, wrong),
    state.el,
    h('p', { class: 'sub' }, 'App tự lấy lịch mới mỗi khi bạn mở, và 10 phút một lần khi đang mở. Link và lịch chỉ lưu trong trình duyệt này.'));
}

function themeBlock() {
  return live((refresh) => h('div', { class: 'choices three', role: 'group', 'aria-label': 'Màu giao diện' },
    [['auto', 'Theo máy'], ['light', 'Sáng'], ['dark', 'Tối']].map(([theme, label]) => h('button', {
      class: 'choice ok', type: 'button', 'aria-pressed': String(settings.theme === theme),
      onclick: () => {
        settings.theme = theme;
        saveSettings();
        applyTheme(); // từ theme.js
        refresh();
      },
    }, label)))).el;
}

async function settingsScreen() {
  await flush();
  return [
    topBar('Cài đặt', '#/'),
    columns([
      section('Màu giao diện', themeBlock()),
      section('Lịch làm', scheduleBlock()),
      section('Nội dung', h('div', { class: 'field' },
        h('label', { for: 'opening' }, 'Câu mở đầu (ngày được thêm vào sau)'),
        h('input', {
          id: 'opening', type: 'text', value: settings.opening,
          onchange: (e) => {
            settings.opening = e.target.value.trim();
            saveSettings();
          },
        }))),
      section('Ảnh trên máy', await storageBlock()),
    ], section('Câu mẫu',
      phrasesBlock('mood', 'Không khí lớp học'),
      phrasesBlock('equipment', 'Thiết bị có vấn đề'),
      phrasesBlock('teacher', 'Nhận xét GVNN'))),
  ];
}

/* ---------- Khởi động ---------- */

const ROUTES = [
  [/^#\/r\/([^/]+)\/c\/([^/]+)$/, classScreen],
  [/^#\/r\/([^/]+)\/export$/, exportScreen],
  [/^#\/r\/([^/]+)$/, reportScreen],
  [/^#\/settings$/, settingsScreen],
  [/^#\/pay$/, payScreen],
  [/^/, homeScreen],
];

const scrolls = new Map(); // vị trí cuộn của từng màn hình, để quay lại đúng chỗ đang xem
let shownDay = '';
let turn = 0;
async function render(scrollTop = 0) {
  const mine = ++turn;
  onPastePhotos = null;
  onScheduleChange(() => {});
  shownDay = todayISO();
  const [pattern, screen] = ROUTES.find(([p]) => p.test(here()));
  let view;
  try {
    view = await screen(...here().match(pattern).slice(1));
  } catch (err) {
    console.error(err);
    view = [h('p', { class: 'empty' }, 'Không mở được dữ liệu trên máy. Hãy tắt chế độ ẩn danh rồi mở lại app.')];
  }
  if (mine !== turn || !view) return;
  app.replaceChildren(...view.filter(Boolean));
  scrollTo(0, scrollTop);
}

addEventListener('hashchange', () => {
  const hash = here();
  const isBack = trail.at(-2) === hash;
  if (trail.length) scrolls.set(trail.at(-1), scrollY);
  if (isBack) trail.pop();
  else if (trail.at(-1) !== hash) trail.push(hash);
  render(isBack ? scrolls.get(hash) : 0);
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flush();
  else if (here() === '#/' && shownDay !== todayISO()) render(); // mở lại app vào ngày hôm sau
});

history.scrollRestoration = 'manual';
addEventListener('paste', (e) => {
  const files = imagesIn(e.clipboardData);
  if (!files.length || !onPastePhotos) return;
  e.preventDefault();
  onPastePhotos(files);
});
// Thả ảnh trượt ra ngoài khung thì bỏ qua, đừng để trình duyệt mở ảnh đè lên app.
for (const type of ['dragover', 'drop']) addEventListener(type, (e) => e.preventDefault());

trail.push(here());
openSchedule().then(() => {
  render();
  watchSchedule();
});
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('Chưa bật được chế độ ngoại tuyến:', err));
}
