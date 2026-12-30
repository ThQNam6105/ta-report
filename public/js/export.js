// Xuất báo cáo: chuẩn bị nội dung và ảnh để chép rồi dán vào nhóm Zalo.
// Bộ nhớ tạm chỉ giữ được một thứ mỗi lần, nên báo cáo được chia thành các phần chép lần lượt.

import { settings } from './settings.js';
import { buildMessage, countLabel, shortDay, weekday } from './text.js';

const SHEET_WIDTH = 1600;
const SHEET_MAX_PIXELS = 12_000_000; // iPhone không vẽ được ảnh quá lớn
const PAD = 24;
const GAP = 12;
const TITLE_HEIGHT = 84;
const LABEL_HEIGHT = 72;
const MAX_ROW_HEIGHT = 1100;
export const SHARE_LIMIT = 10; // trình duyệt chỉ cho chia sẻ tối đa 10 tệp mỗi lần

export const canCopyImages = Boolean(navigator.clipboard?.write && window.ClipboardItem);

function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return `${text.length}-${(h >>> 0).toString(36)}`;
}

const sheetTitle = (report) => `${report.school.trim()} · ${weekday(report.date)}, ${shortDay(report.date)}`;
const classLabel = (cls) => [`Lớp ${cls.name.trim()}`, countLabel(cls)].filter(Boolean).join(': ');

/**
 * Các phần cần chép. Khóa của mỗi phần gắn với nội dung của nó,
 * nên sửa báo cáo xong thì phần đã đổi tự trở lại trạng thái chưa chép.
 */
export function planParts(report) {
  const text = buildMessage(report, settings.opening);
  const parts = [{ key: `text|${hash(text)}`, kind: 'text', label: 'nội dung', text }];
  const withPhotos = report.classes.filter((c) => c.photos.length);
  const count = withPhotos.reduce((n, c) => n + c.photos.length, 0);

  if (count > 1 && settings.photoMode === 'sheet') {
    const content = [sheetTitle(report), ...withPhotos.flatMap((c) => [classLabel(c), ...c.photos])].join('|');
    parts.push({ key: `sheet|${hash(content)}`, kind: 'sheet', label: `ảnh ghép (${count} ảnh)` });
    return parts;
  }
  for (const cls of withPhotos) {
    cls.photos.forEach((photoId, i) => parts.push({
      key: `photo|${photoId}`,
      kind: 'photo',
      label: `ảnh lớp ${cls.name.trim()} (${i + 1}/${cls.photos.length})`,
      name: `lop-${cls.name.trim().replace(/[^\p{L}\p{N}.]+/gu, '-')}-${i + 1}.jpg`,
      photoId,
    }));
  }
  return parts;
}

const toBlob = (canvas, type, quality) => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Không tạo được ảnh. Hãy thử lại.'))), type, quality);
});

async function openPhoto(id, loadPhoto) {
  const photo = await loadPhoto(id);
  if (!photo) throw new Error('Có ảnh không còn trên máy. Hãy chụp hoặc chọn lại.');
  return { blob: photo.blob, bitmap: await createImageBitmap(photo.blob) };
}

function fitText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut}…`;
}

/** Ghép ảnh của mọi lớp thành một tấm, mỗi lớp một hàng có ghi tên lớp và sĩ số. Không cắt xén ảnh. */
async function drawSheet(report, loadPhoto) {
  const rows = [];
  let height = TITLE_HEIGHT + PAD;
  for (const cls of report.classes.filter((c) => c.photos.length)) {
    const ratios = [];
    for (const id of cls.photos) {
      const { bitmap } = await openPhoto(id, loadPhoto);
      ratios.push(bitmap.width / bitmap.height);
      bitmap.close(); // chỉ giữ một ảnh trong bộ nhớ mỗi lúc
    }
    const free = SHEET_WIDTH - PAD * 2 - GAP * (ratios.length - 1);
    const rowHeight = Math.min(MAX_ROW_HEIGHT, free / ratios.reduce((a, b) => a + b, 0));
    rows.push({ cls, ratios, rowHeight });
    height += LABEL_HEIGHT + rowHeight;
  }

  const scale = Math.min(1, Math.sqrt(SHEET_MAX_PIXELS / (SHEET_WIDTH * height)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(SHEET_WIDTH * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, SHEET_WIDTH, height + 1);
  ctx.fillStyle = '#f26200';
  ctx.fillRect(0, 0, SHEET_WIDTH, TITLE_HEIGHT);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 40px system-ui, sans-serif';
  ctx.fillText(fitText(ctx, sheetTitle(report), SHEET_WIDTH - PAD * 2), PAD, TITLE_HEIGHT / 2);

  let y = TITLE_HEIGHT;
  for (const { cls, ratios, rowHeight } of rows) {
    ctx.fillStyle = '#1a2030';
    ctx.font = '700 36px system-ui, sans-serif';
    ctx.fillText(fitText(ctx, classLabel(cls), SHEET_WIDTH - PAD * 2), PAD, y + LABEL_HEIGHT / 2);
    y += LABEL_HEIGHT;
    let x = PAD;
    for (const [i, id] of cls.photos.entries()) {
      const { bitmap } = await openPhoto(id, loadPhoto);
      const width = ratios[i] * rowHeight;
      ctx.drawImage(bitmap, x, y, width, rowHeight);
      bitmap.close();
      x += width + GAP;
    }
    y += rowHeight;
  }
  return canvas;
}

async function buildPart(part, report, loadPhoto) {
  if (part.kind === 'sheet') {
    const canvas = await drawSheet(report, loadPhoto);
    const jpeg = await toBlob(canvas, 'image/jpeg', 0.88);
    return {
      png: await toBlob(canvas, 'image/png'),
      file: new File([jpeg], `bao-cao-${report.date}.jpg`, { type: 'image/jpeg' }),
    };
  }
  const { blob, bitmap } = await openPhoto(part.photoId, loadPhoto);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0);
  bitmap.close();
  return {
    png: await toBlob(canvas, 'image/png'), // bộ nhớ tạm chỉ nhận ảnh PNG
    file: new File([blob], part.name, { type: 'image/jpeg' }),
  };
}

/** Dựng ảnh sẵn từ lúc mở màn hình, vì lệnh chép phải chạy ngay khi vừa bấm nút. */
export function prepareImages(parts, report, loadPhoto) {
  const images = new Map();
  let previous = Promise.resolve();
  for (const part of parts.filter((p) => p.kind !== 'text')) {
    const image = previous.then(() => buildPart(part, report, loadPhoto));
    previous = image.catch(() => {});
    images.set(part.key, image);
  }
  return images;
}

export async function copyPart(part, images) {
  try {
    if (part.kind === 'text') {
      await navigator.clipboard.writeText(part.text);
    } else {
      const image = images.get(part.key);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': image.then((i) => i.png) })]);
    }
  } catch {
    if (part.kind !== 'text') await images.get(part.key); // ảnh hỏng thì báo đúng lỗi của ảnh
    throw new Error(part.kind === 'text'
      ? 'Trình duyệt chưa cho chép. Hãy bôi đen nội dung rồi chép bằng tay.'
      : 'Trình duyệt chưa cho chép ảnh. Hãy bấm lại hoặc dùng nút Tải ảnh.');
  }
}

export function downloadFile(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Chia sẻ ảnh bằng bảng chia sẻ của điện thoại. Trả về false khi người dùng đóng bảng. */
export async function shareFiles(files) {
  try {
    await navigator.share({ files });
    return true;
  } catch (err) {
    if (err.name === 'AbortError') return false;
    throw new Error('Không mở được bảng chia sẻ. Hãy thử lại.');
  }
}
