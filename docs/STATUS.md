# Tiến độ

**Hiện tại:** T0 đến T9 đã đạt nghiệm thu. Các phần làm thêm sau đó đều đã vào `main`:

- **Người mua:** so sánh hai ghế, phóng to khi ngồi thử, gửi link ghế cho bạn bè, tìm và lọc sự kiện, mã giảm giá, tự huỷ vé.
- **Quản trị:** chỉnh sơ đồ sân ngoài trời, tạo sự kiện, suất và giá, giờ mở bán, hàng chờ, huỷ suất, soát vé QR, trả vé quét nhầm, nhân viên soát vé, thống kê và xuất Excel.
- **Phần chung:** tải sơ đồ và bảng giá nhanh hơn, dọn giao diện, trang đo thời gian chọn ghế 3D so với 2D.

**Còn nợ:**

- **Windows:** mọi phần thêm từ tối 24/12/2026 (từ soát vé trở đi) mới chạy trên cloud. Lấy code về thì chạy `npm.cmd ci` trong `frontend` rồi bật lại app, database tự nâng lên bản V19.
- **Thiết bị thật:** chưa thử điện thoại, webcam, máy quét cầm tay, bộ gõ tiếng Việt, và chưa mở file xuất ra bằng Excel.
- **Soi chéo:** ChatGPT và Gemini chưa soi các phần trên.
- **Người thật:** chưa khảo sát ai về điểm ghế, chưa đo ai ở trang 3D so với 2D.
- **Bảo mật:** đợt rà ngày 24/12 làm trước mã giảm giá, tạo sự kiện, huỷ vé và xuất Excel. Thư viện `fastexcel` thêm sau đó, chưa đối chiếu lỗ hổng.

**Task kế tiếp:** T10 (đưa lên mạng) tạm gác, app chạy trên máy cho tới khi có yêu cầu triển khai.

## Cập nhật hồ sơ sau chín phần mới, 25/12/2026

README, sơ đồ hệ thống và file này đã khớp với app ở bản 7344861. Chụp lại bảy ảnh cũ trong README: ngồi thử, hai ảnh rạp phim, so sánh, sơ đồ theo giá, thống kê, điện thoại. Ảnh thống kê dùng số liệu giả.

Đã chạy trọn kịch bản demo 5 phút bằng script trên cloud, từ chọn ghế, tư vấn, giành ghế, trả tiền tới soát vé, thống kê, chỉnh sân và hàng chờ: mọi bước, ghế và số tiền đều đúng như kịch bản. Không đổi code nên không chạy lại bộ test.

## Huỷ vé và huỷ suất, 25/12/2026

Khách: mở đơn trong "Vé của tôi", nút "Huỷ vé" dưới các vé. Quản trị: cuối trang sửa suất, nút "Huỷ suất này". Hoàn tiền là mô phỏng, giao diện ghi rõ.

| Yêu cầu | Đã làm |
|---|---|
| Khách tự huỷ | Chọn từng vé hoặc cả đơn, tới 2 tiếng trước giờ diễn. Ghế thành ghế trống ngay, người khác mua được |
| Hoàn đúng tiền | Mỗi vé hoàn đúng số đã trả sau khi giảm giá. Huỷ hết vé thì lượt dùng mã được trả lại. Bấm bao nhiêu lần cũng chỉ hoàn một lần |
| Vé đã vào cửa | Khách không tự huỷ được. Huỷ và quét cùng lúc thì chỉ một bên được |
| Soát vé | Quét vé đã huỷ thì báo "Vé đã bị huỷ" kèm giờ huỷ |
| Quản trị huỷ suất | Bắt buộc ghi lý do. Hoàn mọi vé, kể cả vé đã vào cửa. Phòng trống lại, xếp được suất khác đúng giờ đó |
| Báo cho người đang ở trong app | Đang chọn ghế, xếp hàng, trả tiền hay xem trang khác mà đang giữ ghế thì vài giây tới 15 giây sau thấy suất đã huỷ và lý do |
| Thống kê và Excel | Doanh thu trừ tiền đã hoàn, có thêm số vé huỷ và tổng tiền hoàn |

Database có `V19__cancellations.sql`: thêm cột lý do, giờ và người huỷ vào `event_sessions`, `tickets`, thêm trạng thái `CANCELLED` cho đơn. Đã thử nâng một database bản trước đang có sẵn đơn và vé, rồi huỷ vé cũ đó: chạy đúng. Không thêm thư viện nào. Lý do các lựa chọn: [DECISIONS.md](DECISIONS.md).

Test trên cloud (Linux), chạy lại toàn bộ sau khi mọi phần đêm 24/12 đã ghép vào nhau: 428 test backend, 388 test giao diện, 59 test trên trình duyệt, đều qua. Đã phá thử tám chỗ (khoá vé, khoá ghế, tiền hoàn, trả lượt mã, hạn huỷ, bỏ lượt giữ ghế khi huỷ suất, huỷ lặp lại, lý do ghi trong đơn), chỗ nào test cũng báo hỏng.

**Chưa làm:** chưa test trên Windows và điện thoại thật, chưa nhờ ChatGPT và Gemini soi chéo.

**Biết trước:**

- App không gửi được email hay tin nhắn. Người đã mua chỉ biết suất bị huỷ khi mở app.
- Huỷ suất rồi thì không mở lại được, phải tạo suất mới.
- Chưa huỷ được nhiều suất một lần.
- Doanh thu của một ngày cũ có thể giảm, vì huỷ vé thì trừ vào ngày đã mua.

## Giờ mở bán, 25/12/2026

Trang quản trị, "Sự kiện và suất diễn", form thêm hoặc sửa suất, ô "Hẹn giờ mở bán". Không hẹn thì bán ngay như trước.

| Yêu cầu | Đã làm |
|---|---|
| Hẹn giờ cho từng suất | Phải ở tương lai và trước giờ diễn. Thêm nhiều suất một lần thì cả loạt chung một giờ |
| Khách thấy đếm ngược | Trang chủ và trang sự kiện ghi giờ mở bán. Trang chọn ghế đếm ngược, tới giờ thì nút tự mở, không phải tải lại |
| Backend chặn | Giữ ghế sớm bị trả 409, tính theo giờ của database. Chỉnh đồng hồ máy khách không ăn thua |
| Xem trước | Xem phòng, chọn sẵn ghế, nhờ tư vấn được trước giờ mở bán, trừ suất có hàng chờ |
| Ghép với hàng chờ | Xếp hàng được từ trước, chưa ai được vào. Tới giờ, ai đang mở trang thì bốc thăm, ai tới sau thì xếp tiếp phía sau. Lý do: [DECISIONS.md](DECISIONS.md) |
| Không làm hại người đã mua | Đã có người giữ ghế hoặc đặt vé thì không đổi giờ mở bán được |

Database có `V18__sale_opening_time.sql`: thêm cột `event_sessions.sale_opens_at`. Không thêm thư viện nào.

Test trên cloud (Linux), đã ghép với mọi phần vào main trước đó: 385 test backend, 370 test giao diện, 58 test trên trình duyệt, đều qua. Đã phá thử năm chỗ (chặn giữ ghế sớm, bốc thăm, người vắng mất lá thăm, làm lại hàng chờ khi dời giờ, khoá lúc sửa lịch), chỗ nào test cũng báo hỏng.

**Chưa làm:** chưa test trên Windows và điện thoại thật, chưa nhờ ChatGPT và Gemini soi chéo. Chưa đo tải lúc cả nghìn người chờ sẵn cùng tới giờ mở bán.

**Biết trước:**

- Test "bạn bè mở link" lúc qua lúc rớt, có sẵn từ trước: test bấm lùi khi trang chưa kịp ghi lịch sử. Đã sửa test, chạy 21 lần đều qua.
- Muốn đổi giờ mở bán của nhiều suất đã có thì phải sửa từng suất.
- File sự kiện mẫu không đặt được giờ mở bán, chỉ đặt trên web.
- Suất có hàng chờ thì phải đăng nhập và mở trang trước giờ mở bán mới được bốc thăm. App chưa gửi được lời nhắc.

## Trang đo chọn ghế 3D so với 2D, 25/12/2026

Mở `/study`, không cần đăng nhập, không có link từ trang nào khác. **Chưa đo người nào, chưa có kết quả.** Cách dùng: [do-thoi-gian.md](../khao-sat/do-thoi-gian.md).

| Yêu cầu | Đã làm |
|---|---|
| Công bằng giữa hai cách | 24 người chia bốn nhóm đã bốc thăm sẵn: nửa làm 3D trước, nửa làm 2D trước, hai bộ đề đổi chỗ cho nhau |
| Tự bấm giờ | Từ lúc bấm "Bắt đầu" tới lúc bấm "Xong". Phòng 3D dựng xong mới bắt đầu được, nên không tính thời gian tải |
| Không đụng vé thật | Chỉ đọc sơ đồ phòng, không hỏi suất nào, không gửi gì lên máy chủ. Có test canh |
| Không thu thông tin cá nhân | Chỉ có mã P01 tới P24 |
| Chạy thử không lẫn vào kết quả | Cất riêng, file riêng, báo cáo luôn kèm cảnh báo, trộn hai loại thì script dừng |
| Tính kết quả | `khao-sat/phan-tich-thoi-gian.mjs`, cách tính đã chốt trước khi có dữ liệu |

Không đổi backend, database, không thêm thư viện. Test trên cloud (Linux), đã ghép với các phần vào main trước đó: 336 test giao diện, 56 test trên trình duyệt, 11 test của script khảo sát, đều qua. Ghép thêm phần tạo sự kiện rồi chạy lại 361 test giao diện và 23 test trên trình duyệt có dính tới trang chọn ghế, cũng qua. Backend không đổi nên không chạy lại test backend.

**Biết trước:** số liệu nằm trong trình duyệt của máy đo, xoá dữ liệu duyệt web là mất, nên phải bấm "Tải số liệu" sau mỗi người. Chưa chạy trên Windows, chưa nhờ ChatGPT và Gemini soi chéo.

## Tạo sự kiện và suất diễn trên web, 25/12/2026

Trang quản trị, nút "Sự kiện và suất diễn" (`/admin/events`).

| Yêu cầu | Đã làm |
|---|---|
| Tạo, sửa sự kiện | Tên, loại, thời lượng, giới thiệu. Chưa có suất thì khách chưa thấy |
| Thêm suất | Một lần thêm được nhiều ngày, nhiều giờ, tối đa 60 suất. Một suất không hợp thì không thêm suất nào |
| Giá theo khu | Mỗi khu một giá, thêm giá riêng cho vài hàng. Sân tự chỉnh thì theo giá của sơ đồ, hoặc đặt riêng cho suất |
| Không chồng giờ | Backend chặn, nói rõ đang vướng suất nào. Kéo dài thời lượng mà lấn suất sau cũng bị chặn |
| Không làm hại người đã mua | Đã có người giữ ghế hoặc đặt vé thì không đổi giờ, đổi phòng hay xoá được. Đổi giá thì ghế đang giữ, đã bán vẫn giá cũ |
| Khách đang mở trang | Đổi giá, giờ hay phòng thì trang chọn ghế tự tải lại sau vài giây và báo |
| Khởi động lại | File sự kiện mẫu không ghi đè cái đã sửa trên web, không mở lại suất đã dời hay xoá |

Database có `V17__events_managed_on_web.sql`: thêm cột vào `events`, `event_sessions` và bảng `dropped_showtimes`. Không thêm thư viện nào.

Thêm 60 suất nhà hát (hơn 120.000 ghế) mất 2,6 giây trên cloud, trong lúc đó người khác vẫn giữ ghế được.

Test trên cloud (Linux), đã ghép với mọi phần vào main trước đó: 369 test backend, 354 test giao diện, 56 test trên trình duyệt, đều qua. Đã phá thử khoá lúc sửa lịch, cả hai test đua nhau đều báo hỏng.

**Chưa làm:** chưa test trên Windows và điện thoại thật, chưa nhờ ChatGPT và Gemini soi chéo.

**Biết trước:**

- Sự kiện mới dùng chung một hình hàng ghế, vì tranh vẽ riêng gắn với tên năm sự kiện mẫu. Đổi tên sự kiện mẫu thì cũng mất tranh riêng.
- Chưa xoá được sự kiện, chỉ xoá được suất. Sự kiện không còn suất thì khách không thấy.
- Lúc này chưa huỷ được suất đã có người mua. Đã làm cùng ngày, xem mục "Huỷ vé và huỷ suất".

## Dọn nợ kỹ thuật và soi hàng chờ, 25/12/2026

**Hàng chờ lúc mở bán.** Đọc lại toàn bộ code, tìm được năm lỗi, đều có test rớt trên code cũ trước khi sửa:

| Lỗi | Nay |
|---|---|
| Chưa tới lượt mà gọi thẳng API bỏ giữ ghế thì vẫn được trả lời kèm ghế nào còn trống | Nhận 403 như các API khác. Người đang giữ ghế thì luôn bỏ giữ được |
| Đăng xuất ở tab khác thì trang chọn ghế báo "Lượt chọn ghế của bạn đã hết", dù lượt và ghế đang giữ vẫn còn | Mời đăng nhập lại, xong thì vào tiếp |
| Cũng lúc đó, bấm "Thanh toán" thì bị báo "Bạn không giữ ghế nào" | Đưa tới trang đăng nhập, xong thì về lại trang trả tiền |
| Đang ở trang trả tiền mà đăng xuất ở tab khác thì bị báo là mất ghế | Đưa tới trang đăng nhập |
| Hết lượt, còn giữ ghế, rồi bỏ giữ thì bị đưa thẳng xuống cuối hàng mà không nói gì | Báo hết lượt, bấm mới xếp lại |

Phần đếm người, thứ tự khoá và chỗ chặn giữ ghế không có lỗi. Đã thử hàng 6.000 người trong database: PostgreSQL trả lời khoảng 3.400 lần hỏi mỗi giây, mà 6.000 người hỏi 4 giây một lần thì cần 1.500. Chưa thử 6.000 người đi qua backend.

**Bảng giá.** Backend nhớ sẵn bản đã nén, trình duyệt chỉ tải lại khi giá đổi. Nhà hát 2.059 ghế: lần đầu tải 5 KB thay vì 63 KB, tải lại trang thì 0,3 KB. Ghế nào còn trống vẫn hỏi database mỗi lần. Số liệu: [danh-gia-tai.md](danh-gia-tai.md).

**Test hay rớt** "đang giữ ghế ở ba suất thì dòng nhắc không che mất phần cuối trang": test cuộn trang một lần, trước lúc danh sách suất hiện ra. Cho backend trả lời trễ 1,5 giây thì lần nào cũng rớt. Nay test cuộn lại mỗi lần đo, và vẫn báo hỏng khi dòng nhắc che thật.

**Hai test khác cũng rớt sau các bản vừa vào main:**

- Dải ghế đang chọn trên điện thoại trượt thiếu một khúc, ghế vừa chọn bị cắt mất khoảng 10%. Lỗi thật: app đo lúc ghế mới còn đang nở ra. Nay đo theo cỡ thật, và dải lại trượt êm như trước.
- Bộ lọc ở trang chủ "xê dịch 2 đến 5 pixel" khi lọc: app không sai, test đo lúc trang còn đang trượt lên. Nay test chờ trang đứng yên rồi mới đo.

Test trên cloud (Linux), đã ghép với các phần vào main trước đó, kể cả mã giảm giá và tải Excel: 335 test backend, 329 test giao diện, 55 test trên trình duyệt, đều qua. Không đổi database, không thêm thư viện. Chưa chạy trên Windows, chưa nhờ ChatGPT và Gemini soi chéo.

**Biết trước:** ai hết lượt đúng lúc đang bấm giữ ghế thì trong phòng có thể dư ra một người trong vài phút. Không ảnh hưởng tới ghế, nên để vậy.

## Tải Excel và trả vé quét nhầm, 25/12/2026

| Yêu cầu | Đã làm |
|---|---|
| Tải thống kê ra Excel | Nút "Tải Excel" ở trang thống kê, theo đúng bộ lọc đang chọn. File có bốn trang: tổng quan, từng suất, từng khu, theo ngày mua. Tiền, ngày và phần trăm là số thật nên cộng, lọc được ngay |
| Trả vé quét nhầm | Trang soát vé, mục "Quét nhầm?" (`/admin/check-in/{id}/returns`). Tìm theo số vé hoặc ghế, phải ghi lý do |
| Không để lợi dụng cho người vào lậu | Chỉ quản trị trả được, nhân viên bị backend từ chối (403). Lần nào cũng ghi lại ai đã quét, ai đã trả, lúc nào, vì sao. Vé từng được trả mà quét lại thì màn hình ở cửa có ghi |

Database có thêm bảng `ticket_returns` và cột `tickets.used_by` (`V16__ticket_returns.sql`). Backend có thêm thư viện `fastexcel`, Maven tự tải khi chạy.

Test trên cloud (Linux), đã ghép với phần mã giảm giá: 332 test backend, 325 test giao diện, đều qua, trong đó 50 lượt cùng trả một vé thì đúng một lượt trả được. Trên trình duyệt: 50 test qua trước khi ghép các phần khác, ghép xong chạy lại 14 test về mua vé, soát vé, nhân viên, thống kê, mã giảm giá, hàng chờ và gửi link. Có một test giành ghế rớt khi hai nhóm test chạy song song trên cùng database, chạy riêng hai lần thì đều qua.

**Chưa làm:** chưa chạy trên Windows, chưa mở file bằng Excel thật (mới mở bằng LibreOffice), chưa nhờ ChatGPT và Gemini soi chéo.

**Biết trước:**

- Vé quét trước bản này thì không biết ai đã quét.
- Trang theo ngày mua chỉ có 30 ngày gần nhất, giống biểu đồ trên web.

## Mã giảm giá, 25/12/2026

Trang quản trị, nút "Mã giảm giá" (`/admin/discounts`). Người mua nhập mã ở trang thanh toán.

| Yêu cầu | Đã làm |
|---|---|
| Quản trị tạo mã | Giảm theo phần trăm hoặc số tiền, đặt ngày cuối được dùng (giờ Việt Nam) và số lượt. Ngừng rồi mở lại được, không sửa và không xoá được |
| Người mua nhập mã | Bấm "Áp dụng" thì thấy ngay được giảm bao nhiêu. Không dùng được thì ghi rõ: không có mã này, đã ngừng, hết hạn, hết lượt, hay đã dùng rồi |
| Không vượt số lượt | 60 người trả tiền cùng lúc bằng một mã có 7 lượt: đúng 7 người được giảm, 53 người còn lại vẫn giữ ghế và được báo hết lượt |
| Mỗi người một lần | Trả tiền hai suất cùng lúc bằng một mã thì chỉ một đơn được giảm |
| Tiền trong đơn | Đơn ghi tiền gốc, tiền giảm, tiền thật thu. Mỗi vé cũng ghi giá và phần giảm của nó, để sau này hoàn tiền từng vé |
| Doanh thu | Trang quản trị và trang thống kê tính theo tiền thật thu |

Database có thêm bảng `discount_codes` và các cột tiền ở `orders`, `tickets` (`V15__discount_codes.sql`). Đã thử nâng cấp từ bản cũ có sẵn đơn và vé: vé cũ được điền đúng giá. Không thêm thư viện nào.

Test trên cloud (Linux): 325 test backend và 319 test giao diện đều qua. Trên trình duyệt 53 trong 55 test qua. Hai test rớt không thuộc phần này, bản main chưa có mã giảm giá cũng rớt y hệt: "chọn nhiều ghế thì dải ghế tự trượt tới ghế vừa chọn" (`motion.spec.ts`) và "lọc còn ít sự kiện thì bộ lọc đứng yên" (`filter.spec.ts`). Đã phá thử khoá đếm lượt, test báo hỏng.

**Chưa làm:** chưa chạy trên Windows và điện thoại thật, chưa nhờ ChatGPT và Gemini soi chéo.

**Biết trước:**

- Mã áp dụng cho mọi sự kiện, chưa giới hạn được theo sự kiện, theo giá tối thiểu hay mức giảm tối đa.
- Một người có nhiều tài khoản thì dùng được một mã nhiều lần.
- Áp dụng mã chưa giữ chỗ lượt nào, nên mã có thể hết đúng lúc bấm trả tiền. Khi đó trang tính lại theo giá gốc và hỏi có mua tiếp không.
- Tải lại trang thanh toán thì phải nhập mã lại.

## Gửi link ghế cho bạn bè, 25/12/2026

Trang chọn ghế, chọn ít nhất một ghế rồi bấm "Gửi bạn bè". Máy tính thì chép link, điện thoại thì mở bảng chia sẻ của máy.

| Trường hợp | Người mở link thấy gì |
|---|---|
| Người gửi đang ngồi thử hay so sánh | Mở ra là đúng ghế và góc nhìn đó. Chưa gửi kèm hướng đang kéo nhìn quanh và mức phóng to, nên luôn nhìn về sân khấu ở mức ban đầu |
| Ghế còn trống | Ghế có màu hồng, ghi "Bạn bè gửi", bấm một cái là chọn hết. Không tự chọn giùm |
| Ghế đang có người giữ hoặc đã bán | Nói rõ, và nhắc có thể chính người gửi đang giữ hay đã mua. Vẫn ngồi thử được |
| Suất đã ngừng bán | Nói rõ, vẫn xem được ghế |
| Suất có hàng chờ | Xếp hàng như mọi người, tới lượt thì thấy ghế bạn bè gửi |

Link chỉ có số của suất và số của ghế. Không đổi backend, database, không thêm thư viện.

Test trên cloud (Linux), đã ghép với phần phóng to khi ngồi thử: 282 test giao diện, 52 test trên trình duyệt, đều qua. Chưa nhờ ChatGPT và Gemini soi chéo.

Biết trước, chưa xử lý: app còn chạy trên máy nên link chỉ mở được trên chính máy đó. Bảng chia sẻ của điện thoại chưa thử trên máy thật. Chưa chạy trên Windows.

## Phóng to, thu nhỏ khi ngồi thử, 25/12/2026

Đo góc nhìn trên web so với mắt người trước, rồi mới sửa. Đo 12 ghế ở ba phòng, trên khung laptop 1536x864 và điện thoại dọc 390x844.

| Câu hỏi | Kết quả |
|---|---|
| Vị trí mắt, hướng nhìn có đúng không | Đúng. Bề ngang màn chiếu, sân khấu tính tay và đo trên ảnh lệch nhiều nhất 0,18 độ ở 15 trong 24 hình. 9 hình còn lại tràn khung hoặc vạch quá mảnh nên không đo được |
| Có thấy rộng bằng mắt không | Không. Hai mắt thấy khoảng 200 độ ngang, trong đó 120 độ cả hai mắt cùng thấy ([bài giảng của Stanford](https://web.stanford.edu/class/ee267/lectures/lecture5.pdf)). Web cho 91,5 độ trên laptop, 50 độ trên điện thoại dọc |
| Có to bằng ngoài đời không | Không. Laptop 15,6 inch cách mắt 59 cm thì mọi thứ nhỏ hơn chừng 3,5 lần, điện thoại 4 đến 5 lần. Đây là số tính, không phải đo trên máy thật |

Đã thêm: lăn chuột, chụm hai ngón, hoặc hai nút ở góc phải. Lúc mới ngồi xuống vẫn như cũ. Phóng hết cỡ trên laptop đó thì còn nhỏ hơn ngoài đời chừng 1,5 lần. Trên điện thoại dọc, thu nhỏ hết cỡ thì ghế nào của rạp phim mẫu cũng thấy trọn màn chiếu, trước đây 90 trong 150 ghế phải kéo mới thấy hết.

Test trên cloud (Linux): 272 test giao diện, 50 test trên trình duyệt, đều qua. Đã phá thử phần hai ngón, test báo hỏng. Không đổi backend, không thêm thư viện.

**Chưa làm:** chưa chạy trên Windows và điện thoại thật, chưa nhờ ChatGPT và Gemini soi chéo.

**Biết trước:**

- So sánh hai ghế chưa phóng to được.
- Cảnh 3D là phòng trống, không có người ngồi trước. Sàn nhà hát phẳng nên ngoài đời dễ bị che hơn hình. Muốn biết thì đọc mục bị che trong bảng điểm.

## Tìm và lọc sự kiện, 25/12/2026

Trang chủ có ô tìm theo tên và ba ô lọc: loại, ngày, giá. Gõ tới đâu lọc tới đó, không cần bấm nút.

| Yêu cầu | Đã làm |
|---|---|
| Tìm không dấu | "dem gio" ra "Đêm Gió Bến Sông". Gõ thiếu chữ, đảo thứ tự hay gõ hoa đều được |
| Lọc theo ngày | Hôm nay, ngày mai, cuối tuần này, hoặc một ngày có suất. Tính theo giờ Việt Nam |
| Lọc theo giá | Có vé từ 100.000, 200.000, 500.000 hoặc 1.000.000 đồng trở xuống |
| Lọc ngày cùng với giá | Phải khớp trong cùng một suất. Thẻ sự kiện ghi ngày và giá của suất khớp |
| Không mất bộ lọc | Nằm trên địa chỉ trang: tải lại, bấm lùi hay gửi link đều còn |

`GET /api/events` trả về ngày và giá thấp nhất của từng suất (`sessions`), thay cho ba số tổng hợp trước đây. Không đổi database, không thêm thư viện.

Test trên cloud (Linux): 308 test backend, 289 test giao diện, 50 test trên trình duyệt, đều qua.

**Chưa làm:** chưa test trên Windows và điện thoại thật, chưa thử bộ gõ tiếng Việt thật, chưa nhờ ChatGPT và Gemini soi chéo.

**Biết trước:**

- Giá để lọc là giá thấp nhất của suất, kể cả khi hạng ghế đó đã bán hết. Trang sự kiện cũng ghi giá theo cách này.
- Bấm vào sự kiện thì trang sự kiện vẫn liệt kê mọi suất, không chỉ những suất vừa lọc.
- Trên màn hình rộng 320, thanh trên cùng tràn ra ngoài 2 điểm ảnh khi chưa đăng nhập. Không phải do phần này, chưa sửa.

## Cập nhật hồ sơ lần trước, 25/12/2026

README có số đo mới (soát vé, tải sơ đồ, hàng chờ), tách rõ phần nào đã chạy trên Windows, phần nào mới chạy trên cloud. Chụp lại bốn ảnh đã cũ: ngồi thử, sơ đồ theo giá, tư vấn ghế, điện thoại. Không đổi code.

Chạy lại trên cloud (Linux) ở bản a3435a2: 307 test backend, 267 test giao diện, 48 test trên trình duyệt. Lần chạy đủ, ba nhóm song song, có 47 test qua và một test rớt: "đang giữ ghế ở ba suất thì dòng nhắc không che mất phần cuối trang". Chạy riêng test đó ba lần thì đều qua. Đã sửa test này, xem mục ở trên.

## Hàng chờ lúc mở bán, 24/12/2026

Trang quản trị, nút "Hàng chờ" (`/admin/queues`). Bật riêng cho từng suất, mặc định tắt. Tắt thì app chạy như trước.

| Yêu cầu | Đã làm |
|---|---|
| Chỉ một số người chọn ghế cùng lúc | Quản trị đặt con số cho từng suất, đổi được lúc đang bán. Ai tới sau thì thấy còn bao nhiêu người trước mình, tới lượt là tự vào |
| Chặn ở backend | Chưa tới lượt thì xem ghế trống, giữ ghế và tư vấn ghế đều nhận 403, gọi thẳng API cũng vậy |
| Không ai chiếm chỗ mãi | Vào rồi có 10 phút để giữ ghế, có đồng hồ. Giữ được thì theo giờ giữ ghế. Hết lượt hoặc mua xong thì người sau vào |
| Đóng trang rồi quay lại | Quá 2 phút không hỏi thì người sau được vào trước, quay lại vẫn còn chỗ cũ |

Database có thêm bảng `queue_entries` và cột `event_sessions.max_inside` (`V14__sale_queue.sql`). Không thêm thư viện nào.

Đo với 400 người cùng vào, cho 50 người vào cùng lúc: không lúc nào quá 50 người ở trong, hơn 900 lần giữ ghế khi chưa tới lượt mỗi lượt đo đều bị chặn, không có vé trùng. Số liệu: [danh-gia-tai.md](danh-gia-tai.md).

Test trên cloud (Linux), đã ghép với phần nhân viên soát vé và phần soi lỗi: 307 test backend, 267 test giao diện, 48 test trên trình duyệt, đều qua. Đã phá thử khoá đếm người và chỗ chặn giữ ghế, test đều báo hỏng.

**Chưa làm:** chưa test trên Windows và điện thoại thật, chưa nhờ ChatGPT và Gemini soi chéo.

**Biết trước:**

- Phải đăng nhập mới xếp hàng được. Khách chưa đăng nhập không xem được sơ đồ của suất đang có hàng chờ.
- Một người có nhiều tài khoản thì có nhiều chỗ trong hàng.
- Vào rồi đóng trang mà không mua thì chỗ đó trống tới hết 10 phút.

## Soi lỗi các phần mới, 24/12/2026

Đọc lại code và chạy thử bốn phần vừa vào main: soát vé, tải sơ đồ nhanh, thống kê, dọn giao diện. Tìm được chín lỗi, đều có test tái hiện trước khi sửa.

| Phần | Lỗi | Nay |
|---|---|---|
| Soát vé | Hai vé cùng nằm trong hình (trang vé xếp hai mã cạnh nhau) thì vé vừa cho vào bị quét lại, báo đỏ "Vé đã dùng" | Mỗi vé quét một lần cho tới khi trong hình không còn mã nào |
| Soát vé | Máy quét cầm tay bắn vé sau lúc vé trước chưa kiểm tra xong thì hai mã dính vào nhau, vé thật thành "Vé giả" | Ô nhập bôi đen sẵn mã chưa gửi, bắn vé khác là thay hẳn |
| Soát vé | Bấm "Quét vé tiếp" xong thì con trỏ rời ô nhập, máy quét cầm tay gõ vào chỗ trống | Đang dùng ô nhập thì con trỏ về lại ô đó |
| Soát vé | Bộ gõ tiếng Việt đổi "dd" thành "đ" thì vé thật bị báo là vé giả | Nhắc tắt bộ gõ, không gửi mã hỏng đi |
| Tải sơ đồ | Một yêu cầu có đầu mục `Accept-Encoding` dài 7 KB làm máy chủ bận gần 1 giây, không cần đăng nhập | Khoảng 0,01 giây |
| Thống kê | Chưa đăng nhập mà mở link có bộ lọc thì đăng nhập xong mất bộ lọc | Còn nguyên |
| Thống kê | Trên điện thoại chạm vào cột của biểu đồ thì số tắt ngay. Chỉ có vé 0 đồng thì ghi là không bán được vé nào | Số ở lại để đọc. Ghi là có mấy vé miễn phí |
| Dọn giao diện | Đang giữ ghế ở từ hai suất thì dòng nhắc che mất cuối trang, cuộn cũng không tới | Chừa chỗ đúng bằng chiều cao của dòng nhắc |

Cũng đã thử mà không thấy lỗi: 20 luồng đọc sơ đồ liên tục (915 lượt) trong lúc ban tổ chức lưu 26 lần, không lượt nào nhận bản cũ; tổng vé và tiền ở ba phần của trang thống kê khớp nhau; bảy trang ở bề ngang 320 và 390 không bị tràn; in vé lúc đang có dòng nhắc vẫn gọn một trang.

Test trên cloud (Linux), sau khi ghép với phần nhân viên soát vé: 287 test backend, 260 test giao diện, 47 test trên trình duyệt, đều qua. Không đổi database, không thêm thư viện.

**Chưa làm:** chưa chạy trên Windows, camera thật, máy quét cầm tay thật và bộ gõ thật (mới thử bằng cách giả lập). Chưa nhờ ChatGPT và Gemini soi chéo.

## Nhân viên soát vé, 24/12/2026

Trang quản trị, nút "Nhân viên soát vé" (`/admin/staff`).

| Yêu cầu | Đã làm |
|---|---|
| Nhân viên chỉ soát được vé | Vào "Tài khoản", "Soát vé". Doanh thu, đơn, thống kê, sơ đồ sân và trang cấp quyền đều bị backend từ chối (403) |
| Cấp quyền | Nhân viên tự tạo tài khoản, quản trị nhập email đó. Nhân viên đăng nhập lại là soát được |
| Gỡ quyền | Bấm "Gỡ quyền", người đó bị đăng xuất ngay |

Database có thêm vai trò `STAFF` (`V13__staff_role.sql`). Không thêm thư viện nào.

Test trên cloud (Linux): 289 test backend, 254 test giao diện, 45 test trên trình duyệt, đều qua.

**Chưa làm:** chưa test trên Windows và điện thoại thật, chưa nhờ ChatGPT và Gemini soi chéo.

## Dọn giao diện, 24/12/2026

Soi cả app theo mười mẹo trong một clip về giao diện, sửa chỗ nào còn vướng.

| Mẹo | Kết quả |
|---|---|
| Không viền màu bên trái thẻ | App không có |
| Bỏ chữ thừa, viết đơn giản | Trang vé không lặp tên, giờ, chỗ ở đầu trang. Rút gọn chữ ở trang chủ, tài khoản, thanh toán, quản trị, thống kê, chọn ghế |
| Không chồng hộp thoại | App không có |
| Nhãn chỉ cho ngoại lệ | Chỉ ghi số ghế khi còn dưới 20. Trạng thái đơn và suất chỉ hiện khi khác thường |
| Trang không nhảy lúc tải | Cho API chậm 0,7 giây rồi đo độ nhảy (CLS) của chín trang, ở cỡ máy tính và điện thoại: cao nhất 0,262, nay đều là 0 |
| Bấm được cả dòng | Bảng từng sự kiện ở trang thống kê, sân ở trang quản trị, dòng nhắc giữ ghế, thẻ gợi ý ghế |
| Theo app thật | Tổng tiền nằm ngay trên nút thanh toán |
| Một màn chờ | Trang cần đăng nhập trước đây hiện hai màn chờ nối nhau, nay một |

Test trên cloud (Linux): 244 test giao diện, 44 test trên trình duyệt, đều qua. Không đổi backend và database.

**Chưa làm:** chưa chạy trên Windows và điện thoại thật, chưa nhờ ChatGPT và Gemini soi chéo.

## Thống kê bán vé, 24/12/2026

Trang quản trị, nút "Thống kê bán vé" (`/admin/stats`). Chỉ quản trị xem được.

| Yêu cầu | Đã làm |
|---|---|
| Doanh thu | Tổng tiền, số vé, giá trung bình một vé, và biểu đồ tiền thu theo ngày mua trong 30 ngày gần nhất |
| Tỉ lệ lấp đầy | Tính chung, từng khu, từng sự kiện. Chọn một sự kiện thì xem được từng suất |
| Khu nào bán chạy | Bảng các khu, khu có tỉ lệ ghế đã bán cao nhất đứng trên |
| Lọc | Theo sự kiện, theo suất sắp diễn hoặc đã diễn. Bộ lọc nằm trên địa chỉ trang nên nút lùi và tải lại trang đều đúng |

Test trên máy cloud: 267 test backend, 229 test giao diện, 40 test trên trình duyệt, đều qua. Không đổi database.

**Chưa làm:** chưa test trên Windows, chưa thử điện thoại thật, chưa nhờ ChatGPT và Gemini soi chéo.

**Biết trước:** số liệu không tự nhảy, phải bấm "Cập nhật". Suất đã huỷ không được tính.

## Soát vé bằng QR, 24/12/2026

Trang quản trị, bấm "Soát vé ở cửa", chọn suất rồi đưa mã QR vào camera.

| Yêu cầu | Đã làm |
|---|---|
| Biết vé dùng được hay không | Năm kết quả: cho vào, vé đã dùng (kèm giờ vào tới từng giây), vé của suất khác, vé đã huỷ, vé giả hoặc sai mã. Khác nhau cả màu, dấu và chữ |
| Một vé chỉ vào được một lần | Test cho 200 lượt cùng quét một vé cùng lúc trên PostgreSQL thật: đúng 1 lượt được vào, 199 lượt nhận "đã dùng" |
| Không có camera vẫn soát được | Chụp hoặc chọn ảnh mã QR, gõ dòng chữ dưới mã QR, hoặc máy quét cầm tay |
| Người mua biết vé đã dùng | Trang vé ghi "Đã dùng lúc ..." |
| Chỉ quản trị và nhân viên soát được | Khách nhận 401, người mua nhận 403 |

Database có thêm cột `tickets.used_at` (`V12__ticket_check_in.sql`). Giao diện có thêm thư viện `qr`, nên lấy code về phải chạy `npm.cmd ci` trong `frontend`.

Test sau khi gộp với phần thống kê: 277 test backend, 243 test giao diện, đều qua. Trên trình duyệt: 40 test qua trước khi gộp, sau khi gộp chạy lại 9 test về mua vé, soát vé, sơ đồ sân và thống kê, đều qua. Tất cả chạy trên máy cloud (Linux). Camera được thử bằng thiết bị giả của Chromium, quay một mã QR nghiêng 12 độ.

**Chưa làm:** chưa thử camera thật, điện thoại thật và máy Windows. Chưa có ChatGPT và Gemini soi chéo.

**Biết trước:**
- App mặc định chỉ mở được trên máy đang chạy nó, và trình duyệt chỉ cho trang `https` dùng camera. Muốn cầm điện thoại đi soát vé thì phải chờ đưa lên mạng (T10). Bây giờ dùng webcam của máy tính.
- Quét nhầm thì quản trị trả vé về chưa dùng được, xem mục "Tải Excel và trả vé quét nhầm".
- Số người đã vào chỉ cập nhật khi chính máy đó quét. Nhiều cửa thì tải lại trang để thấy tổng mới nhất.

## Tải sơ đồ nhà hát nhanh hơn, 24/12/2026

Backend nhớ sẵn sơ đồ đã nén, trình duyệt cất lại và chỉ tải khi sơ đồ đổi. Lần đầu tải 56 KB thay vì 677 KB, tải lại trang thì gần như không tải gì. 400 người vào cùng lúc thì chờ sơ đồ khoảng 1 giây thay vì 2,7 giây. Số đo: [danh-gia-tai.md](danh-gia-tai.md). Ban tổ chức chỉnh sơ đồ thì người mua vẫn thấy bản mới ngay.

Test trên cloud (Linux), sau khi ghép với phần thống kê và soát vé: 279 test backend, 243 test giao diện, 41 test trên trình duyệt, đều qua. Một test trên trình duyệt thỉnh thoảng rớt vì chụp lúc phòng chưa kịp vẽ, đã sửa test. Không đổi database. Chưa chạy trên Windows, chưa có ChatGPT và Gemini soi chéo.

**Biết trước:** Sửa thẳng bảng ghế bằng SQL thì phải khởi động lại backend mới thấy.

## So sánh hai ghế, 24/12/2026

Chọn từ hai ghế trở lên rồi bấm "So sánh góc nhìn". Hai ghế ở đâu trong phòng cũng được, miễn là cùng suất.

| Yêu cầu | Đã làm |
|---|---|
| Thấy hai góc nhìn cùng lúc | Hai khung 3D trên một màn hình, kéo khung nào thì khung đó quay |
| Biết trả thêm tiền thì được gì | Một câu tóm tắt, ví dụ "Sàn C15 đắt hơn 1.350.000 ₫, hơn 31 điểm", và bảng giá, điểm, khoảng cách, độ lệch, độ ngước, che khuất. Dòng nào ghế nào hơn thì in đậm ghế đó |
| Chọn nhiều hơn hai ghế | Mỗi bên có ô để đổi sang ghế khác đang chọn |
| Thoát ra | Esc, nút lùi của trình duyệt, hoặc bấm lại nút. Bỏ chọn hay bị người khác lấy mất một ghế thì cũng thoát |
| Máy không vẽ được 3D | Thay hai góc nhìn bằng sơ đồ nhỏ chỉ chỗ ghế, bảng số vẫn đủ |

Test trên Windows 11: 259 test backend, 218 test giao diện, 39 test trên trình duyệt (Chrome thật), đều qua. Không đổi backend và database.

**ChatGPT soi chéo** được sáu lỗi, đã sửa:

- Mất một ghế đang so rồi bấm Tiến thì phải lùi thừa một bước mới rời được trang.
- Phần so sánh tự đóng thì bàn phím nhảy tới nút giữ ghế, bấm Enter là giữ ghế ngoài ý muốn.
- Đang ngồi thử mà mở so sánh thì camera cũ vẫn bay ngầm hơn một giây, bắt cả hai hình vẽ lại vô ích.
- Mỗi khung hình lại tính mức chi tiết của mọi ghế hai lần, dù hai chỗ ngồi không đổi.
- Đang kéo dở mà đổi ghế bằng bàn phím thì cú kéo cũ quay luôn ghế mới.
- Suất đã ngừng bán vẫn gợi ý chọn thêm ghế để so.

**Gemini soi chéo** được mười điểm, đều đúng và đã sửa. Các điểm đáng kể:

- Cửa sổ rộng mà thấp thì bảng số đẩy hai hình dẹp gần hết. Giờ bảng chiếm nhiều nhất một nửa rồi cuộn. Lời nhắc ở thanh dưới từng bị ép còn mỗi dòng một chữ ở cửa sổ hẹp hơn 900 điểm ảnh, giờ có dòng riêng.
- Điện thoại xoay ngang thì giá tiền triệu tràn ra khỏi cột.
- Trình đọc màn hình không đọc tên dòng cho cột bên trái, vì tên dòng nằm giữa bảng.
- Ghế thứ ba bị người khác lấy lúc đang đứng ở ô đổi ghế thì bàn phím vẫn nhảy tới nút giữ ghế.
- Suất ngừng bán giữa chừng thì bấm giữ ghế không thấy lý do.

**FPS trên máy Windows** (nhà hát 2.059 ghế, vẽ 1920x1080), đo lúc máy đang mở trình duyệt khác chạy nặng nên số thấp hơn các lần đo trước:

| Cảnh | Bản trước khi có so sánh | Bản này, hai lần đo |
|---|---|---|
| Xoay toàn cảnh | 39,1 | 43,0 và 41,7 |
| Ngồi thử, nhìn quanh | 28,4 | 28,9 và 30,3 |
| So sánh, kéo một bên | không có | 27,7 và 32,7 |

So sánh mượt ngang ngồi thử dù vẽ gần gấp đôi số tam giác, và phần mới không làm cảnh cũ chậm đi. Lúc máy rảnh, bản cũ từng đo được 58 đến 60.

**Chưa làm:** chưa thử điện thoại thật, chưa đo FPS lúc máy rảnh.

**Biết trước:** điện thoại xoay ngang rất nhỏ (568x320) thì lời nhắc ở thanh dưới vẫn đè lên tên ghế. Cảnh 3D là phòng trống, nên bị che nhiều hay ít phải đọc ở bảng chứ hình không cho thấy. Nhìn quanh trong khung chỉ làm được bằng chuột hoặc ngón tay, giống lúc ngồi thử.

## Sửa các lỗi nhỏ còn nợ, 24/12/2026

| Chỗ cũ | Bây giờ |
|---|---|
| Tải trang chọn ghế đúng lúc ban tổ chức lưu sơ đồ thì có thể nhận sơ đồ mới kèm giá cũ, và cứ vậy cho tới lần đổi sơ đồ kế tiếp | Hỏi giá sau khi đã có sơ đồ, nên giá không bao giờ cũ hơn sơ đồ |
| Người khác đăng nhập trên cùng máy thì dòng nhắc giữ ghế mất luôn, người đang giữ quay lại cũng không thấy | Suất được nhớ tới khi hết lượt giữ. Người khác không thấy dòng nhắc của mình |
| App gợi ý cả ghế mà người đó phải chờ 1 phút mới giữ lại được | Bỏ các ghế đó ra khỏi gợi ý của riêng họ, hết 1 phút thì gợi ý lại |
| Hộp hỏi "chưa lưu" ở trang chỉnh sơ đồ để bàn phím chạy ra trang phía sau, bấm Esc không đóng | Bàn phím ở trong hộp, Esc là ở lại, đóng thì quay về đúng link vừa bấm |
| Phòng tự chỉnh đang lưu cấu hình cũ không còn hợp lệ, thêm `prices` vào file để chỉnh trên web thì backend không bật được | Bật được, cấu hình lấy từ file mới |

Dòng cuối trước đây ghi nhầm là "hàng cách nhau dưới 0,6 m". Hàng dưới 0,6 m thì từ bản đầu tới giờ backend luôn từ chối và nói rõ file nào sai. Chỗ gây lỗi thật là hai ghế cạnh nhau gần dưới 0,6 m: bản đầu cho từ 0,4 m, ghế rạp bây giờ cần 0,6 m.

Test: 259 test backend, 206 test giao diện, 37 test trên trình duyệt, đều qua, chạy trên máy cloud (Linux). Bốn test mới đã thử trên code cũ và đều rớt. Không đổi database.

**Biết trước, chưa sửa:** ban tổ chức đổi giá lúc một ghế đang có người giữ, khách khác mở trang rồi ghế đó được nhả ra, thì trang của khách vẫn ghi giá cũ của ghế này cho tới khi tải lại. Bấm giữ là thấy đúng giá mới trước khi trả tiền.

## Kiểm tra trên máy Windows và soi chéo, 24/12/2026

Mục này trả các món "chưa chạy trên Windows, chưa đo FPS, chưa có ChatGPT và Gemini soi chéo" ghi ở mọi mục bên dưới.

**Test trên Windows 11:** 257 test backend, 204 test giao diện, 36 test trên trình duyệt (Chrome thật), đều qua.

**Bật app bằng một lệnh:** chạy đúng trên Windows. Lần đầu mất 56 giây, tính cả đóng gói và tạo database. Không hiện cửa sổ đen, đóng PowerShell thì app vẫn chạy, bật lại lúc đang chạy thì không mở thêm gì. Chưa thử bật lúc mất mạng trên Windows, mới thử trên Linux.

**FPS** ở 1920 x 1080, laptop Ryzen 5 3450U, đồ hoạ tích hợp, màn hình 60 Hz:

| Phòng | Xoay toàn cảnh | Ngồi nhìn quanh |
|---|---|---|
| Nhà hát Sóng Đêm, 2.059 ghế | 59,5 | 58,0 |
| Sân Bến Gió | 60,1 | 60,1 |
| Rạp Sao Đêm | 60,0 | 59,5 |

Cửa sổ Chrome bị thu nhỏ hay bị che lúc đo thì số tụt xuống khoảng 30, phải đo lại.

**Lỗi chỉ lộ ra trên Windows, đã sửa:** màn hình phóng 125% thì bấm sát mép ghế 3D có lúc không ăn, thử 17 lần hụt 2. Sửa xong thử 17 lần không hụt lần nào.

**ChatGPT và Gemini soi chéo** các phần làm ngày 24/12, không thấy đường nào bán trùng vé. Đã sửa:

- Đổi giá lúc ghế đang có người giữ: họ bỏ giữ rồi mà người sau vẫn mua được theo giá cũ. Database lên V11.
- Một lần tải sơ đồ đọc database nhiều lượt, trúng lúc lưu sơ đồ thì trộn bản cũ với bản mới.
- Hộp tư vấn báo lỗi khi app gợi ý ghế vừa được thêm vào sơ đồ. Bây giờ nhắc tìm lại.
- Câu trả lời đăng nhập đến muộn đè lên lần đăng nhập mới hơn, và chờ mãi khi mạng treo.
- Lượt gọi AI chờ lâu bị tính vào phút trước.
- Điện thoại xoay ngang: chú thích màu bị ép mất trong lúc xem phòng 3D.
- Trang chỉnh sơ đồ: sửa được ô trong lúc đang lưu, lăn chuột làm đổi số trong ô.
- Nhấn ra ngoài rồi thả trên ghế vẫn chọn ghế đó, bấm nút Tiến rồi đứng dậy thì phải lùi hai lần, nút rộng lún nhiều nên bấm sát mép không ăn.
- Lệnh bật app: thư mục có dấu tiếng Việt, `JAVA_HOME` chỉ khai trong `.env`.

Năm lỗi nhỏ còn lại của lần soi này đã sửa ở mục trên.

## Chuyển động của giao diện, 24/12/2026

Trước đó chỉ có camera 3D là chuyển động mượt, còn lại đều đổi ngay lập tức.

| Chỗ | Bây giờ |
|---|---|
| Nút, link, ô nhập | Màu chuyển dần, nhấn vào thì nút lún nhẹ |
| Nút gạt Phòng 3D / Sơ đồ 2D | Miếng trắng trượt qua lại, hai cách xem mờ dần vào nhau |
| Nút + và − của sơ đồ, chạm để phóng to | Sơ đồ lướt tới cỡ mới, bấm dồn vẫn dừng đúng chỗ |
| Chọn ghế | Dấu tick và nhãn ghế nảy nhẹ. Trên điện thoại, dải ghế tự trượt tới ghế vừa chọn |
| Hộp tư vấn, bảng điểm, thông báo, dòng nhắc giữ ghế | Hiện ra và mở ra từ từ. Hộp tư vấn đóng cũng từ từ |
| Chuyển trang, danh sách sự kiện, vé, ảnh ở trang chủ | Hiện dần, các thẻ vào lần lượt |

Máy bật "giảm chuyển động" thì không có chuyển động nào. Không thêm thư viện, không đổi backend và database.

Test: 202 test giao diện, 35 test trên trình duyệt (thêm 3), chạy qua trên máy cloud (Linux). Đo nhịp khung hình của sơ đồ 2D ở phòng concert, trước và sau: số khung chậm bằng nhau.

**Chưa làm:** chưa xem trên điện thoại thật và máy Windows. Máy cloud không có card đồ hoạ nên số đo ở trên chỉ để so trước với sau.

**Biết trước:** thông báo và nhãn ghế bị bỏ thì vẫn mất ngay. Trên điện thoại, bảng điểm mở ra từ từ nhưng gập lại ngay. Trình duyệt chưa hỗ trợ thì phần gập mở ra ngay và hộp tư vấn đóng ngay, vẫn dùng được bình thường.

## Bật app bằng một lệnh, 24/12/2026

`node scripts/app.mjs start` bật database, backend, giao diện và báo khi mở được app. `stop` tắt những gì lệnh đó đã bật, `reset` trả dữ liệu về ban đầu. Cách dùng ở [README](../README.md#chạy-hằng-ngày). Đây là cách chạy demo khi mạng lỗi mà T10 yêu cầu.

| Yêu cầu | Đã thử trên máy cloud (Linux) |
|---|---|
| Một lệnh bật đủ và báo lúc mở được | Báo xong là gọi API qua giao diện được ngay. Bật lại lần hai khi app đang chạy thì không mở thêm gì |
| Không có mạng vẫn bật được | Ngắt hẳn mạng, xoá bộ nhớ tạm của Vite, sửa code backend rồi bật: đóng gói và lên được. Mở trang chủ và phòng 3D, không có yêu cầu nào ra ngoài máy |
| Chỉ tắt những gì đã bật | Database bật tay từ trước thì để nguyên. Số tiến trình cũ nay thuộc chương trình khác thì không bị tắt |
| Hỏi trước khi xoá, chỉ đụng database của dự án | Trả lời khác `XOA` hoặc bấm bỏ ngang thì dữ liệu còn nguyên. Trỏ `DB_PORT` vào một PostgreSQL khác thì lệnh từ chối, database bên đó còn nguyên |

**Chưa thử trên Windows,** gồm: chạy ẩn không hiện cửa sổ đen, app còn chạy sau khi đóng PowerShell, gọi `mvnw.cmd`, tìm đường dẫn Java, nhận ra tiến trình bằng PowerShell. Máy cloud dùng PostgreSQL 16 cho lần thử này, dự án dùng 17.

**Biết trước:** trên Windows, lệnh tắt dừng backend ngay lập tức chứ không chờ yêu cầu đang chạy dở. PostgreSQL tự huỷ giao dịch dở nên dữ liệu không hỏng.

## Soạn khảo sát người dùng, 24/12/2026

Có sẵn trong [khao-sat](../khao-sat/README.md): 36 cặp ảnh góc nhìn chụp từ app và một ảnh kiểm tra, câu hỏi để chép vào Google Forms, hướng dẫn và phiếu đo thời gian chọn ghế ở 3D so với 2D, kế hoạch phân tích chốt trước khi có dữ liệu, và script phân tích. Không đổi code của app.

Test: 9 test của script, chạy qua trên máy cloud (Linux) bằng dữ liệu giả có ghi rõ là giả.

**Chưa làm:** chưa tạo biểu mẫu thật, chưa hỏi ai, chưa có kết quả nào.

**Biết trước:** ảnh chụp phòng trống nên khảo sát không kiểm chứng được phần che khuất, chiếm 20% điểm. Sửa sơ đồ ghế hay công thức điểm thì phải chọn ghế và chụp ảnh lại trước khi gửi khảo sát.

## Bảo mật và chịu tải, 24/12/2026

Phần không cần triển khai của T10. Chi tiết: [BAO_MAT.md](BAO_MAT.md) và [danh-gia-tai.md](danh-gia-tai.md).

- **Bảo mật:** tìm được hai lỗi, đã sửa. Yêu cầu quá 64 KB bị từ chối trước khi đọc, trước đây vài yêu cầu khổng lồ là backend hết bộ nhớ. Một địa chỉ mạng tạo được tối đa 30 tài khoản trong 15 phút, trước đây không giới hạn.
- **Chịu tải:** 161.227 yêu cầu qua HTTP, tới 400 người mua cùng lúc: 0 vé trùng, 0 đơn thừa, 0 yêu cầu lỗi. 400 người vào cùng một lúc thì 95% có vé trong vòng 6,5 đến 7,2 giây.

Test: 255 test backend, 202 test giao diện, 32 test trên trình duyệt, chạy qua trên máy cloud (Linux). Không đổi database.

**Chưa làm:**
- Chưa đo và chạy test trên máy Windows, chưa có ChatGPT và Gemini soi chéo.
- Sơ đồ phòng được đọc lại từ database mỗi lần tải, đây là chỗ chậm nhất khi đông người.

## Sửa theo tài liệu gốc và kết quả đo, 24/12/2026

| Chỗ cũ | Bây giờ |
|---|---|
| Điểm che khuất concert có mốc 60 mm không tìm được nguồn | Chỉ còn mốc 90 và 120 mm, công thức `concert-2` |
| Nhắc khi có hơn 17 ghế liền nhau, theo một thành phố ở Úc | Nhắc khi quá 28 ghế ra được hai đầu, quá 14 ghế ra được một đầu, theo TCVN 9369. Trang chỉnh sơ đồ có thêm mục "Hai đầu hàng" |
| Sân ngoài trời cho hàng cách hàng 0,8 m, lối đi 1 m | Ít nhất 0,95 m và 1,1 m |
| Hàng A phòng phim cách màn hình 6 m | 7,2 m, đúng mức của TCVN 5577 |
| Cho ngồi tách thì khoảng một nửa số lần app đưa nhóm tách dù còn nhóm liền | Còn nhóm liền đủ tiền thì luôn đưa nhóm liền trước |
| "Khỏi ngước cổ" không có tác dụng ở nhà hát | Ghế gợi ý ở nhà hát từ phải ngước 8,1 độ còn 0,2 độ |

Lý do và nguồn: mục cuối của [DECISIONS.md](DECISIONS.md). Số đo lại: [danh-gia-goi-y.md](danh-gia-goi-y.md).

Test: 251 test backend, 201 test giao diện, 32 test trên trình duyệt, chạy qua trên máy cloud (Linux) với backend và PostgreSQL thật. Không đổi database. Bật lại backend là ghế phòng phim tự dời và mọi phòng được chấm điểm lại, vé đã mua vẫn còn nguyên mã ghế.

**Chưa làm:**
- Các tiêu chuẩn mới đọc qua bản chữ trên web, chưa đối chiếu bản chính thức.
- Chưa chạy trên máy Windows, chưa có ChatGPT và Gemini soi chéo.

**Biết trước, chưa xử lý:**
- App không tự nhận ra đầu hàng bị khu khác chặn. Người chỉnh phải tự khai.
- Phòng phim vẫn chưa đạt mức 0,84 lần bề rộng màn của QCVN 01:2013/BVHTTDL.

## Hồ sơ dự án, 24/12/2026

README viết lại: có ảnh, kiến trúc, bảng số đo kèm giới hạn và phần ghi rõ AI được dùng thế nào. Sơ đồ kiến trúc, dữ liệu, giữ ghế nằm ở [SO_DO.md](SO_DO.md). Các mục chỉnh phòng, giá, AI, công thức điểm chuyển qua [TUY_CHINH.md](TUY_CHINH.md). Không đổi code.

Ảnh của README nằm hết trong `docs/anh`, chụp bằng giao diện mới. Giao diện đổi thì chép ảnh mới đè lên, giữ nguyên tên file.

Chạy lại trên máy cloud (Linux): 245 test backend, 198 test giao diện, đều qua.

## Giao diện mới của cả app, 24/12/2026

Sửa 26 chỗ xấu hoặc khó hiểu ghi lại lúc mua vé thử, rồi làm lại trang chủ, chọn suất, chọn ghế, thanh toán và vé cho cùng một kiểu. Không đổi luồng mua vé, backend và database.

| Chỗ cũ | Bây giờ |
|---|---|
| Điện thoại 360 x 640: chữ và nút che gần hết phòng 3D, nút chính nằm dưới mép màn hình | Phòng nằm trọn phía trên thanh mua vé. Nút chính và đồng hồ giữ ghế luôn thấy, kể cả máy 320 x 568 và khi xoay ngang |
| Muốn biết giá phải bấm từng ghế | Sơ đồ 2D tô màu theo giá, có chú thích khu nào giá bao nhiêu |
| Nút chính mờ, bấm vào im lặng | Bấm thì nói vì sao chưa đi tiếp được |
| Đang giữ ghế mà ra trang khác thì không nơi nào nhắc | Có dòng nhắc kèm đồng hồ và đường quay lại |
| Trang chọn ghế không có đường đổi suất | Có link "Đổi suất" |
| Đang ngồi thử, bấm nút lùi thì rời trang | Nút lùi là đứng dậy |
| Poster là màu chuyển với một hình tròn | Mỗi sự kiện mẫu có tranh riêng. Trang chủ cho xem thử góc nhìn từ ba ghế |
| Trang trả tiền hẹp, vé là ô mã QR trơn | Tóm tắt đơn nằm cạnh phần trả tiền. Vé giống tờ vé giấy, in được |

Các chỗ nhỏ hơn: xem mật khẩu vừa gõ, giữ lại email khi đổi giữa đăng nhập và tạo tài khoản, lời nhắc bằng tiếng Việt, ngân sách nhận "500k" và "1 triệu", Enter là tìm, suất hết ghế trông khác suất còn ghế, đơn hỏng tách khỏi vé, ghế liền nhau dùng chung một nhãn trong 3D.

Test: 198 test giao diện, 32 test trên trình duyệt, chạy qua trên máy cloud (Linux) với backend và PostgreSQL thật. Chữ ở các trang chính đạt độ tương phản 4,5:1 (chữ lớn 3:1), đo bằng script trên trình duyệt, chưa tính chữ đè lên ảnh và cảnh 3D. Ở Nhà hát Sóng Đêm, góc toàn cảnh, mỗi khung hình 3D vẽ đúng bằng số tam giác và số lệnh vẽ của bản cũ.

**Chưa làm:**
- Chưa đo FPS và chạy test trên máy Windows, chưa thử điện thoại thật, chưa có ChatGPT và Gemini soi chéo.
- Trang quản trị và trang chỉnh sơ đồ chỉ đổi màu và chữ theo kiểu mới, không xếp lại.
- Sự kiện mới chưa có tranh riêng thì dùng chung hình hàng ghế.

## Đo chất lượng gợi ý ghế, 24/12/2026

So gợi ý của app với chọn ngẫu nhiên và chọn ghế rẻ nhất, cùng số người, ngân sách và ghế còn trống. 300 phòng giả lập ở cả ba nơi diễn, 8.100 tình huống, chạy lại ra đúng số cũ. Cách đo, nhận xét và giới hạn: [danh-gia-goi-y.md](danh-gia-goi-y.md).

| Điểm trung bình, phải ngồi liền | Rạp Sao Đêm | Nhà hát Sóng Đêm | Sân Bến Gió |
|---|---|---|---|
| App, lựa chọn hợp ý nhất | 93,1 | 81,9 | 86,0 |
| Ngẫu nhiên, cùng giá với lựa chọn đó | 85,7 | 70,8 | 74,2 |
| Ngẫu nhiên | 83,9 | 66,1 | 68,9 |
| Rẻ nhất, bằng giá thì bốc thăm | 82,5 | 63,8 | 64,2 |

App chọn ghế theo chính điểm này nên có lợi sẵn. Điểm cao chưa chứng minh là người xem thích hơn.

**Lộ ra khi đo** (hai chỗ đầu đã sửa cùng ngày, số ở mục này là của lần đo đầu):
- Ưu tiên "Đỡ mỏi cổ" không làm đổi kết quả ở rạp phim và nhà hát.
- Cho ngồi tách thì khoảng một nửa số lần app đưa nhóm tách đứng đầu dù vẫn còn nhóm ngồi liền đủ tiền mua.
- Ở rạp phim, chỉ 15% ghế app chọn đạt mức che khuất tốt của UNIC, chọn ngẫu nhiên là 62%.
- Không đặt ngân sách thì "hợp ý nhất" đắt khoảng gấp đôi chọn ngẫu nhiên ở nhà hát.

**Chưa làm:** khảo sát người thật xếp hạng ghế, để biết công thức điểm có hợp lý không.

## Mua vé thử như khách lạ, 24/12/2026

Đi trọn luồng bằng trình duyệt với backend và PostgreSQL thật: trang chủ, chọn suất, chọn ghế, tạo tài khoản, giữ ghế, thanh toán, xem vé. Thử ở cả ba nơi diễn, mỗi nơi trên khổ máy tính và khổ điện thoại. Chọn ghế bằng cả ba cách: cảnh 3D, sơ đồ 2D, tư vấn ghế.

Đã thử thêm: bấm lùi, tải lại trang, bấm đúp, nhập sai, địa chỉ sai, chọn quá 8 ghế, hết giờ giữ, bị từ chối, mất câu trả lời lúc trả tiền, mất mạng, máy chủ tắt, mở hai tab, có người lấy mất ghế, suất ngừng bán, suất hết ghế.

| Lỗi cũ | Bây giờ | Bằng chứng |
|---|---|---|
| Đăng nhập giữa lúc chọn ghế, hoặc bấm "Quay lại chọn ghế" ở trang trả tiền, thì trang chọn ghế nằm hai lần trong lịch sử. Bấm lùi lần đầu trông như bị đơ | Bấm lùi một cái là về trang sự kiện | Test giao diện, test trên trình duyệt |
| Đăng xuất rồi người khác đăng nhập trong cùng tab thì trang báo "Ghế E1 vừa có người khác lấy", dù người đó chưa chọn ghế nào | Đăng xuất là quên các ghế đã chọn | Test giao diện, và thử trên trình duyệt |

Đã thử bỏ từng chỗ sửa rồi chạy lại test, lần nào test cũng báo lỗi.

Test: 175 test giao diện, 29 test trên trình duyệt, chạy qua trên máy cloud (Linux). Không đổi backend nên không chạy lại test backend. Không đổi database.

**Chưa làm:**
- Chưa thử trên máy Windows và điện thoại thật. AI đọc câu trong lần thử này là bản giả, không gọi Google.
- Các chỗ xấu hoặc khó hiểu về giao diện chỉ ghi lại, chưa sửa, để dành cho phần nâng cấp giao diện.

**Biết trước, chưa xử lý:**
- Đăng xuất chỉ quên ghế đã chọn trong tab đó. Tab khác đang mở sẵn vẫn nhớ tới khi đóng.

## Sửa lỗi giữ ghế và mua vé, 24/12/2026

| Lỗi cũ | Bây giờ | Bằng chứng |
|---|---|---|
| Bỏ giữ rồi giữ lại thì được 10 phút mới | Dùng tiếp thời gian còn lại. Giữ hết giờ thì ghế phải để trống 1 phút, chính người đó mới giữ lại được | Test API, và thử trên trình duyệt |
| Mất mạng lúc giữ mà backend đã giữ xong thì dòng "Không gọi được máy chủ" vẫn còn | Dòng đó tự mất khi biết đã giữ được | Test giao diện, và cắt câu trả lời thật trên trình duyệt |
| Đăng xuất ở tab khác rồi bấm "Thanh toán" thì trang báo không giữ ghế nào | Đưa tới trang đăng nhập, xong thì về trang trả tiền. Đang ở trang chọn ghế thì báo là đã đăng xuất | Test giao diện, và thử hai tab trên trình duyệt |
| Mỗi lần thử "bị từ chối" để lại một đơn lỗi | Mỗi người một đơn hỏng trong mỗi suất | Test 100 lần bị từ chối cùng lúc: một đơn |
| In vé ra chữ xám mờ, vé bị cắt đôi giữa hai trang | Chữ đen, không in nút, vé nằm trọn trong một trang | In thử 8 vé ra PDF khổ A4 |

Đã thử phá bốn chỗ rồi chạy lại test, lần nào test cũng báo lỗi: quên lượt vừa bỏ, bỏ luật để trống 1 phút, lấy lượt hết muộn nhất thay vì sớm nhất, đơn quá hạn không tính là đơn hỏng.

Test: 245 test backend, 173 test giao diện, 28 test trên trình duyệt, chạy qua trên máy cloud (Linux) với backend và PostgreSQL thật. Test tạo tài khoản trên trình duyệt có lúc rớt vì gõ chữ trước khi trang đăng ký hiện ra, đã sửa và chạy lại 15 lần đều qua.

**Chưa làm:**
- Migration V10 chỉ thêm ba cột vào `session_seats`, sẽ tự chạy khi bật backend trên máy Windows.
- Chưa chạy test trên máy Windows, chưa in ra máy in thật, chưa có ChatGPT và Gemini soi chéo.

**Biết trước, chưa xử lý:**
- Một người có hai tài khoản thì vẫn thay nhau giữ được một ghế.
- Đơn hỏng dư từ trước còn nguyên trong danh sách.

## Giới hạn số lần gọi và gọi lại AI, 24/12/2026

| Việc | Bằng chứng |
|---|---|
| Sai mật khẩu 5 lần thì phải chờ 15 phút, đúng mật khẩu cũng chưa vào được | Gửi 200 lần dò cùng lúc vào app đang chạy: 5 lần được thử, 195 lần nhận 429 |
| Chủ tài khoản ở mạng khác vẫn vào được, email không có thật cũng bị chặn y như vậy | Test qua API |
| Mỗi người tìm ghế tối đa 30 lần một phút | Tìm 35 lần liên tục trong phòng 2.059 ghế: 30 lần được, 5 lần nhận 429 |
| AI bận hay quá chậm thì tự gọi lại một lần | Chạy app với một Gemini giả, bảng dưới |

| Gemini giả làm gì | Người dùng nhận được | Sau |
|---|---|---|
| Lần đầu báo bận (503) | Bộ lọc đã điền | 1,3 giây |
| Lần đầu không trả lời | Bộ lọc đã điền | 9,2 giây |
| Báo bận cả hai lần | Lời mời điền bộ lọc | 1,3 giây |
| Không trả lời cả hai lần | Lời mời điền bộ lọc | 14,1 giây |
| Báo hết lượt (429) | Lời mời điền bộ lọc, không gọi lại | 0,3 giây |

Đã thử phá bốn chỗ rồi chạy lại test, lần nào test cũng báo lỗi: đăng nhập đúng thì xoá luôn số lần của địa chỉ mạng, bỏ bước chặn, gọi lại mà không tính lượt, lần gọi hai được chờ quá thời gian còn lại.

Test: 237 test backend, 166 test giao diện, 28 test trên trình duyệt, chạy qua trên máy cloud (Linux) với backend và PostgreSQL thật. Không đổi database.

**Chưa làm:**
- Chưa đo lại với Gemini thật, vì trên cloud không có key. Theo lần đo trước (7 trên 60 câu hỏng ở lần gọi đầu, gọi lại thì được hết), số câu hỏng sẽ giảm nhiều, nhưng chưa có số đo.
- Chưa chạy test trên máy Windows, chưa có ChatGPT và Gemini soi chéo.

**Phải xử lý ở T10:** sau một proxy thì mọi người có chung một địa chỉ mạng, nên một người dò mật khẩu có thể làm người khác không đăng nhập được. Phải cấu hình để backend thấy địa chỉ thật, và chỉ tin địa chỉ do proxy của mình gửi. Địa chỉ IPv6 thì nên đếm theo cả dải mạng.

**Biết trước, chưa xử lý:**
- Chưa giới hạn số lần tạo tài khoản. Trang này cũng cho biết email nào đã có tài khoản.
- Có nhiều máy thì vẫn thử được khoảng 1.200 mật khẩu một ngày vào một tài khoản, và cố tình làm vậy thì chủ tài khoản phải chờ tới một giờ mới đăng nhập được. Người đang đăng nhập sẵn không bị ảnh hưởng.
- Khách chưa đăng nhập dùng chung một mạng thì chung số lần tìm ghế.

## Sân ngoài trời và trang chỉnh sơ đồ, 24/12/2026

| Việc | Bằng chứng |
|---|---|
| Sân Bến Gió, 952 ghế gấp, có trời, bãi cỏ và cột đèn trong cảnh 3D | Mở được cả 2D và 3D, bán vé như các phòng khác |
| Quản trị chỉnh được số khu, số hàng, số ghế, lối đi, vị trí, độ cao và giá, xem trước bằng 2D, 3D và ngồi thử | Test trên trình duyệt: thêm một khu, lưu, thấy ghế mới ở trang bán vé, rồi bỏ khu đó |
| Không lưu được sơ đồ bỏ mất ghế đang giữ hoặc đã bán. Dời các ghế đó thì phải tự tay đồng ý | Test API cho từng trường hợp, cả khi có người giữ ghế đúng lúc đang lưu |
| Khởi động lại backend không ghi đè sơ đồ đã chỉnh | Test nạp lại file sau khi chỉnh |
| Trang bán vé đang mở thì tự tải sơ đồ mới | Test giao diện |

Đã thử bỏ khoá bảng ghế lúc lưu sơ đồ rồi chạy lại test, test báo lỗi đúng chỗ.

Test: 214 test backend, 162 test giao diện, 28 test trên trình duyệt, chạy qua trên máy cloud (Linux) với backend và PostgreSQL thật.

**Chưa làm:**
- Chưa chạy test và chưa đo FPS trên máy Windows. Lệnh đo: `node perf/fps.mjs outdoor-01 1536x864 1.25`.
- Migration V9 chưa chạy trên database của máy Windows, sẽ tự chạy khi bật backend.
- Chưa thử trên điện thoại thật và trình đọc màn hình thật.
- Chưa có ChatGPT và Gemini soi chéo, vì hai công cụ này chạy trên máy Windows.

**Biết trước, chưa xử lý:**
- Chưa chỉnh được kích thước sân khấu, chưa tạo được sân mới từ trang web. Muốn có thêm sân thì thêm file trong `venues`.
- Chưa có vai trò riêng cho ban tổ chức, chỉ quản trị mới chỉnh được.
- Chỉ đặt được một giá cho mỗi khu, chưa đặt riêng cho từng hàng.
- Sơ đồ dùng chung cho mọi suất sắp diễn ở sân đó, chưa có sơ đồ riêng cho từng đêm.
- Dời ghế đã bán thì người mua không nhận được thông báo nào.
- (Đã sửa cùng ngày, xem mục đầu.) Mức nhắc 17 ghế liền nhau lấy từ hướng dẫn của một thành phố ở Úc, chưa đối chiếu với quy định của Việt Nam. Nó chỉ nhắc, không chặn.

## Ghế 3D mới, 24/12/2026

| Việc | Bằng chứng |
|---|---|
| Rạp phim dùng ghế nệm đỏ kiểu Liberty Rocker, nhà hát dùng ghế cố định, ghế gấp để sẵn cho sân ngoài trời | Khai báo bằng `seatType` theo từng khu, test API kiểm tra từng khu |
| Cấu hình phòng cũ trong database vẫn đọc được | Test nâng cấp database từ bản trước khi có concert |
| Phòng 2.059 ghế không nặng thêm nhiều | Đếm số tam giác mỗi khung hình, bảng dưới |

| Góc nhìn ở Nhà hát Sóng Đêm | Số tam giác |
|---|---|
| Ghế cũ, chỉ tính riêng ghế, mọi góc | 1,34 triệu |
| Toàn cảnh | 1,07 triệu |
| Ngồi ở Tầng 2, F60 | 1,27 triệu |
| Ngồi giữa sàn, J14, góc nặng nhất trong các góc đã thử | 1,51 triệu |

Test: 191 test backend, 149 test giao diện, 27 test trên trình duyệt, chạy qua trên máy cloud (Linux) với backend và PostgreSQL thật.

**Chưa làm:**
- Chưa đo FPS trên máy Windows, và chưa chạy lại test ở đó. Lệnh đo: `node perf/fps.mjs concert-01 1536x864 1.25`, lần đo trước với ghế cũ là 60 FPS.
- Chưa thử trên điện thoại thật.
- Chưa có ChatGPT và Gemini soi chéo, vì hai công cụ này chạy trên máy Windows.

## T9. Tư vấn chọn ghế, 23/12/2026

| Điều kiện nghiệm thu | Bằng chứng |
|---|---|
| Không gợi ý ghế đã bán hay vượt ngân sách | Test 3.000 phòng ngẫu nhiên, so với cách thử hết mọi nhóm ghế. Test qua API với giá thật của phòng 2.059 ghế, 20 mức ngân sách, tính cho cả nhóm và cho mỗi vé |
| Nhóm ngồi cùng không bị lối đi cắt ngang | Cùng test ngẫu nhiên ở trên, phòng nào cũng có lối đi |
| Tắt AI vẫn dùng được | Test trên trình duyệt chạy với AI tắt. Test API cho các kiểu AI hỏng: trả lỗi, trả sai khuôn, quá chậm |
| Có ít nhất 50 câu tiếng Việt và báo cáo tỉ lệ đúng từng trường | 60 câu, đo hai lần với Gemini thật: 58 rồi 59 câu đúng hết mọi trường. Trường kém nhất đúng 58/60. Bảng của lần sau: [danh-gia-ai.md](danh-gia-ai.md) |

Test: 190 test backend, 142 test giao diện, 27 test trên trình duyệt, chạy qua trên máy Windows với backend thật. Có vài test giao diện rớt ngẫu nhiên khi máy bận, vì bấm nút trước khi React chạy xong effect. Đã sửa trong `test-setup.ts` cho mọi test, tái hiện được lúc chưa sửa và chạy lại nhiều lần thì qua hết.

**Đo AI:** gọi từ máy trên cloud, bản miễn phí, không sửa lời dặn AI giữa hai lần đo. Mỗi lần có 7 trên 60 câu mà lần gọi đầu bị Gemini báo bận (503) hoặc quá 8 giây. Ba câu từng bị hiểu sai:
- "bon minh 4 nguoi di xem show tam 800k...": không hỏi lại mà tự coi 800k là giá mỗi vé.
- "Co ghe nao tam 1 trieu ngoi gan san khau ko ban oi": tự coi là đi một mình.
- "Tầm 400 cành...": hiểu thành 400 triệu thay vì 400 nghìn.

**Rà soát chéo:**
- ChatGPT soi backend, 12 điểm. Đã sửa: AI đọc sai ngân sách thì thành không giới hạn, lỗi của AI có thể chép câu người dùng vào log, số 0 và 1 được hiểu nhầm thành lựa chọn trong bộ lọc, che thiếu số điện thoại bàn và che lố cả số tiền, một người có thể dùng hết lượt của cả ngày, tính toán chiếm kết nối database, hai nhóm đáng tiền ngang nhau bị xếp sai vì sai số, vài test quá dễ qua.
- Gemini soi giao diện, 14 điểm. Đã sửa: câu trả lời cũ về muộn làm nút bật lại sớm, sửa câu trong lúc AI đang đọc mà vẫn điền theo câu cũ, Esc đóng hộp làm người đang ngồi thử đứng dậy, ô tiền hiểu sai "500.00", lăn chuột làm đổi số người, lời giải thích sai khi đi một mình, nút "Đóng" bị cuộn mất, vùng chạm nhỏ trên điện thoại, máy không có 3D thì sơ đồ không kéo tới ghế vừa chọn.

**Biết trước, chưa xử lý:**
- Cùng một câu, AI có thể lúc hiểu đúng lúc hiểu sai. Người dùng phải nhìn lại bộ lọc đã điền.
- 60 câu đo là do ChatGPT và Gemini viết, câu của người dùng thật có thể khó hơn.
- Cho ngồi tách thì chỉ tìm các nhóm quây gần nhau, xem DECISIONS.
- Che thông tin cá nhân không bắt được tên người.
- Chưa thử trên điện thoại thật và trình đọc màn hình thật.

## T8. Đặt vé, 23/12/2026

| Điều kiện nghiệm thu | Bằng chứng |
|---|---|
| Gửi lại yêu cầu không tạo đơn thứ hai | Test gửi 200 bản của cùng một yêu cầu cùng lúc qua API: cả 200 nhận về đúng một đơn, database chỉ có một đơn. 100 tab với 100 mã khác nhau cùng mua một nhóm ghế thì chỉ một tab mua được |
| Hết hạn giữ thì không mua được | Test hết hạn từ trước, và test hết hạn đúng lúc đang chờ khoá: đều không có đơn, ghế không bị bán |
| Giao diện ghi rõ đây là thanh toán mô phỏng | Ghi ở trang thanh toán, trên nút bấm và trên trang vé |
| QR không chứa thông tin cá nhân | Mã là UUID ngẫu nhiên do database sinh. Đã chụp màn hình sáu vé rồi giải mã bằng thư viện khác, ra đúng UUID đó |

Đã thử phá từng lớp bảo vệ rồi chạy lại test, lần nào test cũng báo lỗi: bỏ khoá, tìm đơn cũ trước khi khoá, dùng `now()`. Test trả tiền đúng lúc backend nạp lại dữ liệu chưa có, mới thử bằng tay trong PostgreSQL: hai bên không chờ nhau mãi.

Test: 131 test backend, 90 test giao diện, 25 test trên trình duyệt, chạy qua trên máy Windows với backend thật.

**Rà soát chéo:** Gemini soi cả hai phần. ChatGPT hết lượt nên lần này không tham gia.
- Backend và phần gọi API, đã sửa: mất mạng sát lúc hết giờ thì báo nhầm là hết giờ dù có thể đã mua được, ghế vừa mất bị đưa lại vào lựa chọn sau khi giữ, mã đơn chứa ký tự lạ làm backend báo lỗi 500, hai câu nạp dữ liệu còn dùng `now()`, một test có thể qua dù lỗi quay lại.
- Giao diện, đã sửa: rời trang lúc đang trả tiền thì ghế vừa mua bị báo là người khác lấy, máy ngủ dậy thì đồng hồ sai, đồng hồ phút cuối không đổi màu ở trang thanh toán, chữ dính vào giá trên điện thoại hẹp, mã QR dùng mức chống lỗi thấp nhất, mua xong thì người dùng bàn phím mất chỗ đang đứng, suất ngừng bán vẫn hiện nút trả tiền.

**Đã xử lý từ T7:** có nút đi tiếp để thanh toán, bán ghế khoá theo đúng thứ tự của `HoldRepository`, đơn nhớ được ghế của nó.

**Biết trước, chưa xử lý:**
- Lúc này chưa có huỷ vé, hoàn tiền. Soát vé đã làm ngày 24/12, huỷ vé và huỷ suất làm ngày 25/12.
- Một người mua được nhiều đơn trong cùng một suất, mỗi đơn tối đa 8 ghế.
- Màn hình điện thoại tối thì máy quét có thể khó đọc mã, app chưa tự tăng độ sáng.

## T7. Giữ ghế, 23/12/2026

| Điều kiện nghiệm thu | Bằng chứng |
|---|---|
| 200 yêu cầu cùng giành một ghế, đúng một người được | Test gửi 200 yêu cầu của 200 người cùng lúc qua API: một người nhận 200, 199 người nhận 409. Chạy lại y vậy với ghế vừa hết giờ giữ |
| Các nhóm ghế chồng lên nhau, không ai giữ được nửa nhóm | Test 200 người giành các nhóm bốn ghế chồng nhau: ai thắng cũng có đủ bốn ghế, ai thua thì không có ghế nào |
| Ghế hết hạn giữ lại được | Test đơn lẻ và test 200 người ở trên |
| Thử trên PostgreSQL thật | Mọi test backend chạy trên PostgreSQL 17 thật, không phải bản giả lập |

Đã thử phá từng lớp bảo vệ rồi chạy lại test, lần nào test cũng báo lỗi: bỏ khoá ghế, bỏ khoá người dùng, khoá ghế không theo thứ tự, không xét giờ hết hạn, dùng `now()`, không khoá bảng lúc nạp dữ liệu.

Test: 116 test backend, 79 test giao diện, 24 test trên trình duyệt, chạy qua trên máy Windows với backend thật. Có một test trên trình duyệt cho hai người giành ghế của nhau.

**Rà soát chéo:**
- ChatGPT soi phần giành ghế. Đã sửa: chờ khoá lâu thì tính giờ hết hạn theo giờ cũ, nạp dữ liệu mẫu có thể xoá ghế vừa được giữ hoặc chờ nhau mãi với người đang giữ, mã ghế là số lẻ thập phân vẫn được nhận, câu trả lời về muộn kéo người dùng khỏi trang khác, mất mạng thì chờ mãi không báo, suất ngừng bán giữa chừng mà nút vẫn bấm được, câu trả lời về đè lên ghế vừa chọn thêm.
- Gemini soi giao diện. Đã sửa: ghế không chọn được trong cảnh 3D quá giống ghế trống với người khó phân biệt màu, thông báo che nút trên điện thoại và có thể không được đọc lên, nút biến mất thì người dùng bàn phím mất chỗ đang đứng, chọn thêm ghế thì sơ đồ bị đẩy xuống, cảnh 3D đang ẩn vẫn tô lại màu theo con trỏ, chữ trên nút đang mờ khó đọc.

**Đã xử lý từ T6:** ghế đã bán, đang giữ và suất ngừng bán không chọn được nữa; đăng nhập xong vẫn còn ghế đang chọn; `/availability` nhẹ từ khoảng 105 KB xuống dưới 100 byte khi phòng còn trống.

**Để lại cho T8:**
- Khoá theo đúng thứ tự của `HoldRepository`: dòng người dùng, rồi các ghế theo `seat_id` tăng dần. Khoá ngược là có lúc hai bên chờ nhau mãi.
- CHECK của `session_seats` chỉ cho ghế `SOLD` gắn với đơn. Nếu đơn chờ thanh toán cần nhớ ghế của nó thì phải thêm bảng, hoặc sửa CHECK.
- Chưa có nút đi tiếp để thanh toán.

**Biết trước, chưa xử lý:**
- Ghế trống trở lại hay vừa có người giữ thì người khác thấy sau tối đa khoảng 4 giây.
- Chưa thử trên điện thoại thật và chưa nghe thử bằng trình đọc màn hình thật.

## T6. Tài khoản, sự kiện và suất diễn, 23/12/2026

| Điều kiện nghiệm thu | Bằng chứng |
|---|---|
| Khách không vào được API quản trị | Test: khách nhận 401, người dùng thường nhận 403, chỉ quản trị vào được. Đăng ký kèm `"role": "ADMIN"` vẫn chỉ ra người dùng thường |
| Người dùng không xem được đơn của người khác | Test hai người, mỗi người một đơn: danh sách chỉ có đơn của mình, hỏi thẳng mã đơn của người kia thì nhận 404 |
| Mật khẩu được băm | Test đọc thẳng database: chỉ có mã băm bcrypt, hai người trùng mật khẩu ra hai mã khác nhau, và phiên đăng nhập không chứa mã băm |

Dữ liệu mẫu: hai phim, hai đêm nhạc, giá khác nhau theo suất và theo hàng ghế. API mô tả ở [openapi.yaml](openapi.yaml).

Test: 97 test backend, 65 test giao diện, 23 test trên trình duyệt, chạy qua trên máy Windows với backend thật.

**Rà soát chéo:**
- ChatGPT soi backend. Đã sửa: trang chi tiết sự kiện chiếm hai kết nối database cùng lúc nên đông người là kẹt, đổi quản trị trong `.env` mà người cũ vẫn còn quyền và còn đăng nhập, đổi giờ diễn thì suất cũ vẫn còn bán và chồng giờ với suất mới, ghế giữ quá hạn không được cập nhật giá, ghế gắn được vào đơn của suất khác, nạp dữ liệu khoá cả những ghế không đổi gì.
- Gemini soi giao diện. Đã sửa: hết phiên mà app vẫn tưởng còn đăng nhập, đăng nhập xong không quay lại trang đang xem, chữ trên nút chính khó đọc khi rê chuột, tiêu đề đè lên hai link ở góc khi cửa sổ thấp, chữ khó đọc trên vài màu áp phích, bấm đăng xuất hai lần.

**Đã xử lý từ các task trước:** nhiều file phòng được lưu trong một giao dịch, hai nút tạm "Rạp phim" và "Concert" đã thay bằng danh sách sự kiện.

**Để lại cho T7:**
- Chưa chặn chọn ghế đã bán, đang giữ, hay ghế của suất đã ngừng bán. Hiện chưa có cách nào tạo ra ghế đã bán hay đang giữ.
- Khách chọn ghế rồi mới đăng nhập thì mất các ghế đang chọn.
- `/availability` của phòng 2.059 ghế nặng khoảng 105 KB, chưa nén. Hỏi lại vài giây một lần thì nên giảm.
- Viết theo mục 5.4: khoá dòng `session_seats` theo `seat_id` tăng dần.

**Để lại cho T8:** CHECK của `session_seats` chỉ cho ghế `SOLD` gắn với đơn. Nếu đơn chờ thanh toán cần nhớ ghế của nó thì phải thêm bảng, hoặc sửa CHECK.

**Biết trước, chưa xử lý:**
- Email không được xác minh, chưa có quên mật khẩu hay đổi mật khẩu.
- Suất mới chỉ được mở thêm lúc backend khởi động.
- Màn hình rộng 320 pixel mà bật tô màu trong cảnh 3D thì bảng điểm chỉ còn thấy một phần, phải cuộn. Sơ đồ 2D không bị.

## T5. Sơ đồ 2D, 23/12/2026

| Điều kiện nghiệm thu | Bằng chứng |
|---|---|
| Chọn ở 2D thì 3D thấy và ngược lại | Test trên trình duyệt: chọn bốn ghế ở bốn hàng cuối tầng 1 trong sơ đồ, qua 3D thấy đủ bốn nhãn. Chiều ngược lại có test giao diện |
| Hoàn tất chọn ghế được chỉ bằng bàn phím | Test trên trình duyệt, không đụng chuột sau khi mở sơ đồ: đi bằng phím mũi tên, chọn, ngồi thử, đứng dậy, bỏ ghế |

Test: 54 test giao diện, 21 test trên trình duyệt, chạy qua trên máy Windows với backend thật. Backend không đổi. Trong đó có test đủ 150 và 2.059 ghế đều bấm trúng được, không ghế nào bị che.

**Kết quả đo** trên laptop của Bảo, concert 2.059 ghế, bản phát triển của Vite: rê chuột qua một ghế tới lúc vẽ xong khoảng 28 ms, chọn một ghế khoảng 31 ms, chậm nhất 109 ms.

**Rà soát chéo:**
- ChatGPT soi tương tác. Đã sửa: ghế ở góc phòng chạy khỏi con trỏ khi phóng to, sơ đồ nhảy về chỗ cũ sau khi kéo, cảnh 3D mất góc đang xem khi mở sơ đồ trên cửa sổ thấp, cú kéo bắt đầu từ ngoài vẫn làm sơ đồ dời, dòng chữ nói ghế này mà phím cách chọn ghế khác, ba test chưa bắt được lỗi.
- Gemini soi bố cục và người dùng trình đọc màn hình. Đã sửa: nút đè lên nhau khi cuộn trên điện thoại, danh sách ghế bị thanh cuộn che, sơ đồ co giãn khi rê chuột ở vài cỡ màn hình, thông báo đủ 8 ghế không được đọc lên, thứ tự phím Tab khác thứ tự nhìn thấy, viền ghế đang đứng quá mỏng, chữ trên ghế tím khó đọc, tên khu dài bị cắt, thứ tự khu theo bảng chữ cái thay vì từ trước ra sau.

**Đã xử lý từ các task trước:** ghế tầng 1 bị tầng 2 che khi nhìn 3D thì chọn được ở sơ đồ; rời ghế ngồi thử hay bỏ ghế bằng bàn phím không còn mất chỗ đang đứng trên trang.

**Biết trước, chưa xử lý:**
- Chạm mới thử bằng trình duyệt giả lập điện thoại, chưa thử trên điện thoại thật.
- Chưa nghe thử bằng trình đọc màn hình thật như NVDA.
- Chụm hai ngón để phóng to thì cả trang phóng to theo, không riêng sơ đồ.
- Chưa có ghế đã bán hay đang có người giữ, tới T7 mới có. Khi đó sơ đồ phải thêm ký hiệu cho hai loại này, không chỉ đổi màu.
- Khu cong ôm gần nửa vòng quanh sân khấu nhỏ thì tên khu có thể đè lên hình sân khấu. Phòng mẫu không bị.

## T4. Khán phòng concert, 23/12/2026

| Điều kiện nghiệm thu | Bằng chứng |
|---|---|
| Khoảng 2.000 ghế gồm sàn và khán đài cong | 2.059 ghế: sàn 540, tầng 1 784, tầng 2 735 |
| Dùng chung code với rạp phim | Cùng bộ sinh ghế, API, bộ chấm điểm, camera và cách vẽ ghế. Khác nhau ở file cấu hình, file công thức và phần vẽ sân khấu, bậc cong |
| Đạt mục tiêu FPS hoặc có báo cáo đo | Laptop: 60 FPS cả khi xoay toàn cảnh lẫn khi ngồi nhìn quanh. Điện thoại: chưa đo |

**Kết quả đo** bằng `frontend/perf/fps.mjs` trên laptop của Bảo (Ryzen 5 3450U, Radeon tích hợp, Windows, Chrome, cắm điện), khung hình 1536x864 mật độ 1,25, tức là đúng 1920x1080 điểm ảnh:

| | Concert, 2.059 ghế | Rạp phim, 150 ghế |
|---|---|---|
| Xoay toàn cảnh | 60,1 FPS, 95% khung hình dưới 16,7 ms | 60,1 FPS |
| Ngồi nhìn quanh từ hàng cuối | 60,0 FPS, 95% khung hình dưới 16,7 ms | 60,1 FPS |

Màn hình 60 Hz nên 60 là mức trần. Trước khi tối ưu, ngồi nhìn quanh từ hàng cuối có lần chỉ được 52,7 FPS. Đo riêng thời gian vẽ một khung hình ở chỗ đó, xen kẽ bản cũ và bản mới ba lượt trên cùng máy: 17,1 ms xuống 11,9 ms.

**Đã tối ưu:** vẽ hàng ghế gần trước và vẽ ghế trước sàn, tường, để không tô phần bị che; bỏ hai đèn thật trên sân khấu.

Test: 60 test backend, 37 test giao diện, 11 test trên trình duyệt, chạy qua trên máy Windows với backend thật.

**Rà soát chéo:** Gemini dựng sân khấu, rồi Gemini và ChatGPT cùng soi lại toàn bộ.
- Gemini, đã sửa: C-value chỉ xét hàng gần nhất nên bỏ sót hàng che nhiều hơn, khán đài lòi ra ngoài tường, cấu hình có múi ghế không đủ chỗ vẫn được nhận.
- ChatGPT, đã sửa: camera chui qua khán đài tầng 2 khi bay xuống sàn, ghế ở xa bị cắt mất khi lùi hết cỡ, C-value lệch 1 mm do sai số `double`, hai ghế nằm chéo đè nhau vẫn được nhận, phòng lưu từ bản trước không đọc được sau khi nâng cấp database, khoảng cách hiện một số lẻ nên tính tay ra lệch điểm, bộ đo FPS có thể đếm nhầm đèn lối đi, test quay đầu không bắt được lỗi.

**Biết trước, chưa xử lý:**
- Mục tiêu 30 FPS trên điện thoại tầm trung chưa được đo vì chưa có điện thoại nối vào. Nếu chậm thì giảm mật độ điểm ảnh trước, rồi tới bớt chi tiết ghế ở xa.
- Bốn hàng cuối của tầng 1 bị tầng 2 che khi đứng ở góc ban đầu, phải xoay phòng mới bấm được. Sơ đồ 2D ở T5 không bị vậy.
- Điểm che khuất tính như ai cũng ngồi. Khán giả đứng dậy thì sàn sẽ bị che nhiều hơn.
- Không xét loa hay cột đèn che sân khấu. Ghế ngoài cùng tầng 1 nhìn thấy loa che một góc màn LED.
- Bậc của khu ghế thẳng luôn trải hết bề ngang phòng. Đặt khu thẳng cao hơn khán đài cong phía sau thì sẽ che mất ghế ở đó. Phòng mẫu không bị.

## T3. Chấm điểm ghế, 23/12/2026

| Điều kiện nghiệm thu | Bằng chứng |
|---|---|
| Test bằng các ca tính tay | Test với các hình có góc 45°, 90°, năm giá trị C-value tính tay, và ghế B8 của phòng bậc 0,3 m cộng tay ra 77 điểm. Ngoài ra một đoạn Python viết riêng, tính bằng phân số, cho 80 ghế nửa trái và giữa phòng, khớp cả 80 |
| Hai ghế đối xứng có điểm bằng nhau | Test mọi cặp ghế trái, phải trong phòng 14 và 15 ghế mỗi hàng |
| Hàng đầu xử lý đúng | Hàng đầu của mỗi khu không có C-value và được 100 điểm che khuất |
| Điểm luôn từ 0 đến 100 | Test các vị trí vô lý như cách 5 km hay cao 300 m, và ràng buộc CHECK trong database |

Phòng lúc đó: thấp nhất 66 điểm (A1, A15), cao nhất 99 điểm (G8). Từ khi hàng A lùi ra 7,2 m: thấp nhất 74 (A1, A15), cao nhất 100 (F8, G8, H8).

Test: 44 test backend, 30 test giao diện, 8 test trên trình duyệt, chạy qua trên máy Windows với backend thật.

**Rà soát chéo:** Gemini soi cả hai phần. ChatGPT hết lượt nên lần này không tham gia.
- Giao diện, đã sửa: bảng điểm bị các nút đè trên điện thoại, chú thích khó đọc khi nằm trên ghế sáng màu, màu mức thấp quá tối, câu chữ sai khi số đo bằng 0, trình đọc màn hình đọc dính số ghế với điểm.
- Backend, đã sửa: ghế B6 và B10 lệch 1 điểm cỡ màn hình do sai số `double`, API báo tên công thức đang chạy thay vì công thức đã chấm số điểm đang lưu, thiếu test ghế bên trái.

**Biết trước, chưa xử lý:**
- Điểm ứng với từng mốc và trọng số chưa được kiểm chứng với người xem thật.
- Rời ghế ngồi thử bằng bàn phím thì mất vị trí đang đứng trên trang, sửa cùng phần bàn phím ở T5.
- Điện thoại xoay ngang chỉ đủ chỗ cho vài dòng của bảng điểm, phải cuộn.

## T2. Chọn ghế và xem góc nhìn, 22/12/2026

| Điều kiện nghiệm thu | Bằng chứng |
|---|---|
| Bấm đúng ghế nào chọn đúng ghế đó | Test tự tính vị trí từng ghế trên màn hình rồi rê chuột qua đủ 150 ghế, ghế nào cũng ra đúng tên. Bấm thử 5 ghế gồm bốn góc phòng, và bấm lại sau khi phóng to |
| Ghế đầu, cuối, trái, phải cho góc nhìn khác nhau hợp lý | Test ngồi thử A8, J8, E1, E15 ra bốn hình khác nhau. Xem ảnh: hàng đầu màn hình tràn khung, hàng cuối nhỏ lại và thấy ghế phía trước, ghế bên trái thấy màn hình xiên |
| Phím Esc và nút quay lại hoạt động | Test cả hai cách, khung hình trở lại giống hệt trước khi ngồi thử |

Test: 25 test giao diện, 5 test trên trình duyệt, chạy qua trên máy Windows với backend thật. Backend không đổi.

**Rà soát chéo:** Codex viết thanh ghế đang chọn, Gemini (Antigravity) viết phép tính hướng nhìn, rồi hai bên soi lại toàn bộ.
- Codex soi camera. Đã sửa: chọn nhầm ghế khi camera đang bay, kéo đi rồi kéo ngược về vẫn tính là bấm, camera giật khi dời qua mép bậc, sai góc khi về góc ban đầu, mất góc đang xem khi xoay điện thoại, nhảy hình khi còn quán tính, cú kéo cũ ảnh hưởng ghế mới, tên ghế cũ còn hiện.
- Gemini soi giao diện. Đã sửa: danh sách 8 ghế che gần hết màn hình điện thoại, kéo nhìn quanh bị liệt sau khi bấm chuột phải hoặc chuyển cửa sổ, bấm lại "Xem từ ..." không có tác dụng, thông báo đủ 8 ghế che mất tên ghế.

**Biết trước, chưa xử lý:**
- Chạm và chụm hai ngón mới thử bằng trình duyệt giả lập điện thoại, chưa thử trên điện thoại thật.
- Chọn ghế trong cảnh 3D cần chuột hoặc chạm. Dùng bàn phím thì chờ sơ đồ 2D ở T5. Khi đó sửa luôn việc bỏ ghế bằng bàn phím làm mất vị trí đang đứng trên trang.
- Nhãn mã ghế vẫn hiện khi ghế bị màn hình hoặc bậc che.
- Tải lại trang thì mất các ghế đang chọn. Giữ ghế thật là T7.

## Model ghế từ Blender, 22/12/2026

Ghế khối đã được thay bằng model xuất từ Blender: 652 tam giác, file 22 KB. Vị trí ghế và API không đổi.

FPS với 2.000 ghế đã đo ở T4.

## T1. Phòng chiếu 3D, 22/12/2026

| Điều kiện nghiệm thu | Bằng chứng |
|---|---|
| Đổi số hàng thì phòng thay đổi đúng | Đổi file cấu hình từ 10 lên 14 hàng rồi mở lại app: 210 ghế, hàng A đến N, phòng dài ra. Test tự động đổi 10, 12, 9 hàng và kiểm tra API |
| Mã ghế không trùng | Test với 100 hàng, 2.000 ghế, và ràng buộc UNIQUE trong database |
| Cùng cấu hình cho cùng kết quả | Test sinh hai lần, và nạp lại file thì bảng ghế, kể cả id, không đổi |

Test: 22 test backend, 9 test giao diện, 1 test trên trình duyệt (dựng phòng, xoay, zoom, về góc ban đầu).

**Rà soát chéo:**
- Codex soi backend. Đã sửa: đọc cấu hình và ghế trong cùng một giao dịch, từ chối số hàng lẻ như 10.9, đọc hết các file rồi mới ghi, chặn khoảng cách quá nhỏ, test đi qua file JSON và API.
- Gemini (Antigravity) soi giao diện 3D. Đã sửa: camera chui vào lòng bậc ghế khi hạ thấp phía sau, căn lại khung hình khi xoay điện thoại, vẽ lại sau khi mất card đồ hoạ, khối sàn khi hai hàng cùng độ cao, trả lại context WebGL sau khi thử.

**Biết trước, chưa xử lý:**
- Xoá một hàng rồi thêm lại thì ghế của hàng đó có id mới, mã ghế vẫn như cũ.

## T0. Dựng khung dự án, 22/12/2026

| Điều kiện nghiệm thu | Bằng chứng |
|---|---|
| Làm theo README là chạy được | Chạy trên Windows (JDK 25, Node 24, PostgreSQL 17.11) và trên Linux với JDK 21. Chưa thử trên máy Windows vừa cài mới |
| Frontend gọi được API kiểm tra | Test Playwright mở trang thật và thấy "Backend và database đang chạy", chạy qua ở cả hai máy |
| Không có bí mật trong repo | `.env` nằm trong `.gitignore`; trong repo chỉ có `.env.example` với mật khẩu giả |

Test: 2 test backend, 4 test giao diện, 1 test trên trình duyệt. Codex đã rà soát, các góp ý đúng đã sửa.

**Đã xử lý:** bản đầu của `scripts/db.mjs` mở một cửa sổ đen cho database, đóng cửa sổ đó thì database tắt theo. Bản hiện tại chạy ẩn. Đã thử trên Windows: không còn cửa sổ, và đóng terminal đã gõ lệnh thì database vẫn chạy.
