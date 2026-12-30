// Thu nhỏ ảnh trước khi lưu: gửi nhanh trên mạng yếu, và bỏ luôn vị trí GPS trong ảnh gốc.

const MAX_SIDE = 1600;
const QUALITY = 0.82;

async function decode(file) {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

export async function shrinkPhoto(file) {
  let source;
  try {
    source = await decode(file);
  } catch {
    throw new Error('Không đọc được ảnh này. Hãy chụp lại hoặc chọn ảnh JPG/PNG.');
  }
  const width = source.naturalWidth ?? source.width;
  const height = source.naturalHeight ?? source.height;
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
  source.close?.();

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
  if (!blob) throw new Error('Không xử lý được ảnh này. Hãy chụp lại.');
  return blob;
}
