# Quyết định kỹ thuật

## 22/12/2026, T0

**Phiên bản đã khoá**

| Phần | Phiên bản | Ghi chú |
|---|---|---|
| React, React DOM | 19.3.1 | Fiber 9.8.2 nhận React từ 19 tới dưới 19.4 |
| Three.js | 0.188.0 | |
| React Three Fiber, drei | 9.8.2, 10.7.9 | drei 10 đi với Fiber 9 |
| Vite, Vitest | 8.4.5, 5.1.2 | |
| TypeScript | 6.0.3 | Không dùng 7.x: typescript-eslint 8.77 chỉ hỗ trợ dưới 6.1 |
| Spring Boot | 4.2.1 | Cần Java 17 trở lên |
| Java | biên dịch cho 21 | Chạy được bằng JDK 21 hoặc 25 |
| PostgreSQL | 17 | Test dùng 17.12 |
| Flyway, driver PostgreSQL | theo Spring Boot | Không tự đặt phiên bản riêng |

**Không dùng Docker, không dùng Testcontainers (khác mục 4.3 của kế hoạch).** Máy phát triển chưa có Docker và WSL, nhưng đã có PostgreSQL 17. Database của dự án là một cụm PostgreSQL riêng trong `.pgdata`, cổng 5433. Test dùng `embedded-postgres`, cũng là PostgreSQL thật. Cái giá: mỗi máy phải cài PostgreSQL 17 và khai báo `PG_BIN`.

**Frontend gọi API qua proxy của Vite.** Trình duyệt chỉ thấy một địa chỉ nên không cần cấu hình CORS lúc phát triển. Khi triển khai (T10) cần làm điều tương tự ở máy chủ.

**Một file `.env` ở thư mục gốc** cho cả database, backend và frontend, để không phải khai báo một giá trị ở nhiều nơi.

**Dùng `JdbcClient`, chưa thêm JPA.** T0 chỉ có một câu truy vấn. Quyết định lại ở T1 khi có bảng thật.

## 22/12/2026, T1

**Giữ `JdbcClient`, không thêm JPA.** Các phần khó sắp tới (ghi hàng loạt ghế, khoá dòng khi giữ ghế) cần kiểm soát chính xác câu SQL. Cái giá: tự viết phần chuyển dòng dữ liệu thành đối tượng.

**Cấu hình phòng là file JSON trong `backend/src/main/resources/venues`.** Mỗi lần khởi động, backend sinh lại ghế và làm database khớp theo: ghế còn trong cấu hình giữ nguyên id, ghế thừa bị xoá. Từ T6, `session_seats` phải có khoá ngoại tới `seats` và không dùng `ON DELETE CASCADE`, để không xoá được ghế đã gắn với suất chiếu.

**Đường dẫn API là `/api/venues/{code}/layout`,** vì suất chiếu tới T6 mới có. Khi đó thêm `/api/sessions/{id}/layout` theo kế hoạch, dùng lại phần trả lời này. Bảng `venues` có thêm cột `code` (tên file) để làm địa chỉ ổn định.

**Cấu hình có thêm `eyeHeight` và `aisleWidth`** so với ví dụ ở mục 5.2. API trả thêm `tiers` (bậc sàn) để frontend không phải suy ngược từ vị trí ghế.

**Quy ước mã ghế:** hàng A gần màn hình nhất, ghế số 1 ở bên trái khi ngồi nhìn lên màn hình. `seats.y` là độ cao sàn, mắt người ngồi ở `y + eyeHeight`.

**Hình ghế tách khỏi vị trí ghế.** `SeatModel` trong `frontend/src/venue/scene/seatModel.ts` (tải ở `useSeatModel.ts`) chỉ gồm hình và chất liệu. Đổi hình ghế không đụng tới bộ sinh ghế hay API. Quy ước cho model ghi ngay trong file đó.

**Vỏ phòng do frontend tự tính** từ vùng ghế và màn hình, vì tường và đèn chỉ để trang trí, không ảnh hưởng chấm điểm hay đặt vé.

## 22/12/2026, model ghế

**Ghế dựng bằng script Blender (`models/seat.py`), không nặn tay.** Muốn đổi thì sửa số rồi chạy lại, và Git thấy được đã sửa gì. Cái giá: khó làm các chi tiết tự do như vải nhăn.

**Tối đa 800 tam giác một ghế,** có test giữ giới hạn này. Bản hiện tại có 652, ghế khối cũ có 960. Phòng 2.000 ghế là hơn 1,3 triệu tam giác, vẫn hai lần vẽ cho toàn bộ ghế.

**Bóng ở khe kẽ được tính sẵn trong Blender và lưu vào màu của từng đỉnh,** nên lúc chạy web không tốn thêm phép tính hay ảnh nào. Cái giá: bóng này không đổi khi đèn trong phòng đổi.

**Vải và khung là hai phần riêng,** để T2 đổi màu ghế đang chọn mà chỉ đụng phần vải.

**Không tải được model thì dùng lại ghế khối,** vì hình ghế không đáng để làm hỏng việc đặt vé.
