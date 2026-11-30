# Kim Flora – Hệ thống quản lý cửa hàng hoa

Website: **https://qltc-kimflora.vercel.app** · mật khẩu mặc định `1306` (đổi trong **Cài đặt → Đổi mật khẩu**, áp dụng cho mọi máy).

## Các trang liên kết với nhau

| Trang | Chức năng |
| --- | --- |
| **Tổng quan** | Doanh thu hôm nay/tháng, giá trị tồn kho, công nợ, đơn cần giao, hàng sắp hết, hoa tươi tồn lâu |
| **Nguyên liệu** | Danh mục: hoa tươi (giá bó), hoa lụa (giá cành), hoa sáp (giá hộp), giấy gói, ruy băng (giá cuộn), vải, kẽm (giá bó), xốp, mút, giỏ, kệ… Mỗi mục có **đơn vị mua** + **đơn vị dùng** + quy đổi (VD: 1 bó = 20 cành) |
| **Kho hàng** | Phiếu nhập nhiều dòng (tự ghi chi tiền), xuất dùng / báo hư, xem từng lô, kiểm kê, lịch sử. Xuất kho theo **nhập trước – xuất trước (FIFO)**, giá vốn đúng theo lô |
| **Mẫu sản phẩm** | Công thức bó/giỏ/hộp từ nguyên liệu → tự tính giá vốn, giá gợi ý theo biên lãi, số mẫu kho đủ làm |
| **Đơn hàng** | Tạo đơn từ mẫu, nguyên liệu lẻ, dịch vụ → **tự trừ kho**, ghi thu tiền; thu thêm, hủy đơn (hoàn kho), in bill 80mm có tên shop, SĐT, địa chỉ, QR chuyển khoản |
| **Thu chi** | Sổ quỹ theo tháng và danh mục (tiền nhà, điện, lương…) |
| **Báo cáo tháng** | Lãi/lỗ, nhập – xuất – tồn (số lượng & giá trị), dòng tiền, mẫu bán chạy, công nợ; in và xuất Excel |
| Kế hoạch · Máy tính tài chính · Cẩm nang | Công cụ hỗ trợ |
| **Cài đặt** | Thông tin shop in trên bill, tài khoản ngân hàng, đổi mật khẩu, tự khóa, chuyển dữ liệu từ bản Google Sheets cũ |

## Kiến trúc

- Giao diện: một file `index.html` (Tailwind biên dịch sẵn, không framework), host trên Vercel.
- Dữ liệu: **Supabase (PostgreSQL)**, các bảng tiền tố `kf_`. Mọi nghiệp vụ kho/đơn chạy trong hàm của cơ sở dữ liệu (`kf_receive`, `kf_consume`, `kf_create_order`, `kf_cancel_order`, `kf_adjust`, `kf_stock_report`…) nên luôn nhất quán khi nhiều máy dùng cùng lúc.
- Bảo mật: đăng nhập Supabase Auth (một tài khoản cửa hàng); Row Level Security chỉ cho tài khoản thuộc `kf_members` đọc/ghi; người chưa đăng nhập không đọc được gì. Content-Security-Policy, SRI, tự khóa khi không dùng, giới hạn nhập sai mật khẩu.

## Sửa mã nguồn

```bash
npm install
npm run build   # gộp src/ thành index.html
```

| Thư mục / file | Nội dung |
| --- | --- |
| `src/app.html` | Khung trang và các hộp thoại |
| `src/js/01-core.js` | Cấu hình Supabase, tiện ích, đăng nhập, gọi API |
| `src/js/02-state.js` | Danh mục mặc định (nhóm nguyên liệu, đơn vị, kênh bán…), tải dữ liệu, điều hướng |
| `src/js/10…50-*.js` | Từng trang |
| `src/js/99-init.js` | Khởi động, sự kiện |
| `src/guide.html`, `src/calculator.html` | Cẩm nang, máy tính tài chính |

Quên mật khẩu: đặt lại trong Supabase (SQL) cho tài khoản `kimflora.shop@example.com` – mật khẩu lưu dạng `kf1.` + SHA-256 của `kimflora-erp:v1:<mật khẩu>`.
