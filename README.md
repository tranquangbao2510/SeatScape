# SeatScape

Ứng dụng web đặt vé có chọn ghế 3D: nhìn khán phòng, bấm vào ghế để xem trước góc nhìn, rồi giữ ghế và mua vé.

Tiến độ: [docs/STATUS.md](docs/STATUS.md) · Quyết định kỹ thuật: [docs/DECISIONS.md](docs/DECISIONS.md) · API: [docs/openapi.yaml](docs/openapi.yaml)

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

**4.** Mở <http://localhost:5173> (hoặc địa chỉ Vite in ra, nếu đã đổi `FRONTEND_PORT`). Phải thấy danh sách sự kiện. Chọn một sự kiện, chọn suất, rồi chọn ghế: bấm vào ghế để chọn, bấm "Xem từ ..." để ngồi thử, bấm Esc hoặc nút lùi của trình duyệt để đứng dậy. Bấm "Tô màu theo điểm" để xem chỗ nào ngồi đẹp. Bấm "Sơ đồ 2D" để xem phòng từ trên xuống, tô màu theo giá: lăn chuột để phóng to, kéo để dời, hoặc dùng phím mũi tên và phím cách. Trình duyệt nhớ lựa chọn này cho lần mở sau.

Bấm "Giữ ghế" (phải đăng nhập) thì các ghế đang chọn được giữ trong 10 phút, người khác không lấy được. Bỏ giữ rồi giữ lại ngay thì dùng tiếp thời gian còn lại. Giữ hết 10 phút thì phải chờ 1 phút mới giữ lại được đúng các ghế đó. Muốn thử cảnh giành ghế thì mở thêm một cửa sổ ẩn danh và đăng nhập bằng tài khoản khác.

Bấm "Tư vấn ghế" thì nói đi mấy người, có bao nhiêu tiền, thích ngồi chỗ nào, app đưa ra tối đa ba nhóm ghế. Bấm một nhóm là camera bay tới đó.

Giữ được rồi thì nút đó đổi thành "Thanh toán". Đây là thanh toán mô phỏng, không có tiền thật: tự chọn kết quả là thành công, bị từ chối hay quá thời gian. Thành công thì mỗi ghế có một vé kèm mã QR. Xem lại vé ở trang "Tài khoản".

Đăng nhập bằng tài khoản quản trị rồi vào "Tài khoản", "Trang quản trị" để xem các suất và đơn.

Muốn xem một khán phòng mà không cần suất nào thì mở `/venues/cinema-01`, `/venues/concert-01` hoặc `/venues/outdoor-01`.

Tắt: bấm `Ctrl+C` ở hai cửa sổ. Tắt database thì đứng ở `D:\seatscape` chạy `node scripts/db.mjs stop`.

## Chỉnh sơ đồ sân ngoài trời

Đăng nhập bằng tài khoản quản trị, vào "Tài khoản", "Trang quản trị", bấm "Sân Bến Gió". Ở đó thêm, bớt khu, đổi số hàng, số ghế, lối đi, vị trí và giá. Hình bên cạnh vẽ lại theo số vừa gõ, bấm vào ghế để ngồi thử. Bấm "Lưu sơ đồ" thì các suất sắp diễn đổi theo.

Sơ đồ bỏ mất ghế đang có người giữ hoặc đã bán thì không lưu được. Nếu chỉ dời chỗ các ghế đó thì phải tick đồng ý.

File `outdoor-01.json` chỉ dùng cho lần chạy đầu tiên, sau đó sơ đồ nằm trong database. Muốn một phòng khác cũng chỉnh được trên web thì thêm mục `prices` (giá từng khu) vào file của phòng, và bỏ `prices` trong lịch diễn ở phòng đó.

## Đổi khán phòng

Mỗi phòng được sinh ra từ một file trong `backend/src/main/resources/venues`: `cinema-01.json` là rạp phim, `concert-01.json` là phòng concert. Riêng `outdoor-01.json` xem mục trên. Sửa số trong file, ví dụ `"rows": 10` thành `"rows": 14`, tắt rồi bật lại backend, sau đó tải lại trang. Backend tự thêm, bớt ghế trong database cho khớp. Gõ sai tên hoặc giá trị, hay đặt hai khu ghế chồng lên nhau, thì backend dừng và báo lỗi ở file nào, mục nào.

Bỏ bớt ghế thì các suất cũng mất ghế đó. Nếu trong đó có ghế đã bán hoặc đang có người giữ, ở suất chưa diễn xong, thì backend dừng và báo lỗi. Thêm hàng hay đổi tên khu thì sửa cả bảng giá, xem mục dưới.

Có hai kiểu khu ghế:

- `"shape": "STRAIGHT"`: các hàng thẳng, mỗi hàng `seatsPerRow` ghế.
- `"shape": "ARC"`: các hàng cong quanh giữa mép trước sân khấu. `firstRowRadius` là khoảng cách tới hàng đầu, `sweepDegrees` là khán đài ôm bao nhiêu độ, `blocks` là lối đi chia khán đài thành mấy múi. Số ghế mỗi hàng do backend tự tính theo chiều dài hàng.

## Đổi sự kiện, suất và giá

Mỗi sự kiện là một file trong `backend/src/main/resources/events`. Mỗi lần khởi động, backend mở sẵn các suất sắp tới theo lịch trong file, nên để app chạy nhiều ngày thì khởi động lại để có thêm suất.

- `days`: những thứ có suất, ví dụ `["SATURDAY"]`. Bỏ trống là ngày nào cũng có.
- `times`: giờ Việt Nam. `daysAhead`: mở bán trước tới bao nhiêu ngày.
- `prices`: giá từng khu, tính bằng đồng. Thêm `rows` để đặt giá riêng cho vài hàng, giá này thắng giá chung của khu. Hàng nào cũng phải có giá.

Đổi giá thì chỉ ghế còn trống của các suất sắp tới đổi theo. Đổi giờ thì suất cũ được thay bằng suất mới, trừ suất đã có người giữ ghế hoặc đặt vé. Hai suất chồng giờ trong cùng một phòng thì backend dừng và báo lỗi. Xoá cả file thì các suất đã mở vẫn còn.

## Đổi thời gian giữ ghế

Sửa `seatscape.hold` trong `backend/src/main/resources/application.yml` rồi tắt và bật lại backend: `duration` là giữ được bao lâu (ví dụ `30s` để thử cảnh hết giờ), `max-seats` là mỗi người giữ được mấy ghế trong một suất. Ghế đang giữ từ trước vẫn theo giờ cũ.

## Bật AI cho phần tư vấn ghế

Không bật thì bộ lọc và gợi ý ghế vẫn chạy đủ. Bật thì có thêm ô gõ một câu như "2 người, tầm 400k, ngồi giữa", AI đọc câu đó rồi điền bộ lọc giúp.

1. Vào <https://aistudio.google.com/apikey>, đăng nhập và tạo API key. Không bật thanh toán thì dùng bản miễn phí.
2. Mở `D:\seatscape\.env`, sửa `AI_PROVIDER=gemini` và dán key vào sau `GEMINI_API_KEY=`. Đừng dán key vào chat hay đưa lên GitHub.
3. Tắt rồi bật lại backend.

Với bản miễn phí, Google có thể dùng nội dung gửi lên để cải thiện sản phẩm và có người đọc. App nhắc người dùng đừng gõ thông tin riêng, và tự che email, số điện thoại trước khi gửi.

Muốn tắt thì đổi lại `AI_PROVIDER=none`. Muốn đổi model thì thêm dòng `GEMINI_MODEL=...`.

Câu dặn AI nằm trong `backend/src/main/resources/advisor/huong-dan-ai.txt`. Sửa xong thì đo lại tỉ lệ hiểu đúng trên 60 câu mẫu, đứng ở `D:\seatscape\backend` (khoảng 5 phút, tốn ít nhất 60 lượt gọi):

```powershell
.\mvnw.cmd test "-Dtest=WishParserEvaluation"
```

Kết quả ghi vào `docs/danh-gia-ai.md`.

## Đo lại chất lượng gợi ý ghế

So gợi ý của app với chọn ngẫu nhiên và chọn ghế rẻ nhất, trên các phòng giả lập có seed cố định. Không gọi AI, không đụng dữ liệu của app. Đứng ở `D:\seatscape\backend`:

```powershell
.\mvnw.cmd test "-Dtest=SeatAdvisorEvaluation"
```

Kết quả ghi vào `docs/danh-gia-goi-y-bang.md` và `docs/danh-gia-goi-y.csv.gz`. Cách đo và nhận xét: [docs/danh-gia-goi-y.md](docs/danh-gia-goi-y.md).

## Đổi công thức chấm điểm

Các mốc điểm và trọng số nằm trong `backend/src/main/resources/scoring`: `cinema.json` cho rạp phim, `concert.json` cho concert. `weight` là phần trăm của tiêu chí trong điểm tổng, bốn số cộng lại phải bằng 100. `curve` là các mốc "số đo bằng `at` thì được `score` điểm", ở giữa hai mốc thì tính theo đường thẳng. Rạp phim chấm cỡ màn hình (`horizontalAngle`), concert chấm khoảng cách (`distance`). Sửa xong thì đổi luôn `version`, tắt rồi bật lại backend, sau đó tải lại trang.

## Đổi mẫu ghế

Mỗi khu ghế trong `backend/src/main/resources/venues` chọn mẫu ghế bằng `seatType`:

| `seatType` | Ghế | Khoảng cách tối thiểu (`seatSpacing`) |
|---|---|---|
| `ROCKER` | Ghế rạp phim nệm đỏ | 0,6 m |
| `ARENA` | Ghế cố định trong nhà hát | 0,6 m |
| `FOLDING` | Ghế gấp khung thép | 0,5 m |

Sửa xong thì tắt rồi bật lại backend.

Hình ghế được dựng bằng script trong thư mục `models`, chạy trong [Blender](https://www.blender.org/download/) 5.2 trở lên, xuất ra `frontend/src/venue/scene/seats`. Các file này đã có sẵn trong repo, chỉ cần Blender khi muốn sửa ghế. Sửa số trong `models/chairs.py` rồi đứng ở `D:\seatscape` chạy (đổi đường dẫn cho đúng chỗ cài Blender, mất khoảng 2 phút):

```powershell
& "D:\Blender 5.2\blender.exe" --background --factory-startup --python-exit-code 1 --python models/seats.py
```

Chỉ muốn dựng lại một ghế thì thêm tên vào cuối, ví dụ `-- rocker`. Tải lại trang để xem ghế mới. Đừng sửa tay file `.glb`, lần chạy script sau sẽ ghi đè.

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
| "Tư vấn ghế" không có ô gõ câu | Chưa bật AI, xem mục "Bật AI cho phần tư vấn ghế" |
| Gõ câu mà báo AI không trả lời được | Xem dòng `Không đọc được câu bằng AI` ở cửa sổ backend. Thường do key sai hoặc hết lượt miễn phí trong ngày. Bộ lọc vẫn dùng được |
| Trang trắng hoặc báo không tìm thấy `react-router` | Thiếu thư viện mới, đứng ở `D:\seatscape\frontend` chạy lại `npm.cmd ci` |
| Trang báo không vẽ được 3D | Bật tăng tốc phần cứng trong cài đặt trình duyệt |
| `Port 5173 is already in use` | Đổi `FRONTEND_PORT` trong `.env` |
