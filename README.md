# TA's tools

Báo cáo lớp học và tính lương cho trợ giảng.

Trang web gồm hai phần dùng chung một lịch dạy:

- **Báo cáo**: chụp ảnh lớp, ghi tình hình và xuất báo cáo để dán vào nhóm Zalo.
- **Tính lương**: cộng số tiết và tiền theo tuần hoặc tháng từ lịch dạy.

Dùng được trên máy tính và điện thoại.

## Nối lịch làm

Vào **Cài đặt → Lịch làm**, dán link Google Sheet rồi chọn tên của mình. Sheet cần mở cho người có link xem; không cần quyền sửa hay đăng nhập. Không có link thì mở file `.xlsx` trên máy.

- **Tự cập nhật**: app tải lịch mới mỗi lần mở, khi quay lại app và 10 phút một lần lúc đang mở. Mỗi lần khoảng 1–2 MB. App đóng thì không tải; mất mạng thì dùng bản đã lưu.
- **Báo thay đổi**: có tuần mới, thêm hoặc bỏ ca, đổi giờ, đổi lớp, đổi GVNN đều hiện ở đầu trang chính cho tới khi bấm **Đã xem**.
- **Đủ các tuần**: app đọc cả tab đang ẩn, nên xem lại được tuần cũ và tính được lương cả tháng.

## Báo cáo

1. Chạm vào ca dạy **hôm nay** để tạo báo cáo, điền sẵn ngày, trường, GVNN và lớp. Ca ngày trước ghi **Đã quá hạn**, ca ngày sau ghi **Chưa đến hạn** và không tạo được. Báo cáo đã điền dở thì mở, sửa và xuất lúc nào cũng được; báo cáo chưa điền gì mà qua ngày thì app tự xóa.
2. Mỗi lớp: 2 ảnh, số học sinh, không khí lớp, thiết bị. Trên máy tính có thể kéo thả ảnh hoặc dán bằng Ctrl+V.
   - **Có sĩ số**: nhập hiện diện và sĩ số; có bạn vắng thì ghi đủ tên từng bạn.
   - **Chỉ hiện diện**: dùng khi không nắm sĩ số.
3. **Xem lại và xuất**: còn mục nào chưa làm thì app liệt kê và khóa các nút xuất. Đủ rồi thì bấm **Chép nội dung**, dán vào nhóm Zalo, quay lại bấm **Chép ảnh ghép**, dán tiếp.

Nếu Zalo trên điện thoại không cho dán ảnh, dùng nút **Chia sẻ ảnh sang Zalo** hoặc **Tải ảnh về máy**.

**Tên GVNN** lấy từ ca dạy cùng ngày, cùng trường, cùng giờ. Danh xưng sửa theo cách ghi nhiều nhất trong lịch, lỗi gõ sửa theo tab danh sách GVNN; app luôn ghi rõ khi đã sửa. Lịch đổi GVNN thì báo cáo chưa xuất đổi theo, trừ khi bạn đã tự sửa tên.

Màu giao diện: sáng là cam và trắng, tối là cam và xanh đen. App theo chế độ của máy; muốn cố định thì chọn trong Cài đặt.

## Tính lương

Nhập đơn giá một lần trên mỗi thiết bị. Tiền một tiết = số phút × đơn giá giờ ÷ 60, mặc định 35 phút cho lớp 1–5 và 45 phút cho lớp 6–9. Trong chế độ **Tuần**, bỏ chọn tiết không dạy để tính lại. Tuần vắt qua hai tháng được tách theo ngày dạy. Mục **Nên xem lại** liệt kê những chỗ lịch ghi chưa rõ.

## Dữ liệu

Trang web không có máy chủ lưu trữ. Báo cáo, ảnh, lịch và đơn giá nằm trong trình duyệt của từng thiết bị, nên:

- Dữ liệu trên điện thoại không tự hiện trên máy tính.
- Xóa dữ liệu trình duyệt là mất báo cáo.
- Người khác mở cùng địa chỉ web không thấy dữ liệu của bạn.

**Kho mã này công khai.** Đừng đưa link sheet, file lịch, tên đồng nghiệp hay đơn giá vào đây. `.gitignore` đã chặn `*.xlsx` và `*.csv`.

Ảnh được thu nhỏ còn tối đa 1600 px và bỏ vị trí GPS.

## Phát triển

```powershell
npm run dev
```

Mở http://localhost:5180. Chạy kiểm tra bằng `npm test`.

Mỗi lần đẩy lên nhánh `main`, Vercel chạy kiểm tra rồi đưa thư mục `public` lên mạng theo `vercel.json`; kiểm tra không đạt thì bản cũ vẫn chạy. Thêm tệp mới vào `public/js` thì thêm cả vào `SHELL` trong `public/sw.js` để dùng được khi mất mạng.

| Tệp trong `public/js` | Việc |
| --- | --- |
| `app.js` | Trang chính, soạn và xuất báo cáo, cài đặt |
| `pay-screen.js`, `pay.js` | Màn hình tính lương; công thức |
| `schedule.js` | Hiểu cấu trúc lịch: ca dạy, tên GVNN, thay đổi giữa hai bản |
| `schedule-store.js`, `schedule-panel.js` | Tải và lưu lịch; lịch trên trang chính |
| `xlsx.js` | Đọc file Excel |
| `text.js` | Mẫu tin nhắn, kiểm tra mục thiếu |
| `export.js` | Ghép ảnh, chép, tải, chia sẻ |
| `settings.js`, `db.js` | Lưu trong trình duyệt |

App nhận ra lịch qua các ô `Time`, `T.A`, `GVBN` ở cột B, thứ `MON`, `TUE`… ở hàng tiêu đề, và khoảng ngày trong tên tab như `LỊCH WEEK 18 (28/12 - 02/01)`. Trung tâm đổi các chữ này thì sửa `schedule.js`.
