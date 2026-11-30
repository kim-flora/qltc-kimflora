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

## Bảo mật

| Lớp | Cách hoạt động |
| --- | --- |
| **Mã truy cập Google Sheets** | Mỗi lần đọc/ghi đều gửi kèm `?key=…`. Apps Script từ chối nếu sai mã, nên người lạ có đường dẫn cũng không đọc/ghi được dữ liệu. **Cần cài phía Google** (bên dưới). |
| **PIN theo thiết bị** | Mỗi máy đặt PIN riêng (≥ 6 ký tự), lưu dạng băm PBKDF2-SHA256 210.000 vòng + salt. PIN mặc định `1306` chỉ dùng tới khi đặt PIN riêng. Sai 5 lần → tạm khóa 30 giây, tăng dần tới 15 phút. |
| **Tự khóa** | Khóa sau 5/15/30/60 phút không thao tác; nội dung phía sau màn khóa bị vô hiệu (`inert`). |
| **Content-Security-Policy** | Chỉ cho chạy đúng script của app (theo mã băm SHA-256, tự tính khi build) và thư viện Excel, nên mã độc chèn vào dữ liệu không chạy được. |
| **SRI** | Font Awesome và thư viện Excel tải từ CDN có kiểm tra mã băm; file trên CDN bị sửa sẽ bị chặn. |
| **Riêng tư** | Mã QR chỉ gửi mã đơn sang vietqr.io (không gửi tên khách); không gửi Referer. |
| **Xóa dữ liệu thiết bị** | Mục Bảo mật → xóa toàn bộ dữ liệu, PIN, mã truy cập trên trình duyệt (khi máy dùng chung / bị mất). |

### Bật mã truy cập cho Google Sheets (bắt buộc để dữ liệu thật sự được bảo vệ)

1. Trong app: biểu tượng **khiên** → **Tạo mã mới** (mã đã được sao chép).
2. Mở dự án Apps Script: đổi tên `doGet` → `doGetCore`, `doPost` → `doPostCore`, rồi thêm file [`apps-script/BaoMat.gs`](apps-script/BaoMat.gs).
3. Project Settings → Script properties → thêm `KF_ACCESS_KEY` = mã vừa tạo.
4. Deploy → Manage deployments → Edit → *New version* → Deploy (giữ nguyên đường dẫn).
5. Trong app bấm **Lưu** mã; trên các thiết bị khác dán cùng mã vào mục Bảo mật.

Trước bước 4, Apps Script cũ bỏ qua tham số `key` nên app vẫn đồng bộ bình thường; sau bước 4 chỉ thiết bị có mã mới truy cập được.

### Giới hạn còn lại

- Dữ liệu trên trình duyệt (localStorage) chưa mã hóa: ai dùng được máy đã mở khóa vẫn đọc được bằng công cụ dành cho nhà phát triển. Hãy khóa máy/điện thoại và dùng “Xóa dữ liệu trên máy này” khi cần.
- Mã truy cập lưu trên từng thiết bị; nếu nghi lộ, tạo mã mới và đổi `KF_ACCESS_KEY`.
- Trang phải mở qua `https://` (GitHub Pages, Vercel…) để PIN riêng hoạt động.
