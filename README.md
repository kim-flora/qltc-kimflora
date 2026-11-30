# Kim Flora – Quản lý & kế hoạch kinh doanh

Ứng dụng web một file (`index.html`) cho tiệm hoa: kế hoạch tuần/tháng/năm, kho sỉ – lẻ, tính giá mẫu, mã sản phẩm, đơn hàng & in bill VietQR, sổ quỹ & lãi lỗ, máy tính tài chính và cẩm nang. Dữ liệu lưu trên trình duyệt và tự đồng bộ với Google Sheets qua Google Apps Script.

## Dùng ngay

Mở `index.html` (hoặc bản đã đăng trên GitHub Pages/Vercel). Không cần cài đặt gì.

## Sửa giao diện / mã nguồn

`index.html` là **file được build ra** – đừng sửa trực tiếp, hãy sửa trong `src/` rồi build lại:

| File | Nội dung |
| --- | --- |
| `src/app.html` | Khung trang, các trang Kế hoạch / Bán hàng / Kho, hóa đơn |
| `src/guide.html` | Nội dung Cẩm nang tài chính |
| `src/calculator.html` | Máy tính tài chính |
| `src/app.js` | Toàn bộ logic (cấu hình shop, ngân hàng, kênh bán ở đầu file – `CONFIG`) |
| `src/defaults.js` | Dữ liệu mẫu khi máy chưa có dữ liệu |
| `src/styles.css` | Tailwind + các lớp dùng chung (`.card`, `.btn-primary`, `.input`…) |

```bash
npm install
npm run build   # tạo lại index.html (Tailwind được biên dịch sẵn, nhúng thẳng vào file)
```

## Lưu ý bảo mật

- Mã PIN chỉ khóa nhanh giao diện trên máy, **không** bảo vệ dữ liệu: ai có file vẫn đọc được mã nguồn.
- Đường dẫn Google Apps Script nằm trong mã nguồn; ai biết đường dẫn đều có thể đọc/ghi dữ liệu Sheets (gồm tên, SĐT khách). Nên thêm kiểm tra khóa bí mật trong Apps Script nếu trang được chia sẻ công khai.
