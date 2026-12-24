# SeatScape

Ứng dụng web đặt vé có chọn ghế 3D. Bấm vào một ghế là ngồi thử được ở đúng chỗ đó, thấy sân khấu trông ra sao và ghế được mấy điểm, rồi mới giữ ghế và mua vé.

![Ngồi thử ở hàng J, ghế 14 của Nhà hát Sóng Đêm](docs/anh/ngoi-thu.jpg)

Đây là dự án học tập. Sự kiện, nơi diễn đều tự đặt ra, thanh toán là mô phỏng, chưa đưa lên mạng.

**Xem thêm:** [sơ đồ hệ thống](docs/SO_DO.md) · [quyết định kỹ thuật](docs/DECISIONS.md) · [tiến độ và việc còn nợ](docs/STATUS.md) · [API](docs/openapi.yaml) · [tuỳ chỉnh phòng, giá, AI](docs/TUY_CHINH.md) · [bảo mật](docs/BAO_MAT.md)

## Làm được gì

**Tìm và lọc sự kiện ở trang chủ** theo tên, loại, ngày, giá. Gõ không dấu vẫn ra, bộ lọc nằm trên link nên gửi được cho người khác.

**Thấy trước góc nhìn từ mọi ghế.** Cùng một phòng phim, ghế G8 được 100 điểm, ghế A1 được 74 điểm. Điểm tính từ khoảng cách hoặc cỡ màn hình, độ lệch, độ ngước và độ che khuất, luôn kèm lý do. Đang ngồi thử thì kéo để nhìn quanh, lăn chuột hoặc chụm hai ngón để phóng to, thu nhỏ.

| Ghế G8, 100 điểm | Ghế A1, 74 điểm |
|---|---|
| ![Màn hình nhìn từ ghế G8, chính giữa](docs/anh/rap-g8.jpg) | ![Màn hình nhìn từ ghế A1, xiên hẳn về một bên](docs/anh/rap-a1.jpg) |

**So sánh hai ghế bất kỳ trong cùng suất.** Hai góc nhìn hiện trên cùng một màn hình, kèm giá, điểm, khoảng cách và mức bị che, để biết trả thêm tiền thì được gì.

![So sánh ghế Sàn C15 giá 1.800.000 đồng với ghế Tầng 2 F3 giá 450.000 đồng](docs/anh/so-sanh.jpg)

**Gửi ghế cho bạn bè.** Bấm một nút là có link, bạn bè mở ra thấy đúng các ghế và góc nhìn đang chọn, kể cả khi ghế đã được giữ. App chưa đưa lên mạng nên link mới mở được trên máy đang chạy app.

**Sơ đồ 2D dùng chung dữ liệu với phòng 3D,** tô màu theo giá hoặc theo điểm, chọn ghế được chỉ bằng bàn phím.

| Theo giá | Theo điểm |
|---|---|
| ![Sơ đồ 2D tô màu theo giá, đang chọn hai ghế](docs/anh/so-do-gia.jpg) | ![Sơ đồ 2D tô màu theo điểm tầm nhìn](docs/anh/so-do-diem.jpg) |

**Tư vấn ghế cho cả nhóm.** Cho biết mấy người, bao nhiêu tiền, thích ngồi chỗ nào, app đưa ra tối đa ba nhóm ghế. Bật Gemini thì gõ được một câu tiếng Việt thay cho bộ lọc. AI chỉ đọc câu, còn chọn ghế là việc của thuật toán, nên AI không bịa ra ghế hay giá được.

**Giữ ghế 10 phút, không bán trùng.** Người khác lấy mất ghế thì màn hình báo sau vài giây. Mua xong mỗi ghế có một vé kèm mã QR.

| Gợi ý cho 4 người, 4 triệu đồng | Ghế vừa bị người khác lấy |
|---|---|
| ![Hộp tư vấn với ba lựa chọn](docs/anh/tu-van.jpg) | ![Thông báo ghế vừa có người khác lấy](docs/anh/mat-ghe.jpg) |

**Mã giảm giá.** Quản trị tạo mã giảm theo phần trăm hoặc số tiền, đặt hạn dùng và số lượt. Người mua nhập lúc thanh toán, mỗi người dùng mỗi mã một lần. Nhiều người dùng cùng lúc cũng không vượt số lượt.

**Huỷ vé và huỷ suất.** Khách tự huỷ vé tới 2 tiếng trước giờ diễn, ghế bán lại được ngay. Quản trị huỷ suất thì mọi vé được hoàn, ai đang chọn ghế, xếp hàng hay trả tiền cũng thấy lý do sau vài giây. Hoàn tiền là mô phỏng, giống lúc thanh toán.

**Giờ mở bán.** Quản trị hẹn giờ cho từng suất. Trước giờ đó khách xem được phòng, chọn sẵn ghế và thấy đồng hồ đếm ngược, nhưng backend chưa cho giữ ghế, tính theo giờ của database. Suất có hàng chờ thì xếp hàng trước được, tới giờ thì bốc thăm số thứ tự.

**Hàng chờ lúc mở bán.** Quản trị bật cho từng suất và chọn cho bao nhiêu người vào chọn ghế cùng lúc. Người tới sau thấy còn mấy người trước mình, tới lượt là tự vào. Chưa tới lượt thì backend không cho giữ ghế. Mặc định tắt, bật thế nào xem [ở đây](docs/TUY_CHINH.md#bật-hàng-chờ-lúc-mở-bán).

**Soát vé ở cửa bằng camera.** Quản trị hoặc nhân viên chọn suất rồi quét mã QR, app báo cho vào, vé đã dùng, vé của suất khác hay vé giả. Hai cửa cùng quét một vé thì chỉ một cửa được báo cho vào. Không có camera thì chụp ảnh mã, gõ mã, hoặc dùng máy quét cầm tay. Quản trị cấp quyền cho nhân viên ở "Trang quản trị", "Nhân viên soát vé": họ chỉ soát được vé, không thấy doanh thu và đơn hàng. Quét nhầm thì quản trị trả vé về chưa dùng, có ghi lại ai trả và vì sao.

![Camera đang quét, vé hợp lệ và vé đã dùng](docs/anh/soat-ve.jpg)

**Quản trị tự tạo sự kiện, suất diễn và giá vé trên web.** Thêm một lần được nhiều ngày, nhiều giờ. Giá đặt theo khu, hoặc riêng cho vài hàng. Hai suất chồng giờ trong một phòng thì không lưu được.

**Ban tổ chức tự chỉnh sân ngoài trời:** số khu, số hàng, số ghế, lối đi, vị trí và giá, có xem trước. Sơ đồ bỏ mất ghế đang giữ hoặc đã bán thì không lưu được.

| Trang chỉnh sơ đồ | Sân Bến Gió, 952 ghế |
|---|---|
| ![Trang chỉnh sơ đồ sân ngoài trời](docs/anh/quan-tri.jpg) | ![Sân ngoài trời trong cảnh 3D](docs/anh/ngoai-troi.jpg) |

**Quản trị xem thống kê bán vé:** doanh thu, tỉ lệ lấp đầy, khu nào bán chạy và tiền thu từng ngày, lọc được theo sự kiện và suất sắp diễn hay đã diễn, tải được ra file Excel.

![Trang thống kê bán vé với số liệu giả để chụp ảnh](docs/anh/thong-ke.jpg)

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
| `frontend/` | Giao diện, test trên trình duyệt, chương trình đo FPS và đo tải |
| `backend/` | API, migration database, cấu hình phòng, sự kiện và công thức điểm |
| `models/` | Script Blender dựng ghế |
| `scripts/` | Bật, tắt app trên máy, trả dữ liệu về ban đầu |
| `khao-sat/` | Khảo sát người dùng và cách đo thời gian chọn ghế ở 3D so với 2D bằng trang `/study` của app. Chưa hỏi, chưa đo ai |
| `docs/` | Sơ đồ, quyết định kỹ thuật, tiến độ, kết quả đo |

## Kết quả đo

| Đo gì | Kết quả | Điều kiện |
|---|---|---|
| 200 người cùng lúc giành một ghế | Đúng 1 người được, 199 người nhận 409 | Test qua API, PostgreSQL thật |
| Một yêu cầu trả tiền gửi 200 lần cùng lúc | 1 đơn | Như trên |
| 200 lượt cùng quét một vé ở cửa | Đúng 1 lượt được vào, 199 lượt nhận "đã dùng" | Như trên |
| 60 người cùng trả tiền bằng một mã giảm giá có 7 lượt | Đúng 7 người được giảm, 53 người còn lại được báo hết lượt và vẫn giữ ghế | Như trên |
| 50 lượt cùng trả một vé quét nhầm | Đúng 1 lượt trả được | Như trên |
| Tới 400 người mua vé cùng lúc qua HTTP | 0 vé trùng trên 12.994 vé, 0 yêu cầu lỗi | Máy cloud 4 nhân, không qua mạng thật. [Chi tiết](docs/danh-gia-tai.md) |
| 400 người cùng vào mua, 95% có vé trong bao lâu | 3,6 đến 4,2 giây, trước khi nhớ sẵn sơ đồ là 5,2 đến 5,7 giây | Như trên, mỗi bản đo hai lượt |
| Hàng chờ, 400 người, cho 50 người vào cùng lúc | Không lúc nào quá 50 người ở trong, hơn 900 lần giữ ghế khi chưa tới lượt đều bị chặn. Từ lúc được vào tới lúc có vé: 95% trong 1,1 đến 1,3 giây. Đổi lại cả 400 người mua xong sau khoảng 22 giây thay vì 4 đến 5 giây | Như trên |
| Dữ liệu sơ đồ và giá của nhà hát phải tải | Lần đầu 56 KB, trước đây 677 KB. Bảng giá 5 KB, trước đây 63 KB. Mỗi thứ tải lại chỉ 0,3 KB | Chromium trên máy cloud |
| Độ mượt cảnh 3D, ba phòng, tới 2.059 ghế | 58 đến 60 FPS, màn hình 60 Hz nên 60 là mức trần | Laptop Ryzen 5 3450U, đồ hoạ tích hợp, 1920 x 1080 |
| AI hiểu câu tiếng Việt | Đo hai lần: 58 rồi 59 trên 60 câu đúng hết mọi trường | `gemini-3.5-flash-lite`. Câu do ChatGPT và Gemini viết. [Chi tiết](docs/danh-gia-ai.md) |
| Điểm ghế app gợi ý so với chọn ngẫu nhiên cùng giá | Hơn 6,7 đến 11,7 điểm trên 100 | 300 phòng giả lập, nhóm ngồi liền. [Chi tiết](docs/danh-gia-goi-y.md) |
| Test tự động, bản mới nhất | 428 test backend, 388 test giao diện, 59 test trên trình duyệt, đều qua | Máy cloud (Linux), 25/12/2026. Bản mới nhất chưa chạy trên Windows, xem ngay dưới |

**Đọc các số này cần nhớ:**

- **Mọi phần thêm từ tối 24/12/2026 mới thử trên máy cloud (Linux),** chưa chạy trên Windows:
  - Người mua: phóng to khi ngồi thử, gửi ghế cho bạn bè, tìm và lọc sự kiện, mã giảm giá, tự huỷ vé.
  - Quản trị: tạo sự kiện và suất, giờ mở bán, hàng chờ, huỷ suất, soát vé, trả vé quét nhầm, nhân viên soát vé, thống kê và file Excel.
  - Phần chung: tải sơ đồ và giá nhanh hơn, dọn giao diện, trang đo 3D so với 2D.
- Lần chạy đủ trên Windows 11 gần nhất là bản ngay trước đó, đã có so sánh hai ghế: 259 test backend, 218 test giao diện, 39 test trên trình duyệt, đều qua.
- File Excel mới mở thử bằng LibreOffice, chưa mở bằng Excel.
- Chưa đo người nào ở trang so sánh thời gian chọn ghế 3D với 2D, nên chưa biết cách nào nhanh hơn.
- Soát vé mới thử bằng camera giả lập, chưa thử webcam, điện thoại và máy quét cầm tay thật.
- So sánh hai ghế đo được 28 đến 33 FPS lúc máy đang bận chạy chương trình khác, cùng lúc đó ngồi thử một ghế được 28 đến 30. Chưa đo lại lúc máy rảnh.
- App chọn ghế theo chính công thức điểm của nó nên có lợi sẵn khi so điểm. Trọng số do dự án tự chọn, chưa khảo sát người xem thật.
- Cảm ứng và khổ điện thoại mới thử trên trình duyệt giả lập, chưa thử trên điện thoại thật.
- Góc nhìn là mô phỏng từ kích thước phòng. Phòng trong hình không có khán giả, không xét người đứng dậy, loa hay cột che. Lúc mới ngồi xuống, mọi thứ trên laptop 15,6 inch nhỏ hơn ngoài đời khoảng 3,5 lần, phóng hết cỡ còn khoảng 1,5 lần. Đây là số tính ra, không phải đo trên máy thật.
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

Đứng ở `D:\seatscape`:

| Việc | Lệnh |
|---|---|
| Bật database, backend và giao diện | `node scripts/app.mjs start` |
| Tắt những gì lệnh trên đã bật | `node scripts/app.mjs stop` |
| Xem phần nào đang chạy | `node scripts/app.mjs status` |
| Trả dữ liệu về ban đầu | `node scripts/app.mjs reset` |

Khi hiện dòng `Mở được rồi`, mở địa chỉ đi kèm, thường là <http://localhost:5173>. App chạy ẩn, đóng cửa sổ PowerShell vẫn còn chạy, nên nhớ gõ lệnh tắt. Khởi động lại máy thì app cũng tắt, chỉ cần bật lại.

**Không có mạng vẫn bật được,** nếu máy đã bật thành công ít nhất một lần khi có mạng. Lần đầu, và mỗi lần `git pull` có code backend mới, lệnh bật đóng gói lại backend trước. Phần đóng gói có thể phải tải thêm thư viện, nên trước hôm demo hãy pull rồi bật thử một lần lúc còn mạng.

**`reset` xoá hẳn** mọi tài khoản, lượt giữ ghế, đơn, vé, mã giảm giá, sự kiện và suất tạo trên web, sơ đồ sân ngoài trời đã chỉnh, không lấy lại được. Lệnh này cho xem số lượng sắp xoá rồi mới xoá khi gõ `XOA`. Phòng, sự kiện mẫu, suất diễn mẫu và tài khoản quản trị trong `.env` được tạo lại. Chỉ database của dự án bị đụng tới, PostgreSQL cài sẵn trên máy thì không.

Muốn thử cảnh giành ghế thì mở thêm một cửa sổ ẩn danh và đăng nhập bằng tài khoản khác. Muốn vào trang quản trị thì đăng nhập bằng `ADMIN_EMAIL`, vào "Tài khoản", "Trang quản trị". Trang này có sự kiện và suất diễn, thống kê bán vé, soát vé, hàng chờ, mã giảm giá, nhân viên soát vé và sơ đồ sân.

### Chạy tay từng phần

Dùng khi sửa code và muốn thấy log ngay trên cửa sổ. Tắt app bằng `node scripts/app.mjs stop` trước, vì hai cách dùng chung cổng.

| Phần | Đứng ở | Lệnh |
|---|---|---|
| Database | `D:\seatscape` | `node scripts/db.mjs start` |
| Backend, một cửa sổ riêng | `D:\seatscape\backend` | `.\mvnw.cmd spring-boot:run` |
| Giao diện, một cửa sổ riêng | `D:\seatscape\frontend` | `npm.cmd run dev` |

Backend xong khi có dòng `Started SeatScapeApplication`. Tắt: bấm `Ctrl+C` ở hai cửa sổ, rồi đứng ở `D:\seatscape` chạy `node scripts/db.mjs stop`.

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

Test backend tự bật một PostgreSQL riêng rồi tắt, không đụng dữ liệu của app. Test trên trình duyệt thì dùng app đang chạy, mỗi lần chạy để lại vài tài khoản `e2e-...@example.com`, vài ghế đã bán ở suất cuối của phim "Trạm Cuối Trên Mây", vài sự kiện và mã giảm giá thử trong trang quản trị.

## Khi gặp lỗi

| Dấu hiệu | Cách xử lý |
|---|---|
| `Không thấy ...\pg_ctl.exe` | Sửa `PG_BIN` trong `.env` |
| `Không bật được database` | Xem `.pgdata\server.log`. Thường do cổng 5433 đang bị dùng, đổi `DB_PORT` trong `.env` |
| Lệnh bật báo `Cổng ... đang có chương trình khác dùng` | Tắt cửa sổ đang chạy tay backend hoặc giao diện, hoặc đổi `BACKEND_PORT`, `FRONTEND_PORT` trong `.env` |
| Lệnh bật báo một phần `tự dừng` | Đọc log vừa in ra, bản đầy đủ nằm trong `.run\backend.log` và `.run\frontend.log` |
| `Đóng gói backend thất bại` | Xem lỗi in ngay phía trên. Đang mất mạng mà code vừa đổi thì nối mạng rồi bật lại |
| `Không chạy được java` | Cài JDK 21 hoặc 25, rồi mở cửa sổ PowerShell mới |
| Backend chạy tay báo `Connection refused` | Database chưa bật hoặc đã tắt, chạy lại `node scripts/db.mjs start` |
| Trang báo "Không kết nối được tới máy chủ" | Backend chưa chạy hoặc chưa khởi động xong, đợi rồi bấm "Tải lại" |
| Backend dừng với lỗi có tên file `.json` | Sửa mục được nêu trong file đó, ở `backend/src/main/resources/venues` hoặc `events` |
| Backend dừng với lỗi `Cần đủ ADMIN_EMAIL và ADMIN_PASSWORD` | Điền cả hai trong `.env`, hoặc bỏ trống cả hai |
| Backend dừng với lỗi nhắc tới `GEMINI_API_KEY` | Điền key trong `.env`, hoặc đổi `AI_PROVIDER=none` |
| Trang đăng nhập báo nhập sai quá nhiều lần | Chờ đủ thời gian ghi trên trang. Trên máy mình thì khởi động lại backend là đếm lại từ đầu |
| "Tư vấn ghế" không có ô gõ câu | Chưa bật AI, xem [cách bật](docs/TUY_CHINH.md#bật-ai-cho-phần-tư-vấn-ghế) |
| Gõ câu mà báo AI không trả lời được | Xem dòng `Không đọc được câu bằng AI` ở cửa sổ backend hoặc trong `.run\backend.log`. Thường do key sai hoặc hết lượt miễn phí trong ngày. Bộ lọc vẫn dùng được |
| Trang trắng hoặc báo không tìm thấy `react-router`, `qr` | Thiếu thư viện mới, đứng ở `D:\seatscape\frontend` chạy lại `npm.cmd ci` |
| Trang soát vé trên điện thoại báo cần https | Trình duyệt không cho trang `http` dùng camera, trừ khi mở ngay trên máy chạy app. Bấm "Chụp hoặc chọn ảnh mã QR" vẫn soát được |
| Trang báo không vẽ được 3D | Bật tăng tốc phần cứng trong cài đặt trình duyệt |
| `Port 5173 is already in use` | Đổi `FRONTEND_PORT` trong `.env` |
