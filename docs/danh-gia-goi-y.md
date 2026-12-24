# Gợi ý ghế có hơn chọn ngẫu nhiên và chọn rẻ nhất không

Bảng số liệu đầy đủ: [danh-gia-goi-y-bang.md](danh-gia-goi-y-bang.md). Dữ liệu thô: [danh-gia-goi-y.csv.gz](danh-gia-goi-y.csv.gz). Chương trình đo: `backend/src/test/java/com/seatscape/advisor/SeatAdvisorEvaluation.java`.

**Đây là lần đo thứ hai.** Lần đầu lộ ra hai chỗ yếu của thuật toán. Thuật toán, công thức concert và vị trí ghế phòng phim đã được sửa sau khi xem kết quả đó, nên lần này đo trên các phòng giả lập mới (đổi seed). Cách đo giữ như cũ, chỉ thêm cột "Phải ngước". Seed và cột đó được commit trước khi sửa thuật toán. Số liệu lần đầu nằm trong lịch sử Git, commit `21c8180`.

## Kết quả

Đo ngày 24/12/2026, 300 phòng giả lập, 8.100 tình huống. Bảng dưới là trường hợp phải ngồi liền nhau, không nêu ý thích, trung bình trên mọi mức kín chỗ, ngân sách và số người.

| Cách chọn | Rạp Sao Đêm | Nhà hát Sóng Đêm | Sân Bến Gió |
|---|---|---|---|
| App: hợp ý nhất | **96,5** điểm, 98 nghìn | **82,1** điểm, 958 nghìn | **86,3** điểm, 909 nghìn |
| App: đáng tiền nhất | 96,0 điểm, 91 nghìn | 78,9 điểm, 763 nghìn | 84,4 điểm, 719 nghìn |
| App: rẻ nhất | 95,7 điểm, 90 nghìn | 73,2 điểm, 455 nghìn | 76,0 điểm, 510 nghìn |
| Ngẫu nhiên | 88,3 điểm, 93 nghìn | 66,6 điểm, 607 nghìn | 69,5 điểm, 662 nghìn |
| Ngẫu nhiên, cùng giá với hợp ý nhất | 89,8 điểm, 98 nghìn | 71,0 điểm, 958 nghìn | 74,6 điểm, 909 nghìn |
| Rẻ nhất, bốc thăm | 87,1 điểm, 90 nghìn | 63,9 điểm, 455 nghìn | 64,9 điểm, 510 nghìn |

**App hơn ở đâu:**

- **Cùng số tiền thì app vẫn hơn 6,7 tới 11,7 điểm.** Vậy phần hơn không chỉ do trả nhiều tiền hơn. Với người muốn rẻ nhất, app tìm được chỗ cùng giá mà hơn 9 tới 11 điểm.
- **Theo số đo thật, lợi rõ nhất là ngồi gần trục giữa.** Độ lệch trục giảm từ 15,8 xuống 6,0 độ ở rạp phim, từ 38,0 xuống 12,6 độ ở nhà hát, từ 16,0 xuống 12,5 độ ở sân ngoài trời (so với ngẫu nhiên). Ở hai nơi diễn nhạc, app còn gần sân khấu hơn 9 tới 11 mét, nhưng một phần nhờ vé đắt hơn: cùng giá thì chỉ gần hơn 2 tới 3 mét.
- **Phòng kín 90% app vẫn hơn** ngẫu nhiên 9 điểm ở rạp phim, 12 tới 13 điểm ở hai nơi kia.
- **Nêu ý thích gần, xa, giữa phòng, gần trục, ít bị che thì được đúng thứ đó.** Ví dụ ở nhà hát, "ngồi gần" ra trung bình 9,8 m, "ngồi xa" ra 38,8 m.

**Trước và sau khi sửa thuật toán.** App cũ và app mới chạy trên cùng các phòng giả lập mới. App mới có cả các thay đổi về công thức concert và vị trí ghế phòng phim.

| Đo gì | Nơi diễn | App cũ | App mới |
|---|---|---|---|
| Còn nhóm liền đủ tiền mà "hợp ý nhất" lại là nhóm tách | Rạp phim | 56% | 0% |
| | Nhà hát | 47% | 0% |
| | Sân ngoài trời | 49% | 0% |
| Nêu "đỡ mỏi cổ" thì còn phải ngước bao nhiêu | Rạp phim | 0,0 độ | 0,0 độ |
| | Nhà hát | 8,1 độ | 0,2 độ |
| | Sân ngoài trời | 7,4 độ | 5,6 độ |

**Cái giá của hai chỗ sửa này:**

- **Ưu tiên ngồi liền thì có lúc bỏ qua chỗ nhiều điểm hơn.** Khi được ngồi tách, điểm trung bình của "hợp ý nhất" ở nhà hát giảm từ 83,3 xuống 80,6, giá mỗi vé cũng giảm từ 1,014 triệu xuống 927 nghìn. Ở sân ngoài trời giảm từ 86,7 xuống 83,5 điểm.
- **Đỡ mỏi cổ ở nhà hát nghĩa là lùi khỏi hàng đầu,** thường là lên khán đài. Điểm trung bình giảm từ 93,4 xuống 81,2.
- **Ở rạp phim, nêu "đỡ mỏi cổ" vẫn ra kết quả như không nêu,** nhưng không phải lỗi: ghế app chọn vốn đã không phải ngước, trung bình 0,0 độ.

**Kết quả không đẹp:**

- **"Hợp ý nhất" đắt hơn hẳn khi không đặt ngân sách.** Ở nhà hát là 1,573 triệu mỗi vé, chọn ngẫu nhiên trung bình 731 nghìn. "Đáng tiền nhất" cũng còn 1,365 triệu.
- **Ở rạp phim, app vẫn thua ngẫu nhiên về độ thoáng tầm nhìn.** 37% ghế app chọn đạt mức tốt 200 mm của UNIC, ngẫu nhiên là 73%. Hai hàng I và J chưa đạt mức đó, mà app hay chọn các hàng này khi cần vé rẻ, vì cỡ màn hình ở đó vừa mắt hơn các hàng đầu cùng giá. Mọi hàng đều trên 175 mm, UNIC coi từ 150 mm là chấp nhận được.
- **Rạp phim điểm cao lên phần lớn nhờ lùi hàng ghế, không phải nhờ thuật toán.** Chọn ngẫu nhiên cũng tăng từ 83,6 lên 88,3 điểm.

## Cách đo

**Phòng, giá, điểm ghế và thuật toán gợi ý là của app thật.** Chỉ có ghế nào đã bán là giả lập. Mỗi nơi diễn dùng một suất:

| Nơi diễn | Suất | Giá vé (nghìn) |
|---|---|---|
| Rạp Sao Đêm, 150 ghế | Trạm Cuối Trên Mây, 19:30 | 90 và 115 |
| Nhà hát Sóng Đêm, 2.059 ghế | Đêm Nhạc Sóng Ngầm, 20:00 | 450, 850, 1.200 và 1.800 |
| Sân Bến Gió, 952 ghế | Đêm Gió Bến Sông, 19:30 | 500, 650, 900 và 1.500 |

**Phòng giả lập.** Mỗi nơi diễn có năm mức đã bán (10, 30, 50, 70, 90%), hai kiểu bán trước, mỗi trường hợp 10 phòng, tổng cộng 300 phòng. Vé bán theo từng nhóm từ 1 tới 4 người ngồi liền nhau.

- Bán rải đều: mỗi nhóm khách ngồi vào một chỗ ngẫu nhiên.
- Giữa phòng bán trước: mỗi nhóm khách xem năm chỗ ngẫu nhiên rồi lấy chỗ gần trục giữa nhất, tính bằng mét. Không dùng điểm của ghế, để không giả định trước là khách nghĩ giống công thức.

**Tình huống.** Trong mỗi phòng: 1, 2, 4 và 6 người, ba mức ngân sách, phải ngồi liền hoặc được ngồi tách.

- Không giới hạn.
- Vừa phải: trung bình mỗi vé bằng điểm giữa của giá thấp nhất và cao nhất.
- Chỉ đủ ghế rẻ nhất.

**Các cách chọn.** Cách nào cũng chịu cùng số người, ngân sách, ghế còn trống và yêu cầu ngồi liền. Chương trình kiểm tra lại từng nhóm ghế, sai điều kiện thì dừng chứ không ghi kết quả. Không có nhóm nào thoả điều kiện thì bỏ tình huống đó ở mọi cách.

| Cách chọn | Nghĩa là |
|---|---|
| App: hợp ý nhất, đáng tiền nhất, rẻ nhất | Ba lựa chọn mà app đưa ra |
| Ngẫu nhiên | Bốc thăm một nhóm trong mọi nhóm thoả điều kiện. Được ngồi tách thì bốc từng ghế một |
| Rẻ nhất, bốc thăm | Nhóm có tổng tiền thấp nhất, bằng tiền thì bốc thăm |
| Ngẫu nhiên, cùng giá với hợp ý nhất | Bốc thăm trong các nhóm có tổng tiền bằng nhóm "hợp ý nhất". Cách này tách phần hơn nhờ chọn khéo ra khỏi phần hơn nhờ trả nhiều tiền |

**Thước đo.**

| Thước đo | Có dính tới công thức chấm điểm không |
|---|---|
| Điểm trung bình, điểm ghế kém nhất | Có. App chọn ghế theo chính điểm này nên có lợi sẵn |
| Khoảng cách, góc nhìn màn hình, độ lệch trục, độ ngước hoặc cúi | Một phần. Đây là số đo thật, không qua trọng số, nhưng công thức cũng dùng chúng làm đầu vào |
| Ghế thấy rõ: tia nhìn cao hơn đầu người phía trước ít nhất 200 mm ở rạp phim (mức tốt của UNIC), 90 mm ở concert (EN 13200-1, đọc qua bản đăng trên web) | Một phần, như trên. Mốc lấy từ tài liệu |
| Giá vé, nhóm có ngồi liền không, hai người xa nhau nhất bao nhiêu mét | Không |

**Nhóm tách không cần thiết** (thêm sau khi xem kết quả lần đầu). Khi được ngồi tách, đếm xem bao nhiêu lần vẫn còn nhóm ngồi liền đủ tiền mua mà lựa chọn "hợp ý nhất" lại là nhóm tách.

**Có nêu ý thích.** Đo riêng với 2 người ngồi liền, không giới hạn ngân sách. Mỗi lần nêu một ý thích, rồi xem đúng số đo của ý thích đó. Có thêm cách "app, không nêu ý thích" để xem bộ lọc có tác dụng thật không. Riêng "đỡ mỏi cổ" xem ba số: độ ngước (nhìn ngang hay nhìn xuống tính là 0), độ ngước hoặc cúi, và điểm trung bình.

## Giới hạn

- **Thuật toán đã được sửa sau khi xem kết quả lần đầu.** Đổi seed thì ghế đã bán khác đi, nhưng vẫn là ba phòng đó và cách giả lập đó. Số lần hai vì vậy không phải bằng chứng độc lập.
- **Điểm cao không có nghĩa là người xem thích hơn.** Trọng số và mốc điểm là do dự án tự chọn. Hơn về điểm chỉ chứng tỏ thuật toán tìm đúng thứ công thức muốn. Muốn biết công thức có hợp ý người thật không thì phải khảo sát người thật.
- **Hai cách so sánh đều đơn giản.** Người mua thật thường nhìn sơ đồ rồi chọn chỗ giữa phòng, khó hơn bốc thăm nhiều. Phần đo này không có cách nào giống vậy.
- **Ghế đã bán là giả lập,** chưa có dữ liệu bán vé thật.
- **Chỉ có ba phòng và ba bảng giá,** đều do dự án tự đặt. Phòng khác có thể ra số khác.
- **Số trung bình phụ thuộc cách trộn tình huống.** Mỗi mức kín chỗ, số người, ngân sách được tính ngang nhau, ngoài đời thì không vậy. Nên xem bảng chia theo từng trường hợp.
- **Đừng so các mức kín chỗ với nhau** (thêm sau khi xem kết quả lần đầu). Phòng càng kín thì càng nhiều tình huống không có nhóm ghế nào và bị bỏ, phần còn lại là các tình huống dễ hơn. Vì vậy nhà hát kín 90% có điểm cao hơn kín 70%. So các cách chọn trong cùng một mức thì vẫn đúng.
- **Rạp phim chỉ có hai mức giá,** nên khi ngồi liền thì ngân sách "vừa phải" và "chỉ đủ ghế rẻ nhất" là như nhau.
- **Không đo phần AI đọc câu,** phần đó ở [danh-gia-ai.md](danh-gia-ai.md). Ở đây bộ lọc được điền sẵn cho đúng.
