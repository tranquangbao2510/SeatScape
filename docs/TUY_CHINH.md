# Tuỳ chỉnh SeatScape

Cách đổi phòng, giá, thời gian giữ ghế, AI, công thức chấm điểm và mẫu ghế. Cách cài và chạy app nằm trong [README](../README.md).

## Chỉnh sơ đồ sân ngoài trời

Đăng nhập bằng tài khoản quản trị, vào "Tài khoản", "Trang quản trị", bấm "Sân Bến Gió". Ở đó thêm, bớt khu, đổi số hàng, số ghế, lối đi, vị trí và giá. Hình bên cạnh vẽ lại theo số vừa gõ, bấm vào ghế để ngồi thử. Bấm "Lưu sơ đồ" thì các suất sắp diễn đổi theo.

Sơ đồ bỏ mất ghế đang có người giữ hoặc đã bán thì không lưu được. Nếu chỉ dời chỗ các ghế đó thì phải tick đồng ý.

Hàng phải cách hàng ít nhất 0,95 m, lối đi rộng ít nhất 1,1 m. Đầu hàng nào sát hàng rào hay sát khu khác thì chọn là bị chặn ở mục "Hai đầu hàng". App nhắc khi một dãy có hơn 28 ghế mà ra được hai đầu, hoặc hơn 14 ghế mà chỉ ra được một đầu. Nhắc thôi, vẫn lưu được.

File `outdoor-01.json` chỉ dùng cho lần chạy đầu tiên, sau đó sơ đồ nằm trong database. Muốn một phòng khác cũng chỉnh được trên web thì thêm mục `prices` (giá từng khu) vào file của phòng, và bỏ `prices` trong lịch diễn ở phòng đó.

## Đổi khán phòng

Mỗi phòng được sinh ra từ một file trong `backend/src/main/resources/venues`: `cinema-01.json` là rạp phim, `concert-01.json` là phòng concert. Riêng `outdoor-01.json` xem mục "Chỉnh sơ đồ sân ngoài trời". Sửa số trong file, ví dụ `"rows": 10` thành `"rows": 14`, tắt rồi bật lại backend, sau đó tải lại trang. Backend tự thêm, bớt ghế trong database cho khớp. Gõ sai tên hoặc giá trị, hay đặt hai khu ghế chồng lên nhau, thì backend dừng và báo lỗi ở file nào, mục nào.

Bỏ bớt ghế thì các suất cũng mất ghế đó. Nếu trong đó có ghế đã bán hoặc đang có người giữ, ở suất chưa diễn xong, thì backend dừng và báo lỗi. Thêm hàng hay đổi tên khu thì sửa cả bảng giá, xem mục "Đổi sự kiện, suất và giá mẫu trong file".

Có hai kiểu khu ghế:

- `"shape": "STRAIGHT"`: các hàng thẳng, mỗi hàng `seatsPerRow` ghế.
- `"shape": "ARC"`: các hàng cong quanh giữa mép trước sân khấu. `firstRowRadius` là khoảng cách tới hàng đầu, `sweepDegrees` là khán đài ôm bao nhiêu độ, `blocks` là lối đi chia khán đài thành mấy múi. Số ghế mỗi hàng do backend tự tính theo chiều dài hàng.

## Tạo, sửa sự kiện và suất trên web

Đăng nhập bằng tài khoản quản trị, vào "Tài khoản", "Trang quản trị", "Sự kiện và suất diễn".

- **Tạo sự kiện:** điền tên, loại, thời lượng, vài câu giới thiệu. Chưa có suất nào thì khách chưa thấy.
- **Thêm suất:** chọn phòng, từ ngày nào tới ngày nào, vào các thứ nào, những giờ nào. Mỗi lần nhiều nhất 60 suất, trong vòng một năm tới.
- **Giá vé:** một giá cho mỗi khu, thêm "giá riêng cho vài hàng" nếu cần. Sân Bến Gió thì mặc định theo giá trong sơ đồ sân, bỏ tick để đặt giá riêng cho suất đó.
- **Giờ mở bán:** tick "Hẹn giờ mở bán" rồi chọn ngày, giờ. Không tick là bán ngay. Trước giờ đó khách vẫn thấy suất, xem được ghế và đồng hồ đếm ngược, nhưng chưa giữ được. Thêm nhiều suất một lần thì cả loạt chung một giờ mở bán.
- **Sửa, xoá suất:** bấm vào suất. Đã có người giữ ghế hoặc đặt vé thì chỉ đổi được giá, và ghế đang giữ hay đã bán vẫn theo giá cũ.
- **Huỷ suất:** cuối trang sửa suất, bấm "Huỷ suất này" rồi ghi lý do, khách sẽ đọc được. Mọi vé được hoàn tiền mô phỏng, phòng trống lại đúng giờ đó. Huỷ rồi thì không mở lại được.

Sự kiện và suất mẫu cũng sửa được ở đây. Cái gì đã sửa trên web thì file ở mục dưới không ghi đè lên nữa.

## Đổi sự kiện, suất và giá mẫu trong file

Mỗi sự kiện mẫu là một file trong `backend/src/main/resources/events`. Mỗi lần khởi động, backend mở sẵn các suất sắp tới theo lịch trong file, nên để app chạy nhiều ngày thì khởi động lại để có thêm suất.

- `days`: những thứ có suất, ví dụ `["SATURDAY"]`. Bỏ trống là ngày nào cũng có.
- `times`: giờ Việt Nam. `daysAhead`: mở bán trước tới bao nhiêu ngày.
- `prices`: giá từng khu, tính bằng đồng. Thêm `rows` để đặt giá riêng cho vài hàng, giá này thắng giá chung của khu. Hàng nào cũng phải có giá.

Đổi giá thì chỉ ghế còn trống của các suất sắp tới đổi theo. Đổi giờ thì suất cũ được thay bằng suất mới, trừ suất đã có người giữ ghế hoặc đặt vé. Hai suất trong file mà chồng giờ trong cùng một phòng thì backend dừng và báo lỗi. Suất trong file mà chồng giờ với suất tạo trên web thì bỏ qua suất trong file. Xoá cả file thì các suất đã mở vẫn còn.

## Đổi hạn tự huỷ vé

Trong `backend/src/main/resources/application.yml`, sửa `seatscape.cancellation.before-start`. Mặc định `2h`: khách tự huỷ vé được tới 2 tiếng trước giờ diễn. Khởi động lại backend là áp dụng, kể cả với vé đã bán.

## Đổi thời gian giữ ghế

Sửa `seatscape.hold` trong `backend/src/main/resources/application.yml` rồi tắt và bật lại backend: `duration` là giữ được bao lâu (ví dụ `30s` để thử cảnh hết giờ), `max-seats` là mỗi người giữ được mấy ghế trong một suất. Ghế đang giữ từ trước vẫn theo giờ cũ.

## Bật hàng chờ lúc mở bán

Đăng nhập bằng tài khoản quản trị, vào "Trang quản trị", "Hàng chờ". Tick vào suất muốn bật, sửa số người được vào cùng lúc rồi bấm "Lưu". Muốn xem thử thì đặt là 1, rồi mở suất đó bằng hai tài khoản ở hai trình duyệt khác nhau. Người vào sau sẽ phải chờ.

Suất có hẹn giờ mở bán thì khách xếp hàng được từ trước. Tới giờ, ai đang mở trang thì được bốc thăm số thứ tự, ai tới sau giờ đó thì xếp tiếp phía sau. Dời giờ mở bán của suất đang bán sang lúc khác thì hàng chờ của suất đó làm lại từ đầu.

Tới lượt thì được chọn ghế bao lâu nằm ở `seatscape.queue.stay` trong `backend/src/main/resources/application.yml`. `away` là im lặng bao lâu thì coi như đi vắng. Sửa xong thì tắt và bật lại backend.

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

Kết quả ghi vào `docs/danh-gia-goi-y-bang.md` và `docs/danh-gia-goi-y.csv.gz`. Cách đo và nhận xét: [docs/danh-gia-goi-y.md](danh-gia-goi-y.md).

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
