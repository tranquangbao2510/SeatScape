# Nhiều người giữ ghế và mua vé cùng lúc

Bảng đầy đủ của cả hai lượt đo: [danh-gia-tai-bang.md](danh-gia-tai-bang.md). Dữ liệu thô, mỗi yêu cầu một dòng: [lượt 1](danh-gia-tai-lan-1.csv.gz), [lượt 2](danh-gia-tai-lan-2.csv.gz). Chương trình đo: `frontend/perf/load.mjs`.

## Kết quả

Đo ngày 24/12/2026, hai lượt, tổng cộng 161.227 yêu cầu qua HTTP vào backend và PostgreSQL thật.

| Kiểm tra | Kết quả |
|---|---|
| Vé trùng (hai vé cho cùng một ghế của cùng một suất) | **0** trên 12.994 vé |
| Đơn thừa khi bấm "Thanh toán" hai lần cùng lúc | **0** trên 5.216 đơn |
| Yêu cầu lỗi (mã 5xx, 429 hoặc không có câu trả lời) | **0** |
| 200 người giành một ghế | Lần nào cũng đúng 1 người được, 199 người nhận 409, trong cả 40 lần |
| 200 người giành 150 ghế | Lần nào cũng bán đúng 150 ghế, trong cả 10 lần |

Sau mỗi lượt, một câu SQL hỏi thẳng database cũng ra: không ghế nào có hai vé, số vé bằng số ghế đã bán, tiền của mỗi đơn bằng tổng giá ghế.

**Thời gian chờ khi mở bán nhà hát 2.059 ghế,** mọi người vào cùng một lúc. Mỗi ô ghi lượt 1 / lượt 2, tính bằng giây.

| Số người | Tải sơ đồ, p95 | Giữ ghế, p95 | Trả tiền, p95 | Từ lúc mở trang tới lúc có vé, p95 |
|---|---|---|---|---|
| 50 | 1,2 / 1,1 | 0,3 / 0,4 | 0,3 / 0,2 | 1,6 / 1,5 |
| 100 | 1,2 / 1,3 | 0,5 / 0,4 | 0,4 / 0,4 | 1,8 / 1,8 |
| 200 | 2,2 / 2,5 | 1,0 / 0,9 | 0,9 / 0,8 | 3,4 / 3,5 |
| 400 | 5,1 / 4,9 | 2,7 / 2,7 | 1,8 / 2,0 | 7,2 / 6,5 |

p95 là mức mà 95% số lần chờ không lâu hơn. Yêu cầu lâu nhất mất 6,2 giây, dưới mức 10 giây mà trang web bỏ cuộc.

**Hỏi ghế trống** (việc mà mỗi trang chọn ghế đang mở làm 4 giây một lần): backend trả lời được khoảng 1.200 đến 1.300 lần mỗi giây, có 400 người hỏi dồn thì p95 là 0,5 giây.

**Nhận xét:**

- **Đông hơn thì chậm hơn chứ không sai.** Từ 200 lên 400 người, số yêu cầu mỗi giây đứng yên ở khoảng 420 đến 460 còn thời gian chờ tăng gấp đôi, tức là máy đã chạy hết sức.
- **Chỗ chậm nhất là tải sơ đồ, không phải giữ ghế.** Sơ đồ nhà hát nặng 676 KB và backend đọc lại từ database mỗi lần, dù hầu như không đổi. Đã sửa sau lần đo này, xem mục ngay dưới.

## Sau khi nhớ sẵn sơ đồ

Đo ngày 24/12/2026, sau hai lượt ở trên. Bản cũ và bản mới chạy lần lượt trên cùng một máy cloud, mỗi bản hai lượt, chỉ đo kịch bản mở bán. Mỗi ô ghi lượt 1 / lượt 2.

| Số người | Tải sơ đồ p95, bản cũ (giây) | Bản mới (giây) | Mở trang tới lúc có vé p95, bản cũ (giây) | Bản mới (giây) |
|---|---|---|---|---|
| 50 | 0,8 / 1,1 | 0,4 / 0,5 | 1,3 / 1,6 | 0,8 / 1,0 |
| 100 | 0,9 / 1,0 | 0,4 / 0,4 | 1,4 / 1,6 | 1,1 / 1,0 |
| 200 | 1,6 / 1,7 | 0,7 / 0,7 | 2,7 / 2,9 | 1,8 / 2,1 |
| 400 | 2,6 / 2,7 | 1,0 / 1,2 | 5,2 / 5,7 | 3,6 / 4,2 |

Cả bốn lượt: 0 lỗi, 0 vé trùng, 0 đơn thừa.

**Một người mở trang chọn ghế nhà hát** bằng Chromium:

| | Bản cũ | Bản mới |
|---|---|---|
| Dữ liệu sơ đồ phải tải lần đầu | 677 KB | 56 KB |
| Tải lại trang, sơ đồ chưa đổi | 677 KB | 0,3 KB |
| Chờ sơ đồ khi mạng giả lập 4 Mbps, trễ 100 ms | 1,6 giây | 0,4 giây |

**So với bảng ở trên thì bản cũ ở đây nhanh hơn,** vì chương trình đo đã sửa: trước đây nó tự đọc lại sơ đồ cho từng người mua giả, và thời gian chờ đo được có lẫn việc của chính nó. Chỉ so các số trong cùng một bảng.

## Sau khi nhớ sẵn bảng giá

Đo ngày 25/12/2026 trên máy cloud, bảng giá của nhà hát 2.059 ghế, bản cũ và bản mới xen kẽ, mỗi bản hai lượt. Mỗi ô ghi lượt 1 / lượt 2.

| | Bản cũ | Bản mới |
|---|---|---|
| Dữ liệu tải lần đầu, đo bằng Chromium | 63 KB | 5 KB |
| Tải lại trang, giá chưa đổi | 63 KB | 0,3 KB |
| 100 người hỏi giá liên tục: số lần trả lời mỗi giây | 2.605 / 3.157 | 5.708 / 9.977 |
| 100 người hỏi giá liên tục: p95 (ms) | 109 / 85 | 34 / 19 |
| 400 người cùng vào mua: tải giá, p95 (giây) | 0,96 / 0,99 | 0,93 / 0,85 |
| 400 người cùng vào mua: mở trang tới lúc có vé, p95 (giây) | 2,9 / 3,0 | 2,9 / 2,9 |

**Lúc 400 người cùng vào thì gần như không nhanh hơn.** Máy bận vì đủ thứ việc khác, hỏi giá chỉ là một phần nhỏ. Cái được là ít dữ liệu phải tải, mà các số ở đây đo ngay trên một máy nên không thấy được phần đó. Không có lỗi, không có vé trùng.

## Khi có hàng chờ

Đo ngày 24/12/2026. 400 người cùng vào mua một suất nhà hát, lần không có hàng chờ và lần chỉ cho 50 người vào cùng lúc, mỗi kiểu hai lượt xen kẽ trên cùng một backend. Mỗi ô ghi lượt 1 / lượt 2. Dữ liệu thô: [danh-gia-hang-cho.csv.gz](danh-gia-hang-cho.csv.gz).

| | Không có hàng chờ | Cho 50 người vào cùng lúc |
|---|---|---|
| Đông nhất ở trong | 400 | 50 / 50 |
| Tải sơ đồ, p95 (giây) | 1,9 / 1,4 | 0,4 / 0,4 |
| Giữ ghế, p95 (giây) | 1,4 / 1,3 | 0,2 / 0,1 |
| Trả tiền, p95 (giây) | 1,3 / 1,0 | 0,1 / 0,1 |
| Từ lúc được vào tới lúc có vé, p95 (giây) | 5,2 / 3,9 | 1,3 / 1,1 |
| Cả 400 người mua xong (giây) | 5,2 / 3,9 | 22,1 / 21,3 |
| Giữ ghế khi chưa tới lượt | không có | 927 / 902 lần, bị chặn hết |
| Lỗi, vé trùng | 0 | 0 |

- **Người đã vào thì nhanh hơn ba tới bốn lần, đổi lại cả đám mua xong chậm hơn.** Phần lớn 22 giây là chờ tới lần hỏi kế tiếp, vì trang chờ 4 giây mới hỏi một lần. Người thật chọn ghế lâu hơn nhiều, nên thời gian chờ thật dài hơn thế này.
- **Hỏi tới lượt chưa:** phòng đầy, 400 người hỏi liên tục 8 giây, backend trả lời 1.530 lần mỗi giây, p95 0,5 giây, không có lỗi.

Chạy lại: làm như mục "Chạy lại trên Windows" ở dưới, thay bước 4 bằng `node perf/queue.mjs --database-thu`. Cần `ADMIN_EMAIL` và `ADMIN_PASSWORD` trong `.env`. Mất khoảng một phút rưỡi.

## Đo thế nào

| Kịch bản | Diễn ra sao |
|---|---|
| Một ghế | 200 người cùng giữ đúng một ghế, làm 20 lần với 20 ghế |
| Mở bán | 50, 100, 200, 400 người cùng vào một suất ở nhà hát, mỗi mức 3 lần. Mỗi người mở trang sự kiện, tải sơ đồ, giá, ghế trống, giữ 1 đến 4 ghế, rồi trả tiền |
| Cháy vé | 200 người giành 150 ghế phòng phim tới khi hết, 5 lần |
| Xem ghế trống | 1 đến 400 người hỏi ghế trống liên tục, mỗi mức 8 giây |

- Mỗi người có tài khoản, cookie và kết nối riêng như một trình duyệt. Bị lấy mất ghế thì xem lại ghế trống rồi chọn ghế khác.
- Ai cũng nghiêng về ghế điểm cao, để đụng nhau nhiều như thật.
- Lần trả tiền nào cũng gửi hai yêu cầu giống hệt nhau cùng lúc.
- Vé trùng được đếm từ vé mà từng người nhận về. Có một điều sai là chương trình ghi "HỎNG" và thoát với mã lỗi.

**Chương trình đo có bắt được lỗi không?** Đã thử với một bản backend cố ý bỏ khoá ghế và bỏ ràng buộc chống trùng vé. Chương trình báo hỏng ngay: có lần 10 người cùng được báo là giữ được một ghế, và nhiều người gặp lỗi khi mua.

## Máy đo

Máy ảo trên cloud: Intel Xeon 2,1 GHz, 4 nhân, 16 GB RAM, Linux, JDK 21, Node 22.24, PostgreSQL 17.12 với cấu hình mặc định, backend chạy từ file jar với 10 kết nối database.

## Giới hạn

- Chương trình đo, backend và database chạy chung một máy nên giành CPU của nhau. Chương trình đo dùng khoảng 0,35 nhân.
- Không đi qua mạng thật. Người dùng ở xa còn phải chờ thêm thời gian tải sơ đồ, 56 KB từ khi được nén.
- Người mua giả không dừng lại suy nghĩ. 400 người ở đây dồn dập hơn 400 người thật.
- Mức 50 người chạy đầu tiên, lúc Java chưa chạy hết tốc độ, nên có thể chậm hơn thực tế.
- Chưa đo trên máy Windows. Số ở máy khác sẽ khác.

## Chạy lại trên Windows

Chương trình này **mua hết vé** của nhiều suất nên phải dùng một database riêng, mỗi lần đo một database mới. Các bước dưới đây chưa được chạy thử trên Windows.

1. Mở `D:\seatscape\.env`, sửa `DB_NAME=seatscape` thành `DB_NAME=seatscape_tai`.
2. Đứng ở `D:\seatscape`, chạy `node scripts/db.mjs start`. Lệnh này tự tạo database mới.
3. Đứng ở `D:\seatscape\backend`, chạy `.\mvnw.cmd spring-boot:run`, chờ tới dòng `Loaded events`.
4. Đứng ở `D:\seatscape\frontend`, chạy `node perf/load.mjs --database-thu --ghi ket-qua`. Mất khoảng hai phút, ra `ket-qua.md` và `ket-qua.csv.gz`.
5. Tắt backend, sửa `DB_NAME` về `seatscape`. Dữ liệu cũ vẫn còn nguyên.

Cột trong dữ liệu thô: kịch bản, mức (số người), lượt, người thứ mấy, bước, lúc bắt đầu (ms), thời gian (ms), mã HTTP. Mã 0 là không nhận được câu trả lời.
