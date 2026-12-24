# Kiểm tra bảo mật

Rà ngày 24/12/2026 trên bản chạy trong máy cloud, bằng cách đọc code và gửi yêu cầu xấu thật vào backend. Đây là rà soát cơ bản do AI làm, không phải kiểm thử của chuyên gia bảo mật.

## Lỗi tìm được và đã sửa

| Lỗi cũ | Trước khi sửa | Sau khi sửa |
|---|---|---|
| Backend đọc hết yêu cầu vào bộ nhớ rồi mới kiểm tra, kể cả yêu cầu của khách chưa đăng nhập | 24 yêu cầu cùng lúc, mỗi cái 12 hoặc 50 MB, một nửa từ khách, một nửa từ người đã đăng nhập: backend dùng 4,1 GB, báo hết bộ nhớ, bận 38 giây | Quá 64 KB thì nhận 413 ngay. Cùng 24 yêu cầu đó: bộ nhớ đứng yên ở 280 MB, xong trong 1 giây |
| Một địa chỉ mạng tạo bao nhiêu tài khoản cũng được | 459 tài khoản trong 10 giây | 30 tài khoản trong 15 phút, sau đó nhận 429 |

Hai chỗ này có test. Hai mức giới hạn nằm trong `backend/src/main/resources/application.yml`.

## Đã thử và không thấy lỗi

| Phần | Đã thử |
|---|---|
| Xem đơn và vé của người khác | Nhận 404, giống hệt đơn không tồn tại. Chưa đăng nhập thì nhận 401 |
| Trang quản trị | Khách nhận 401, người dùng thường nhận 403, ở cả sáu API. Viết đường dẫn lắt léo (`//`, `..`, `%2F`, `;`, chữ hoa) cũng không lọt |
| Nhân viên soát vé | Test tự đi qua mọi API quản trị đang có: nhân viên chỉ gọi được phần soát vé, còn lại nhận 403. Gỡ quyền thì phiên đang mở nhận 401 ngay |
| Tự nâng quyền | Gửi kèm `role: ADMIN` lúc đăng ký thì vẫn là người dùng thường |
| Sửa giá, mua ghế người khác đang giữ | Nhận 409, không có đơn nào được tạo |
| Mã QR | Chỉ chủ đơn thấy. Danh sách đơn của quản trị không có mã này |
| Soát vé | Khách nhận 401, người mua nhận 403, thiếu mã CSRF nhận 403, và vé không bị ghi là đã dùng. Mã QR lạ, rất dài hay có ký tự NUL thì chỉ báo là không có vé này |
| Dò email qua thời gian đăng nhập | Email có thật 84,3 đến 85,2 ms, không có thật 84,3 ms |
| Phiên đăng nhập | Mã phiên tự đặt không được chấp nhận. Đăng xuất xong thì phiên cũ hết dùng được. Cookie có `HttpOnly`, `SameSite=Lax` |
| CSRF, CORS | Thiếu hoặc sai mã thì nhận 403. Backend không cho trang web khác đọc câu trả lời |
| Dữ liệu sai kiểu, quá lớn, chèn SQL, ký tự NUL, JSON lồng 5.000 lớp | Nhận 400 hoặc 401, không có lỗi 500 |
| Chèn mã vào trang | Frontend không có chỗ nào ghi thẳng HTML, React tự thoát ký tự |
| Bí mật trong repo | Quét cả lịch sử Git, không thấy API key, khoá riêng hay file `.env` |
| Thư viện có lỗ hổng đã công bố | 60 thư viện Java và 315 gói npm, đối chiếu với cơ sở dữ liệu [OSV](https://osv.dev) ngày 24/12/2026: không có. `npm audit` cũng không báo gì |

Giới hạn số lần nhập sai mật khẩu đã làm từ trước, xem [STATUS.md](STATUS.md).

## Phải làm trước khi đưa lên mạng

App đang chạy trên máy nên chưa cần, nhưng khi triển khai (T10) thì phải có:

- HTTPS, và cookie đăng nhập có thêm `Secure`.
- Backend phải biết địa chỉ thật của người dùng khi đứng sau máy chủ khác, vì mọi giới hạn số lần đều đếm theo địa chỉ này. Chạy trên máy thì mọi người đi qua Vite nên bị tính chung một địa chỉ.
- Máy chủ phát giao diện phải gửi `Content-Security-Policy` và chặn trang khác nhúng app vào khung.
- Đối chiếu lại thư viện với OSV, vì lỗ hổng mới được công bố liên tục.
