# SeatScape

Ứng dụng web đặt vé có chọn ghế 3D. Bấm vào một ghế là ngồi thử được ở đúng chỗ đó, thấy sân khấu trông ra sao và ghế được mấy điểm, rồi mới giữ ghế và mua vé.

![Ngồi thử ở hàng J, ghế 14 của Nhà hát Sóng Đêm](docs/anh/ngoi-thu.jpg)

Đây là dự án học tập. Sự kiện, nơi diễn đều tự đặt ra, thanh toán là mô phỏng, chưa đưa lên mạng.

**Xem thêm:** [sơ đồ hệ thống](docs/SO_DO.md) · [quyết định kỹ thuật](docs/DECISIONS.md) · [tiến độ và việc còn nợ](docs/STATUS.md) · [API](docs/openapi.yaml) · [tuỳ chỉnh phòng, giá, AI](docs/TUY_CHINH.md)

## Làm được gì

**Thấy trước góc nhìn từ mọi ghế.** Cùng một phòng phim, ghế G8 được 100 điểm, ghế A1 được 74 điểm. Điểm tính từ khoảng cách hoặc cỡ màn hình, độ lệch, độ ngước và độ che khuất, luôn kèm lý do.

| Ghế G8, 100 điểm | Ghế A1, 74 điểm |
|---|---|
| ![Màn hình nhìn từ ghế G8, chính giữa](docs/anh/rap-g8.jpg) | ![Màn hình nhìn từ ghế A1, xiên hẳn về một bên](docs/anh/rap-a1.jpg) |

**Sơ đồ 2D dùng chung dữ liệu với phòng 3D,** tô màu theo giá hoặc theo điểm, chọn ghế được chỉ bằng bàn phím.

| Theo giá | Theo điểm |
|---|---|
| ![Sơ đồ 2D tô màu theo giá, đang chọn hai ghế](docs/anh/so-do-gia.jpg) | ![Sơ đồ 2D tô màu theo điểm tầm nhìn](docs/anh/so-do-diem.jpg) |

**Tư vấn ghế cho cả nhóm.** Cho biết mấy người, bao nhiêu tiền, thích ngồi chỗ nào, app đưa ra tối đa ba nhóm ghế. Bật Gemini thì gõ được một câu tiếng Việt thay cho bộ lọc. AI chỉ đọc câu, còn chọn ghế là việc của thuật toán, nên AI không bịa ra ghế hay giá được.

**Giữ ghế 10 phút, không bán trùng.** Người khác lấy mất ghế thì màn hình báo sau vài giây. Mua xong mỗi ghế có một vé kèm mã QR.

| Gợi ý cho 4 người, 4 triệu đồng | Ghế vừa bị người khác lấy |
|---|---|
| ![Hộp tư vấn với ba lựa chọn](docs/anh/tu-van.jpg) | ![Thông báo ghế vừa có người khác lấy](docs/anh/mat-ghe.jpg) |

**Ban tổ chức tự chỉnh sân ngoài trời:** số khu, số hàng, số ghế, lối đi, vị trí và giá, có xem trước. Sơ đồ bỏ mất ghế đang giữ hoặc đã bán thì không lưu được.

| Trang chỉnh sơ đồ | Sân Bến Gió, 952 ghế |
|---|---|
| ![Trang chỉnh sơ đồ sân ngoài trời](docs/anh/quan-tri.jpg) | ![Sân ngoài trời trong cảnh 3D](docs/anh/ngoai-troi.jpg) |

**Dùng được trên điện thoại.** Ảnh chụp ở khổ 360 x 640.

![Trang chủ, sơ đồ 2D, ngồi thử và giữ ghế trên điện thoại](docs/anh/dien-thoai.jpg)

## Kiến trúc

```mermaid
flowchart LR
  web["Trình duyệt<br/>React, Three.js"] -->|"/api"| api["Backend<br/>Spring Boot"]
  api -->|"SQL"| db[("PostgreSQL 17")]
  api -.->|"một câu, tắt được"| ai["Gemini"]
```

Backend sinh ghế từ một file cấu hình, chấm điểm rồi lưu vào database. Phòng 3D, sơ đồ 2D, tư vấn và đặt vé đều đọc từ đó. Sơ đồ đầy đủ về kiến trúc, dữ liệu và giữ ghế: [docs/SO_DO.md](docs/SO_DO.md).

| Phần | Công nghệ |
|---|---|
| Giao diện | React 19, TypeScript, Vite, Three.js, React Three Fiber |
| Backend | Spring Boot 4.2, Java 21, Flyway |
| Database | PostgreSQL 17 |
| Model ghế | Dựng bằng script Blender |
| Test | JUnit và PostgreSQL thật, Vitest, Playwright |

| Thư mục | Nội dung |
|---|---|
| `frontend/` | Giao diện, test trên trình duyệt, chương trình đo FPS |
| `backend/` | API, migration database, cấu hình phòng, sự kiện và công thức điểm |
| `models/` | Script Blender dựng ghế |
| `scripts/` | Bật, tắt database trên máy |
| `docs/` | Sơ đồ, quyết định kỹ thuật, tiến độ, kết quả đo |

## Kết quả đo

| Đo gì | Kết quả | Điều kiện |
|---|---|---|
| 200 người cùng lúc giành một ghế | Đúng 1 người được, 199 người nhận 409 | Test qua API, PostgreSQL thật |
| Một yêu cầu trả tiền gửi 200 lần cùng lúc | 1 đơn | Như trên |
| Độ mượt cảnh 3D, 2.059 ghế | 60 FPS, chạm trần của màn hình 60 Hz | Laptop Ryzen 5 3450U, đồ hoạ tích hợp, 1920 x 1080, đo với **mẫu ghế cũ** |
| AI hiểu câu tiếng Việt | Đo hai lần: 58 rồi 59 trên 60 câu đúng hết mọi trường | `gemini-3.5-flash-lite`. Câu do ChatGPT và Gemini viết. [Chi tiết](docs/danh-gia-ai.md) |
| Điểm ghế app gợi ý so với chọn ngẫu nhiên cùng giá | Hơn 6,7 đến 11,7 điểm trên 100 | 300 phòng giả lập, nhóm ngồi liền. [Chi tiết](docs/danh-gia-goi-y.md) |
| Test tự động | 251 test backend, 201 test giao diện, 32 test trên trình duyệt đều qua | Chạy trên Linux ngày 24/12/2026 |

**Đọc các số này cần nhớ:**

- App chọn ghế theo chính công thức điểm của nó nên có lợi sẵn khi so điểm. Trọng số do dự án tự chọn, chưa khảo sát người xem thật.
- Mẫu ghế đã đổi và sân ngoài trời mới thêm sau lần đo FPS, chưa đo lại.
- Cảm ứng và khổ điện thoại mới thử trên trình duyệt giả lập, chưa thử trên điện thoại thật.
- Góc nhìn là mô phỏng từ kích thước phòng, không xét khán giả đứng dậy, loa hay cột che.
- Các việc còn nợ khác nằm trong [docs/STATUS.md](docs/STATUS.md).

## AI được dùng thế nào khi làm dự án

Code, test và tài liệu trong repo do công cụ AI viết: Claude Code viết phần lớn, ChatGPT (Codex) và Gemini (Antigravity) viết vài phần nhỏ và soi lỗi chéo. Chủ dự án đặt đề bài, chọn phạm vi, chốt các quyết định và duyệt kết quả. Phần nào đã được soi chéo, phần nào chưa đều ghi trong [docs/STATUS.md](docs/STATUS.md).

## Cần cài sẵn

| Phần mềm | Phiên bản | Kiểm tra bằng lệnh |
|---|---|---|
| [Node.js](https://nodejs.org) | 24.15 trở lên (bản 24) | `node -v` |
| [JDK](https://adoptium.net) | 21 hoặc 25 | `java -version` |
| [PostgreSQL](https://www.postgresql.org/download/windows/) | 17 | xem thư mục cài có `bin\initdb.exe` |
| [Git](https://git-scm.com) | bất kỳ | `git --version` |
| Google Chrome | bất kỳ | chỉ cần cho test trên trình duyệt |

Không cần cài Maven hay Docker. `mvnw.cmd` tự tải Maven ở lần chạy đầu.

## Chạy lần đầu trên Windows

Các lệnh dưới đây dùng PowerShell. Gõ `npm.cmd` thay vì `npm` để không bị chính sách chạy script của PowerShell chặn. Ví dụ đặt dự án ở `D:\seatscape`.

**1. Tạo file cấu hình.** Đứng ở `D:\seatscape`:

```powershell
Copy-Item .env.example .env
notepad .env
```

Sửa các dòng này rồi lưu:

- `PG_BIN`: thư mục `bin` của PostgreSQL 17 trên máy, dùng dấu `/`, ví dụ `C:/Program Files/PostgreSQL/17/bin`.
- `DB_PASSWORD`: một mật khẩu mới, chỉ gồm chữ và số. Đây là mật khẩu riêng của dự án, không phải mật khẩu PostgreSQL có sẵn.

- `ADMIN_EMAIL`, `ADMIN_PASSWORD`: nếu muốn vào trang quản trị thì tự đặt một email và mật khẩu từ 8 ký tự. Bỏ trống thì không có tài khoản quản trị nào.

**2. Cài thư viện giao diện.** Đứng ở `D:\seatscape\frontend`:

```powershell
npm.cmd ci
```

## Chạy hằng ngày

**1. Bật database.** Đứng ở `D:\seatscape`:

```powershell
node scripts/db.mjs start
```

**2. Bật backend.** Cửa sổ terminal thứ nhất, đứng ở `D:\seatscape\backend`:

```powershell
.\mvnw.cmd spring-boot:run
```

Chờ tới khi thấy dòng `Started SeatScapeApplication`.

**3. Bật frontend.** Cửa sổ terminal thứ hai, đứng ở `D:\seatscape\frontend`:

```powershell
npm.cmd run dev
```

**4.** Mở <http://localhost:5173> (hoặc địa chỉ Vite in ra, nếu đã đổi `FRONTEND_PORT`). Phải thấy danh sách sự kiện. Muốn thử cảnh giành ghế thì mở thêm một cửa sổ ẩn danh và đăng nhập bằng tài khoản khác. Muốn vào trang quản trị thì đăng nhập bằng `ADMIN_EMAIL`, vào "Tài khoản", "Trang quản trị".

Tắt: bấm `Ctrl+C` ở hai cửa sổ. Tắt database thì đứng ở `D:\seatscape` chạy `node scripts/db.mjs stop`.

## Kiểm tra code

| Việc | Đứng ở | Lệnh |
|---|---|---|
| Test và kiểm tra định dạng backend | `D:\seatscape\backend` | `.\mvnw.cmd verify` |
| Tự sửa định dạng backend | `D:\seatscape\backend` | `.\mvnw.cmd spotless:apply` |
| Test giao diện | `D:\seatscape\frontend` | `npm.cmd test` |
| Lint giao diện | `D:\seatscape\frontend` | `npm.cmd run lint` |
| Build giao diện | `D:\seatscape\frontend` | `npm.cmd run build` |
| Test trên trình duyệt (app phải đang chạy) | `D:\seatscape\frontend` | `npm.cmd run test:e2e` |
| Đo FPS (app phải đang chạy) | `D:\seatscape\frontend` | `node perf/fps.mjs concert-01 1920x1080 1` |
| Đo lại gợi ý ghế | `D:\seatscape\backend` | `.\mvnw.cmd test "-Dtest=SeatAdvisorEvaluation"` |
| Đo lại AI đọc câu (cần API key, tốn lượt gọi) | `D:\seatscape\backend` | `.\mvnw.cmd test "-Dtest=WishParserEvaluation"` |

Test backend tự bật một PostgreSQL riêng rồi tắt, không đụng dữ liệu của app. Test trên trình duyệt thì dùng app đang chạy, mỗi lần chạy để lại vài tài khoản `e2e-...@example.com` và một ghế đã bán ở suất cuối của phim "Trạm Cuối Trên Mây".

## Khi gặp lỗi

| Dấu hiệu | Cách xử lý |
|---|---|
| `Không thấy ...\pg_ctl.exe` | Sửa `PG_BIN` trong `.env` |
| `Không bật được database` | Xem `.pgdata\server.log`. Thường do cổng 5433 đang bị dùng, đổi `DB_PORT` trong `.env` |
| Backend báo `Connection refused` | Database chưa bật hoặc đã tắt, chạy lại `node scripts/db.mjs start` |
| Trang báo "Không kết nối được tới máy chủ" | Backend chưa chạy hoặc chưa khởi động xong, đợi rồi bấm "Tải lại" |
| Backend dừng với lỗi có tên file `.json` | Sửa mục được nêu trong file đó, ở `backend/src/main/resources/venues` hoặc `events` |
| Backend dừng với lỗi `Cần đủ ADMIN_EMAIL và ADMIN_PASSWORD` | Điền cả hai trong `.env`, hoặc bỏ trống cả hai |
| Backend dừng với lỗi nhắc tới `GEMINI_API_KEY` | Điền key trong `.env`, hoặc đổi `AI_PROVIDER=none` |
| Trang đăng nhập báo nhập sai quá nhiều lần | Chờ đủ thời gian ghi trên trang. Trên máy mình thì khởi động lại backend là đếm lại từ đầu |
| "Tư vấn ghế" không có ô gõ câu | Chưa bật AI, xem [cách bật](docs/TUY_CHINH.md#bật-ai-cho-phần-tư-vấn-ghế) |
| Gõ câu mà báo AI không trả lời được | Xem dòng `Không đọc được câu bằng AI` ở cửa sổ backend. Thường do key sai hoặc hết lượt miễn phí trong ngày. Bộ lọc vẫn dùng được |
| Trang trắng hoặc báo không tìm thấy `react-router` | Thiếu thư viện mới, đứng ở `D:\seatscape\frontend` chạy lại `npm.cmd ci` |
| Trang báo không vẽ được 3D | Bật tăng tốc phần cứng trong cài đặt trình duyệt |
| `Port 5173 is already in use` | Đổi `FRONTEND_PORT` trong `.env` |
