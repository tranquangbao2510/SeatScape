# SeatScape

Ứng dụng web đặt vé có chọn ghế 3D: nhìn khán phòng, bấm vào ghế để xem trước góc nhìn, rồi giữ ghế và mua vé.

Tiến độ: [docs/STATUS.md](docs/STATUS.md) · Quyết định kỹ thuật: [docs/DECISIONS.md](docs/DECISIONS.md)

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `frontend/` | Giao diện React, TypeScript, Vite |
| `backend/` | API Spring Boot, migration database bằng Flyway |
| `models/` | Script Blender dựng model 3D |
| `scripts/` | Bật, tắt database trên máy |
| `docs/` | Tiến độ, quyết định kỹ thuật |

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

Sửa hai dòng rồi lưu:

- `PG_BIN`: thư mục `bin` của PostgreSQL 17 trên máy, dùng dấu `/`, ví dụ `C:/Program Files/PostgreSQL/17/bin`.
- `DB_PASSWORD`: một mật khẩu mới, chỉ gồm chữ và số. Đây là mật khẩu riêng của dự án, không phải mật khẩu PostgreSQL có sẵn.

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

**4.** Mở <http://localhost:5173> (hoặc địa chỉ Vite in ra, nếu đã đổi `FRONTEND_PORT`). Phải thấy phòng chiếu 3D với 150 ghế. Bấm "Concert" ở góc phải trên để qua khán phòng khoảng 2.000 ghế. Bấm vào ghế để chọn, bấm "Xem từ ..." để ngồi thử, bấm Esc để quay lại. Bấm "Tô màu theo điểm" để xem chỗ nào ngồi đẹp. Bấm "Sơ đồ 2D" để xem phòng từ trên xuống: lăn chuột để phóng to, kéo để dời, hoặc dùng phím mũi tên và phím cách. Trình duyệt nhớ lựa chọn này cho lần mở sau.

Tắt: bấm `Ctrl+C` ở hai cửa sổ. Tắt database thì đứng ở `D:\seatscape` chạy `node scripts/db.mjs stop`.

## Đổi khán phòng

Mỗi phòng được sinh ra từ một file trong `backend/src/main/resources/venues`: `cinema-01.json` là rạp phim, `concert-01.json` là phòng concert. Sửa số trong file, ví dụ `"rows": 10` thành `"rows": 14`, tắt rồi bật lại backend, sau đó tải lại trang. Backend tự thêm, bớt ghế trong database cho khớp. Gõ sai tên hoặc giá trị, hay đặt hai khu ghế chồng lên nhau, thì backend dừng và báo lỗi ở file nào, mục nào.

Có hai kiểu khu ghế:

- `"shape": "STRAIGHT"`: các hàng thẳng, mỗi hàng `seatsPerRow` ghế.
- `"shape": "ARC"`: các hàng cong quanh giữa mép trước sân khấu. `firstRowRadius` là khoảng cách tới hàng đầu, `sweepDegrees` là khán đài ôm bao nhiêu độ, `blocks` là lối đi chia khán đài thành mấy múi. Số ghế mỗi hàng do backend tự tính theo chiều dài hàng.

## Đổi công thức chấm điểm

Các mốc điểm và trọng số nằm trong `backend/src/main/resources/scoring`: `cinema.json` cho rạp phim, `concert.json` cho concert. `weight` là phần trăm của tiêu chí trong điểm tổng, bốn số cộng lại phải bằng 100. `curve` là các mốc "số đo bằng `at` thì được `score` điểm", ở giữa hai mốc thì tính theo đường thẳng. Rạp phim chấm cỡ màn hình (`horizontalAngle`), concert chấm khoảng cách (`distance`). Sửa xong thì đổi luôn `version`, tắt rồi bật lại backend, sau đó tải lại trang.

## Đổi hình ghế

Ghế được dựng bằng script `models/seat.py` chạy trong [Blender](https://www.blender.org/download/) 5.2 trở lên, xuất ra `frontend/src/venue/scene/seat.glb`. File này đã có sẵn trong repo, chỉ cần Blender khi muốn sửa ghế. Sửa số trong script rồi đứng ở `D:\seatscape` chạy (đổi đường dẫn cho đúng chỗ cài Blender):

```powershell
& "D:\Blender 5.2\blender.exe" --background --factory-startup --python-exit-code 1 --python models/seat.py
```

Tải lại trang để xem ghế mới. Đừng sửa tay file `.glb`, lần chạy script sau sẽ ghi đè.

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

Test backend tự bật một PostgreSQL riêng rồi tắt, không đụng dữ liệu của app.

## Khi gặp lỗi

| Dấu hiệu | Cách xử lý |
|---|---|
| `Không thấy ...\pg_ctl.exe` | Sửa `PG_BIN` trong `.env` |
| `Không bật được database` | Xem `.pgdata\server.log`. Thường do cổng 5433 đang bị dùng, đổi `DB_PORT` trong `.env` |
| Backend báo `Connection refused` | Database chưa bật hoặc đã tắt, chạy lại `node scripts/db.mjs start` |
| Trang báo "Không gọi được backend" | Backend chưa chạy hoặc chưa khởi động xong, đợi rồi bấm "Tải lại" |
| Backend dừng với lỗi có tên file `.json` | Sửa mục được nêu trong file ở `backend/src/main/resources/venues` |
| Trang báo không vẽ được 3D | Bật tăng tốc phần cứng trong cài đặt trình duyệt |
| `Port 5173 is already in use` | Đổi `FRONTEND_PORT` trong `.env` |
