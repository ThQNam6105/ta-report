# Báo cáo lớp học

Trang web giúp trợ giảng chụp ảnh lớp, ghi tình hình và xuất báo cáo để dán vào nhóm Zalo. Dùng được trên máy tính và điện thoại.

## Cách dùng

1. **Tạo báo cáo**: chọn ngày, trường, giáo viên nước ngoài.
2. **Thêm lớp**: 2 ảnh, số học sinh, không khí lớp, thiết bị. Trên máy tính có thể kéo thả ảnh hoặc dán bằng Ctrl+V.
3. **Xem lại và xuất**: bấm **Chép nội dung**, dán vào nhóm Zalo, quay lại bấm **Chép ảnh ghép**, dán tiếp.

Ảnh có hai kiểu: ghép mọi lớp thành một tấm (dán một lần), hoặc chép từng ảnh. Nếu Zalo trên điện thoại không cho dán ảnh, dùng nút **Chia sẻ ảnh sang Zalo** hoặc **Tải ảnh về máy**.

## Dữ liệu

Trang web không có máy chủ lưu trữ. Báo cáo và ảnh nằm trong trình duyệt của từng thiết bị, nên:

- Báo cáo soạn trên điện thoại không tự hiện trên máy tính.
- Xóa dữ liệu trình duyệt là mất báo cáo.
- Người khác mở cùng địa chỉ web không thấy báo cáo của bạn.

Ảnh được thu nhỏ còn tối đa 1600 px và bỏ vị trí GPS.

## Phát triển

```powershell
npm run dev
```

Mở http://localhost:5180. Chạy kiểm tra bằng `npm test`.

Mỗi lần đẩy lên nhánh `main`, `.github/workflows/deploy.yml` chạy kiểm tra rồi đưa thư mục `public` lên GitHub Pages. Thư mục `public` là web tĩnh, có thể đặt ở bất kỳ dịch vụ nào có HTTPS.

| Tệp | Việc |
| --- | --- |
| `public/js/app.js` | Các màn hình |
| `public/js/text.js` | Mẫu tin nhắn, kiểm tra mục thiếu |
| `public/js/export.js` | Ghép ảnh, chép, tải, chia sẻ |
| `public/js/settings.js` | Câu mẫu, danh sách trường/lớp đã nhớ |
| `public/js/db.js` | Lưu báo cáo và ảnh trong trình duyệt |
