# Shop hoa Trâm Đặng – Quản lý cửa hàng hoa & cho thuê xe

Bản sao hệ thống Kim Flora, đã đổi thông tin cho **Shop hoa Trâm Đặng** (MST 066189008377 · 203 Nguyễn Thái Bình, phường Tân Lập, Đắk Lắk · 0848 361 089), màu xanh dương – xanh lá, và có thêm phần **cho thuê xe** quản lý riêng.

## Các trang

| Nhóm | Trang | Chức năng |
| --- | --- | --- |
| | **Tổng quan** | Doanh thu hôm nay/tháng, tồn kho, công nợ, đơn cần giao, **xe đang cho thuê / sắp trả** |
| Bán hàng | Đơn hàng · Mẫu sản phẩm | Tạo đơn tự trừ kho, in bill, công thức mẫu và giá vốn |
| Kho | Nguyên liệu · Kho hàng | Nhập kho (tự ghi chi), xuất dùng / báo hư, FIFO, kiểm kê → tự tính tồn và hư hao |
| Tài chính | Thu chi · Báo cáo tháng | Sổ quỹ cửa hàng hoa, lãi lỗ, nhập – xuất – tồn |
| **Cho thuê xe** | **Hợp đồng thuê xe** | Lập hợp đồng (khách, CCCD, GPLX, xe, ngày nhận – trả, giá ngày/tháng, cọc, giấy tờ thế chấp), giao xe, nhận lại xe (tính lại ngày, phụ phí, hoàn cọc), thu tiền nhiều lần, **in hợp đồng A4**, cảnh báo quá hạn, chặn trùng lịch một xe |
| | **Danh sách xe** | Biển số, giá thuê ngày/tháng, tình trạng (trống / đang thuê / bảo dưỡng), ghi chi phí xe (bảo dưỡng, sửa chữa, bảo hiểm, đăng kiểm…) |
| | **Báo cáo thuê xe** | Mỗi tháng: số xe cho thuê, số hợp đồng, doanh thu (chia theo số ngày thuê trong tháng), tiền thực thu, chi phí, lãi, công suất từng xe, công nợ; in và xuất Excel |
| Tiện ích | Kế hoạch · Máy tính tài chính · Cẩm nang | |
| Hệ thống | Cài đặt | Thông tin shop in trên bill/hợp đồng, người đại diện, điều khoản hợp đồng, đổi mật khẩu |

Tiền thuê xe **không** cộng vào sổ Thu chi và báo cáo lãi lỗ của cửa hàng hoa (làm riêng cho dễ quản lý).

## Cài đặt lần đầu (repo GitHub mới + Supabase mới)

1. **Supabase**: tạo project mới → *SQL Editor* → dán toàn bộ `supabase/schema.sql` → **Run**.
   File này tạo bảng, hàm, quyền bảo mật và tài khoản đăng nhập của cửa hàng (mật khẩu ban đầu **1089**).
2. **Lấy khóa kết nối**: Supabase → *Project Settings → API* (hoặc *Connect*): chép **Project URL** và **Publishable key** (`sb_publishable_…`) vào `site.config.json`:
   ```json
   { "supabaseUrl": "https://<mã-project>.supabase.co", "supabaseKey": "sb_publishable_…", "shopEmail": "tramdang.shop@example.com" }
   ```
3. **Build**: `npm install && npm run build` → tạo lại `index.html` (đã gắn đúng địa chỉ Supabase vào trang và chính sách bảo mật CSP).
4. **GitHub + Vercel**: đẩy thư mục này lên repo mới, import vào Vercel (cấu hình đã có trong `vercel.json`, không cần build trên Vercel).
5. Mở trang, đăng nhập bằng **1089** → **Cài đặt → Đổi mật khẩu** ngay; điền ngân hàng (để in QR trên bill) nếu cần.

> Nếu bước tạo tài khoản trong SQL báo lỗi: vào *Authentication → Users → Add user*, email `tramdang.shop@example.com`, mật khẩu `kf1.QqO0a5Gx3jPEd-wWcNbr6GpHRDnHCqeL7sN4KKkpFGY` (chính là "1089" đã mã hóa), bật *Auto confirm*; rồi chạy `insert into public.kf_members (user_id) select id from auth.users where email = 'tramdang.shop@example.com';`

## Sửa mã nguồn

| File | Nội dung |
| --- | --- |
| `site.config.json` | Địa chỉ + khóa Supabase của cửa hàng |
| `supabase/schema.sql` | Toàn bộ cơ sở dữ liệu |
| `src/app.html` | Khung trang và các hộp thoại |
| `src/js/01-core.js` … `50-*.js` | Lõi, kho, đơn hàng, thu chi, báo cáo |
| `src/js/60-rentals.js` | Cho thuê xe: xe, hợp đồng, thu tiền, chi phí, báo cáo, in hợp đồng |
| `src/js/99-init.js` | Khởi động, sự kiện |

Quên mật khẩu: đặt lại trong Supabase cho tài khoản `tramdang.shop@example.com` – mật khẩu lưu dạng `kf1.` + SHA-256 (base64url) của `tramdang-erp:v1:<mật khẩu>`.
