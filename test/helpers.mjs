import { deflateRawSync } from 'node:zlib';

/** Dựng một tab từ các hàng chữ. `merges`: [[hàng1, cột1, hàng2, cột2]] đếm từ 1. */
export function sheet(title, rows, { hidden = false, merges = [] } = {}) {
  const cells = new Map();
  rows.forEach((row, r) => row.forEach((text, c) => {
    if (text) cells.set(`${r + 1},${c + 1}`, text);
  }));
  return {
    title, hidden, cells, maxRow: rows.length, maxCol: Math.max(...rows.map((r) => r.length)),
    merges: merges.map(([r1, c1, r2, c2]) => ({ from: { row: r1, col: c1 }, to: { row: r2, col: c2 } })),
  };
}

/** File zip tối giản để thử bộ đọc .xlsx; bỏ trống mã kiểm tra vì bộ đọc không dùng tới. */
export function zip(files) {
  const parts = [];
  const index = [];
  let at = 0;
  Object.entries(files).forEach(([name, text], i) => {
    const raw = Buffer.from(text);
    const deflated = i % 2 === 0; // xen kẽ nén và không nén để thử cả hai
    const data = deflated ? deflateRawSync(raw) : raw;
    const path = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(path.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(deflated ? 8 : 0, 10);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt16LE(path.length, 28);
    entry.writeUInt32LE(at, 42);
    parts.push(local, path, data);
    index.push(entry, path);
    at += 30 + path.length + data.length;
  });
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(at, 16);
  const all = Buffer.concat([...parts, ...index, end]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.byteLength);
}
