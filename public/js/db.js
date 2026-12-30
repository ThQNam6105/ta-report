// Lưu báo cáo, ảnh và lịch dạy ngay trên máy (IndexedDB). Không có gì rời máy cho tới khi bấm chép hoặc chia sẻ.

const REPORTS = {
  name: 'ta-report',
  create: (db) => ['reports', 'photos'].forEach((store) => db.createObjectStore(store, { keyPath: 'id' })),
};
// Lịch để ở kho riêng: tải lại lúc nào cũng được, nên không cần động tới kho báo cáo khi thay đổi cấu trúc.
const SCHEDULE = { name: 'ta-schedule', create: (db) => db.createObjectStore('schedule') };

const opened = new Map();

function open({ name, create }) {
  if (!opened.has(name)) {
    opened.set(name, new Promise((resolve, reject) => {
      const req = indexedDB.open(name, 1);
      req.onupgradeneeded = () => create(req.result);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        opened.delete(name);
        reject(req.error);
      };
    }));
  }
  return opened.get(name);
}

async function run(stores, mode, work, base = REPORTS) {
  const db = await open(base);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    const req = work(tx);
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('');
}

export const loadSchedule = () => run(['schedule'], 'readonly', (tx) => tx.objectStore('schedule').get('latest'), SCHEDULE);
export const storeSchedule = (data) => run(['schedule'], 'readwrite', (tx) => {
  const store = tx.objectStore('schedule');
  return data ? store.put(data, 'latest') : store.delete('latest');
}, SCHEDULE);

export const listReports = () => run(['reports'], 'readonly', (tx) => tx.objectStore('reports').getAll());
export const getReport = (id) => run(['reports'], 'readonly', (tx) => tx.objectStore('reports').get(id));
export const putReport = (report) => run(['reports'], 'readwrite', (tx) => tx.objectStore('reports').put(report));

export const getPhoto = (id) => run(['photos'], 'readonly', (tx) => tx.objectStore('photos').get(id));
export const putPhoto = (photo) => run(['photos'], 'readwrite', (tx) => tx.objectStore('photos').put(photo));

export function deletePhotos(ids) {
  if (!ids.length) return Promise.resolve();
  return run(['photos'], 'readwrite', (tx) => {
    ids.forEach((id) => tx.objectStore('photos').delete(id));
  });
}

export function deleteReport(report) {
  return run(['reports', 'photos'], 'readwrite', (tx) => {
    tx.objectStore('reports').delete(report.id);
    report.classes.flatMap((c) => c.photos).forEach((id) => tx.objectStore('photos').delete(id));
  });
}
