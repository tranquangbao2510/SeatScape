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
