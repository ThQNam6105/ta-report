// Tải lịch, giữ bản mới nhất trên máy và báo cho màn hình đang mở khi lịch đổi.
//
// Mỗi lần tải lấy cả file (khoảng 1–2 MB) vì chỉ vậy mới có đủ các tuần, kể cả tab đang ẩn.
// Tải khi mở app, khi quay lại app, khi có mạng trở lại và định kỳ lúc app đang mở.

import { readWorkbook, FileError } from './xlsx.js';
import { nameKey, readSchedule, scheduleNews, schoolName } from './schedule.js';
import { loadSchedule, storeSchedule } from './db.js';
import { settings, saveSettings } from './settings.js';
import { todayISO } from './text.js';

const VERSION = 1; // tăng khi đổi cấu trúc lịch đã đọc, để bản lưu cũ bị bỏ
const TIMEOUT_MS = 60_000;
export const CHECK_EVERY_MS = 10 * 60 * 1000;

// data: { version, link, file, fetchedAt, weeks, people }; news: những thay đổi người dùng chưa bấm "Đã xem"
export const schedule = { data: null, news: [], error: '', loading: false };

let listener = () => {};
/** Mỗi lúc chỉ một màn hình nghe. `changed` = nội dung lịch khác trước, không chỉ là trạng thái tải. */
export function onScheduleChange(fn) {
  listener = fn;
}

export const sheetId = (link) => /\/spreadsheets\/d\/([\w-]{20,})/.exec(link)?.[1] ?? null;
export const me = () => nameKey(settings.assistant);
export const schoolLabel = (key) => settings.schoolNames[key] ?? schoolName(key);

const save = () => storeSchedule(schedule.data && { ...schedule.data, news: schedule.news })
  .catch((err) => console.warn('Chưa lưu được lịch vào máy:', err));

/** Đọc bản đã lưu, gọi một lần lúc mở app. */
export async function openSchedule() {
  try {
    const { news = [], ...data } = (await loadSchedule()) ?? {};
    if (data.version === VERSION && data.link === settings.sheetLink) Object.assign(schedule, { data, news });
  } catch (err) {
    console.warn('Không đọc được lịch đã lưu:', err);
  }
}

async function download(link) {
  const id = sheetId(link);
  if (!id) throw new FileError('Link chưa đúng. Hãy chép link Google Sheet từ thanh địa chỉ.');
  let res;
  let buffer;
  try {
    res = await fetch(`https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`, {
      credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    buffer = await res.arrayBuffer();
  } catch {
    throw new FileError(navigator.onLine === false
      ? 'Đang mất mạng nên chưa tải được lịch.'
      : 'Không tải được lịch. Kiểm tra mạng, và link còn mở cho "Bất kỳ ai có đường liên kết" không.');
  }
  if (!res.ok || !res.headers.get('content-type')?.includes('spreadsheetml')) {
    throw new FileError('Google không cho đọc sheet này. Kiểm tra lại link và quyền xem.');
  }
  return buffer;
}

async function parse(buffer) {
  const { weeks, people } = readSchedule(await readWorkbook(buffer), todayISO());
  if (!weeks.length) throw new FileError('Đọc được file nhưng không nhận ra lịch. Có thể mẫu lịch đã đổi.');
  return { version: VERSION, fetchedAt: Date.now(), weeks, people };
}

function accept(data) {
  const before = schedule.data;
  if (before && settings.assistant) {
    const fresh = scheduleNews(before, data, me(), todayISO(), schoolLabel);
    schedule.news = [...new Set([...schedule.news, ...fresh])];
  }
  schedule.data = data;
  save();
  return !before || JSON.stringify(before.weeks) !== JSON.stringify(data.weeks);
}

function describe(err) {
  if (err instanceof FileError) return err.message;
  console.error(err);
  return 'Không đọc được lịch. Có thể mẫu lịch đã đổi.';
}

let run = 0;

/** Tải bản mới nhất. `olderThan`: bỏ qua nếu bản đang có mới hơn chừng này (ms). */
export async function refreshSchedule({ olderThan = 0 } = {}) {
  const link = settings.sheetLink;
  if (!link || schedule.loading) return;
  if (schedule.data && Date.now() - schedule.data.fetchedAt < olderThan) return;
  const mine = ++run;
  Object.assign(schedule, { loading: true, error: '' });
  listener(false);
  let changed = false;
  let error = '';
  try {
    const data = await parse(await download(link));
    if (mine !== run) return; // người dùng đã đổi sang nguồn khác
    changed = accept({ ...data, link });
  } catch (err) {
    if (mine !== run) return;
    error = describe(err);
  }
  Object.assign(schedule, { loading: false, error });
  listener(changed);
}

/** Đổi link; để trống là ngắt kết nối. Trả về false nếu link sai. */
export function setSheetLink(link) {
  if (link === settings.sheetLink) return true;
  if (link && !sheetId(link)) return false;
  run += 1;
  settings.sheetLink = link;
  saveSettings();
  Object.assign(schedule, { data: null, news: [], error: '', loading: false });
  save();
  if (link) refreshSchedule();
  else listener(true);
  return true;
}

/** Dùng file .xlsx có sẵn trên máy khi không nối với Google Sheet. */
export async function openScheduleFile(file) {
  Object.assign(schedule, { loading: true, error: '' });
  listener(false);
  try {
    accept({ ...(await parse(await file.arrayBuffer())), link: '', file: file.name });
  } catch (err) {
    schedule.error = describe(err);
  }
  schedule.loading = false;
  listener(true);
}

export function setAssistant(name) {
  settings.assistant = name;
  saveSettings();
  dismissNews();
}

export function dismissNews() {
  schedule.news = [];
  save();
}

/** Tự kiểm tra lịch mới suốt thời gian app đang mở. */
export function watchSchedule() {
  const check = () => {
    if (document.visibilityState === 'visible') refreshSchedule({ olderThan: CHECK_EVERY_MS - 1000 });
  };
  document.addEventListener('visibilitychange', check);
  addEventListener('online', check);
  setInterval(check, CHECK_EVERY_MS);
  refreshSchedule({ olderThan: 60_000 }); // vừa mở app thì luôn lấy bản mới
}
