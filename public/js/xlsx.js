// Đọc file .xlsx (zip + XML) không cần thư viện. Chạy được cả trong trình duyệt lẫn trong Node để viết test.

export class FileError extends Error {}

function openZip(buf) {
  const view = new DataView(buf);
  if (buf.byteLength > 4 && view.getUint32(0) === 0xd0cf11e0) {
    throw new FileError('File này là .xls đời cũ hoặc có mật khẩu. Hãy mở bằng Excel, chọn Lưu thành (.xlsx) rồi thử lại.');
  }
  let end = buf.byteLength - 22;
  const stop = Math.max(0, end - 65535);
  while (end >= stop && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < stop) throw new FileError('Không đọc được file. Hãy chọn đúng file Excel đuôi .xlsx.');

  const entries = new Map();
  let p = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    const nameLength = view.getUint16(p + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nameLength));
    entries.set(name, {
      method: view.getUint16(p + 10, true), size: view.getUint32(p + 20, true), at: view.getUint32(p + 42, true),
    });
    p += 46 + nameLength + view.getUint16(p + 30, true) + view.getUint16(p + 32, true);
  }

  return async (name) => {
    const entry = entries.get(name);
    if (!entry) return '';
    const start = entry.at + 30 + view.getUint16(entry.at + 26, true) + view.getUint16(entry.at + 28, true);
    let stream = new Blob([new Uint8Array(buf, start, entry.size)]).stream();
    if (entry.method === 8) stream = stream.pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).text();
  };
}

const ENTITIES = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const decode = (s) => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
  if (name) return ENTITIES[name] ?? all;
  return String.fromCodePoint(hex ? parseInt(hex, 16) : Number(dec));
});

/** Các thẻ `name` trong một đoạn XML: [{ attrs, body }]. Bỏ qua tiền tố như "x:". Không dùng cho thẻ lồng chính nó. */
function* elements(xml, name) {
  const re = new RegExp(`<(?:\\w+:)?${name}(\\s(?:[^>"]|"[^"]*")*?)?(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${name}>)`, 'g');
  for (const [, attrs = '', body = ''] of xml.matchAll(re)) yield { attrs, body };
}

function attr(attrs, name) {
  const found = new RegExp(`\\s${name}="([^"]*)"`).exec(attrs);
  return found ? decode(found[1]) : null;
}

const clean = (s) => s.normalize('NFC').replace(/[\u00a0\t]/g, ' ').replace(/\r\n?/g, '\n');

/** Chữ trong ô, ghép các đoạn định dạng khác nhau; bỏ phần phiên âm (rPh). */
const richText = (xml) => [...elements(xml.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, ''), 't')]
  .map((t) => decode(t.body)).join('');

export function cellRef(ref) {
  const [, letters, row] = /^([A-Z]+)(\d+)$/.exec(ref);
  let col = 0;
  for (const ch of letters) col = col * 26 + ch.charCodeAt(0) - 64;
  return { row: Number(row), col };
}

function readSheet(xml, strings) {
  const cells = new Map(); // "hàng,cột" (đếm từ 1) -> chữ
  let maxRow = 0;
  let maxCol = 0;
  for (const { attrs, body } of elements(xml, 'c')) {
    if (!body) continue;
    const type = attr(attrs, 't');
    const value = [...elements(body, 'v')][0]?.body ?? '';
    const text = clean(type === 's' ? strings[Number(value)] ?? '' : type === 'inlineStr' ? richText(body) : decode(value));
    if (!text.trim()) continue;
    const { row, col } = cellRef(attr(attrs, 'r'));
    cells.set(`${row},${col}`, text);
    maxRow = Math.max(maxRow, row);
    maxCol = Math.max(maxCol, col);
  }
  const merges = [...elements(xml, 'mergeCell')].map(({ attrs }) => {
    const [from, to = from] = attr(attrs, 'ref').split(':').map(cellRef);
    return { from, to };
  });
  return { cells, merges, maxRow, maxCol };
}

/** -> [{ title, hidden, cells, merges, maxRow, maxCol }] */
export async function readWorkbook(buf) {
  const file = openZip(buf);
  const [book, rels, shared] = await Promise.all(
    ['xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/sharedStrings.xml'].map(file));
  if (!book || !rels) throw new FileError('File này không phải file Excel .xlsx hợp lệ.');

  const targets = {};
  for (const { attrs } of elements(rels, 'Relationship')) {
    const target = attr(attrs, 'Target');
    targets[attr(attrs, 'Id')] = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
  }
  const strings = [...elements(shared, 'si')].map((si) => richText(si.body));
  const sheets = await Promise.all([...elements(book, 'sheet')].map(async ({ attrs }) => {
    const xml = await file(targets[attr(attrs, '\\w+:id')]);
    return xml && {
      title: attr(attrs, 'name'), hidden: (attr(attrs, 'state') ?? 'visible') !== 'visible', ...readSheet(xml, strings),
    };
  }));
  return sheets.filter(Boolean);
}
