# Hướng dẫn đo thời gian chọn ghế

Dành cho người đứng ra đo. Lý do của cách làm này nằm ở mục 3 của [ke-hoach.md](ke-hoach.md). Mỗi người mất khoảng 15 phút. App tự chia nhóm, đọc đề, bấm giờ, chấm đúng sai và ghi số liệu.

## Chuẩn bị

1. Dùng **một máy tính, một trình duyệt** cho mọi người, có chuột, cửa sổ phóng to hết cỡ. Số liệu nằm trong trình duyệt đó, nên không dùng cửa sổ ẩn danh và không xoá dữ liệu duyệt web cho tới khi đo xong.
2. Bật app như trong [README](../README.md), mở `http://localhost:5173/study`. Không cần đăng nhập. Trang này chỉ đọc sơ đồ phòng, không giữ hay bán ghế của suất nào.
3. Tự làm một lần bằng nút **"Chạy thử"** cho quen. Số liệu chạy thử cất riêng, không tính vào kết quả.

## Với mỗi người

1. Bấm "Bắt đầu P01" (mã tự tăng), rồi đưa máy cho người tham gia. Trang tự hỏi có đồng ý không.
2. Ngồi cạnh nhưng không gợi ý, không khen chê, không chỉ cách làm ngoài lời dặn trên màn hình.
3. Người đó làm hết bốn việc và trả lời câu hỏi. Làm sai yêu cầu thì trang không báo gì, đó là chủ ý.
4. Tới màn "Xong rồi, cảm ơn bạn nhiều!" thì nhận lại máy. Có chuyện bất thường, ví dụ điện thoại reo, thì ghi vào ô ghi chú. Không ghi tên.
5. Bấm "Lưu và về trang đầu", rồi bấm **"Tải số liệu"** để có bản dự phòng. File tải sau luôn gồm mọi người đo trước.

Ai muốn thôi thì bấm "Dừng thử". Phần đã làm bị bỏ, app chỉ đếm một lần bỏ dở và người kế tiếp làm lại đúng mã đó. Đóng hay tải lại trang giữa chừng cũng tính là bỏ dở.

## Người tham gia làm gì

| | Đề A | Đề B |
|---|---|---|
| Việc 1, rạp phim | "Chọn hai ghế liền nhau ở hàng F, trong khu giữa hai lối đi." | "Chọn hai ghế liền nhau ở hàng C, trong khu giữa hai lối đi." |
| Việc 2, nhà hát | "Chọn hai ghế liền nhau mà bạn thích nhất, mỗi vé không quá 850 nghìn." | "Chọn hai ghế liền nhau mà bạn thích nhất, mỗi vé không quá 1 triệu 200 nghìn." |

- Mỗi lượt được bấm thử một phút trong rạp phim trước khi làm.
- Đồng hồ chạy từ lúc bấm "Bắt đầu" tới lúc bấm "Xong" với đúng hai ghế. Phòng 3D dựng xong mới bấm "Bắt đầu" được, nên thời gian tải không bị tính. Trên màn hình không có đồng hồ.
- Quá 180 giây thì trang tự dừng và ghi là không đạt.
- Lượt 2D không có "Xem từ" và "So sánh góc nhìn", vì hai nút đó mở cảnh 3D. Cả hai lượt đều không có "Tư vấn ghế".

## Tính kết quả

Đo đủ 24 người thì bấm "Tải số liệu", chép file vào `khao-sat/du-lieu/thoi-gian.csv`. Đứng ở thư mục gốc `D:\seatscape`:

```powershell
node khao-sat/phan-tich-thoi-gian.mjs khao-sat/du-lieu/thoi-gian.csv
```

Muốn xem báo cáo trông ra sao trước khi có người thật thì chạy lệnh đó với file `CHAY-THU-thoi-gian.csv`. Báo cáo từ file này luôn mở đầu bằng cảnh báo, và để lẫn dòng chạy thử vào file thật thì script dừng lại.

| Cột | Nghĩa |
|---|---|
| `ma_nguoi`, `nhom` | Mã P01 tới P24 và nhóm đã bốc thăm. `P05-bo-do-1` là một lần bỏ dở |
| `luot`, `cach`, `de`, `viec` | Lượt 1 hay 2, 3D hay 2D, đề A hay B, việc 1 hay 2 |
| `giay` | Số giây, tới phần mười |
| `dat` | 1 nếu đúng yêu cầu, 0 nếu sai hoặc hết giờ |
| `do_de` | Khó hay dễ, 1 là rất khó, 7 là rất dễ |
| `tu_tin` | Chắc hai ghế đúng ý mình tới đâu, 1 tới 7, chỉ ở việc 2 |
| `thich` | `3D`, `2D` hoặc `như nhau`, ghi ở dòng đầu của mỗi người |
| `ghe` | Hai ghế đã chọn, để kiểm lại cột `dat` |
| `ghi_chu` | Ghi chú của người đo, hết giờ, rời cửa sổ, lý do bỏ dở |
| `ngoi_thu` | Số lần bấm "Xem từ" hoặc "So sánh góc nhìn" |
| `cua_so`, `so_do` | Cỡ cửa sổ và bản sơ đồ phòng, để biết mọi người làm trong cùng điều kiện |

## Khi không dùng được trang này

Bấm giờ bằng tay với [phieu-do-thoi-gian.csv](phieu-do-thoi-gian.csv): cùng mã, cùng nhóm, cùng đề, điền từ cột `giay` tới `ghi_chu`. Script đọc được cả hai. Không trộn người đo bằng tay với người đo bằng trang trong một kết quả.
