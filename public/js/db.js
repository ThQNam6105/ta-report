// Lưu báo cáo và ảnh ngay trên điện thoại (IndexedDB). Không có gì rời máy cho tới khi bấm gửi.

const DB_NAME = 'ta-report';
const DB_VERSION = 1;
let opening;

function open() {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('reports', { keyPath: 'id' });
      req.result.createObjectStore('photos', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      opening = undefined;
      reject(req.error);
    };
  });
  return opening;
}

async function run(stores, mode, work) {
  const db = await open();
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
