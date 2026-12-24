# Hướng dẫn đo thời gian chọn ghế

Dành cho người đứng ra đo. Lý do của cách làm này nằm ở mục 3 của [ke-hoach.md](ke-hoach.md). Mỗi người mất khoảng 15 phút.

## Chuẩn bị

1. Dùng một máy tính duy nhất cho mọi người, có chuột, cửa sổ trình duyệt phóng to hết cỡ. Bật app như trong [README](../README.md).
2. Chọn một suất 19:30 của "Trạm Cuối Trên Mây" và một suất của "Đêm Nhạc Sóng Ngầm" còn trống toàn bộ ghế, không diễn ra trước ngày đo cuối cùng. Ghi lại ngày giờ hai suất và dùng đúng hai suất đó cho mọi người.
3. Chép `phieu-do-thoi-gian.csv` thành `khao-sat/du-lieu/thoi-gian.csv`. Mở bằng Google Sheets thì các cột tách đúng; Excel tiếng Việt có thể dồn hết vào một cột.
4. Có đồng hồ bấm giờ đo được phần mười giây.

## Với mỗi người

Mở một cửa sổ ẩn danh mới, để app không nhớ ghế của người trước. Lấy mã kế tiếp trong phiếu (P01, P02...) và làm đúng thứ tự các dòng của mã đó. Không ghi tên.

**Đọc cho người tham gia nghe:**

> Cảm ơn bạn đã giúp. Mình đang thử một trang chọn ghế, không phải thử bạn. Bạn sẽ chọn ghế bốn lần, mình bấm giờ từng lần. Mình không ghi tên và không quay hình. Bạn muốn dừng lúc nào cũng được. Bạn có từ 18 tuổi trở lên và đồng ý tham gia không?

Chỉ làm tiếp khi người đó nói đồng ý.

**Trước mỗi lượt,** mở phòng của suất "Trạm Cuối Trên Mây", bấm "Phòng 3D" hoặc "Sơ đồ 2D" theo cột `cach`, và cho người đó tự bấm thử một phút. Chỉ cách chọn, bỏ chọn, phóng to. Lượt 3D thì chỉ thêm nút "Xem từ".

**Từng việc:**

1. Mở đúng suất, đúng cách xem, bỏ hết ghế đang chọn, đưa góc nhìn về ban đầu.
2. Đọc đề, hỏi "Bạn rõ chưa?".
3. Nói "Bắt đầu" và bấm giờ. Người tham gia chọn xong hai ghế thì nói "Xong", bấm dừng.
4. Quá 180 giây thì dừng lại, ghi `giay` là 180 và `dat` là 0.
5. Hỏi hai câu bên dưới rồi điền phiếu.

| | Đề A | Đề B |
|---|---|---|
| Việc 1, suất "Trạm Cuối Trên Mây" | "Chọn hai ghế liền nhau ở hàng F, trong khu giữa hai lối đi." | "Chọn hai ghế liền nhau ở hàng C, trong khu giữa hai lối đi." |
| Việc 2, suất "Đêm Nhạc Sóng Ngầm" | "Chọn hai ghế liền nhau mà bạn thích nhất, mỗi vé không quá 850 nghìn." | "Chọn hai ghế liền nhau mà bạn thích nhất, mỗi vé không quá 1 triệu 200 nghìn." |

**Không được:** dùng nút "Tư vấn ghế" ở cả hai cách. Trong lượt 2D không bấm "Xem từ". Người đo không gợi ý, không khen chê.

**Hỏi sau mỗi việc:** "Việc vừa rồi khó hay dễ, từ 1 là rất khó tới 7 là rất dễ?" Riêng việc 2 hỏi thêm: "Bạn chắc tới đâu là hai ghế này đúng ý mình, từ 1 là không chắc tới 7 là rất chắc?"

**Hỏi sau cùng:** "Nếu tự mua vé, bạn thích dùng cách nào hơn: 3D, 2D, hay như nhau?"

## Điền phiếu

Các cột `ma_nguoi`, `nhom`, `luot`, `cach`, `de`, `viec` đã điền sẵn, không sửa.

| Cột | Ghi gì |
|---|---|
| `giay` | Số giây, ví dụ 32,4 |
| `dat` | 1 nếu đúng yêu cầu, 0 nếu sai hoặc hết giờ. Việc 1: đúng hàng, hai số ghế liền nhau trong khoảng 5 tới 11. Việc 2: hai số ghế liền nhau, không bị lối đi cắt ngang, đúng mức giá |
| `do_de` | 1 tới 7 |
| `tu_tin` | 1 tới 7, chỉ ở việc 2 |
| `thich` | `3D`, `2D` hoặc `như nhau`, ghi ở một dòng bất kỳ của người đó |
| `ghe` | Hai ghế đã chọn, để kiểm lại cột `dat` |
| `ghi_chu` | Chuyện bất thường, ví dụ bấm nhầm "Xem từ" trong lượt 2D |

Ai bỏ dở giữa chừng thì xoá trống cột `giay` cả bốn dòng, ghi lý do vào `ghi_chu`, và để người kế tiếp làm lại đúng mã đó. Trong báo cáo phải nêu có bao nhiêu người bỏ dở.
