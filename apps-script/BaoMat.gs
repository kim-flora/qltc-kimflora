/**
 * KIM FLORA – Kiểm tra mã truy cập cho Web App Google Apps Script.
 *
 * Cài đặt (làm một lần):
 *  1. Mở dự án Apps Script đang dùng cho Kim Flora.
 *  2. Đổi tên hàm   doGet(e)  cũ thành  doGetCore(e)
 *                   doPost(e) cũ thành  doPostCore(e)
 *     (chỉ đổi tên, giữ nguyên nội dung bên trong).
 *  3. Tạo file mới "BaoMat.gs" và dán toàn bộ nội dung file này vào.
 *  4. Project Settings (bánh răng) → Script properties → Add script property:
 *        Property: KF_ACCESS_KEY
 *        Value:    <mã truy cập, ≥ 16 ký tự – bấm "Tạo mã mới" trong mục Bảo mật của app để có mã ngẫu nhiên>
 *  5. Deploy → Manage deployments → chọn bản đang dùng → Edit (bút chì)
 *     → Version: New version → Deploy.  (KHÔNG tạo deployment mới, để giữ nguyên đường dẫn.)
 *  6. Trên từng thiết bị: mở app → biểu tượng khiên → dán cùng mã → Lưu.
 *
 * Khi chưa đặt KF_ACCESS_KEY, mọi yêu cầu đều bị từ chối (an toàn mặc định).
 * Đổi mã: sửa giá trị KF_ACCESS_KEY rồi nhập mã mới trên các thiết bị – không cần deploy lại.
 */

function doGet(e) {
  if (!kfAuthorized_(e)) return kfDenied_();
  return doGetCore(e);
}

function doPost(e) {
  if (!kfAuthorized_(e)) return kfDenied_();
  return doPostCore(e);
}

function kfAuthorized_(e) {
  var expected = PropertiesService.getScriptProperties().getProperty('KF_ACCESS_KEY') || '';
  var given = String((e && e.parameter && e.parameter.key) || '');
  if (expected.length < 16 || given.length !== expected.length) return false;
  var diff = 0;
  for (var i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

function kfDenied_() {
  return ContentService
    .createTextOutput(JSON.stringify({ error: 'unauthorized' }))
    .setMimeType(ContentService.MimeType.JSON);
}
