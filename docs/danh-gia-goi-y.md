# Gợi ý ghế có hơn chọn ngẫu nhiên và chọn rẻ nhất không

Bảng số liệu đầy đủ: [danh-gia-goi-y-bang.md](danh-gia-goi-y-bang.md). Dữ liệu thô: [danh-gia-goi-y.csv.gz](danh-gia-goi-y.csv.gz). Chương trình đo: `backend/src/test/java/com/seatscape/advisor/SeatAdvisorEvaluation.java`.

Phần "Cách đo" và "Giới hạn" được viết và commit trước khi xem kết quả, trừ hai ý có ghi rõ là thêm sau.

## Kết quả

Đo ngày 24/12/2026, 300 phòng giả lập, 8.100 tình huống. Chạy lại ra đúng từng byte. Bảng dưới là trường hợp phải ngồi liền nhau, không nêu ý thích, trung bình trên mọi mức kín chỗ, ngân sách và số người.

| Cách chọn | Rạp Sao Đêm | Nhà hát Sóng Đêm | Sân Bến Gió |
|---|---|---|---|
| App: hợp ý nhất | **93,1** điểm, 98 nghìn | **81,9** điểm, 959 nghìn | **86,0** điểm, 915 nghìn |
| App: đáng tiền nhất | 92,3 điểm, 92 nghìn | 78,7 điểm, 748 nghìn | 84,1 điểm, 723 nghìn |
| App: rẻ nhất | 91,7 điểm, 90 nghìn | 73,3 điểm, 452 nghìn | 74,5 điểm, 510 nghìn |
| Ngẫu nhiên | 83,9 điểm, 93 nghìn | 66,1 điểm, 610 nghìn | 68,9 điểm, 651 nghìn |
| Ngẫu nhiên, cùng giá với hợp ý nhất | 85,7 điểm, 98 nghìn | 70,8 điểm, 959 nghìn | 74,2 điểm, 915 nghìn |
| Rẻ nhất, bốc thăm | 82,5 điểm, 90 nghìn | 63,8 điểm, 452 nghìn | 64,2 điểm, 510 nghìn |

**App hơn ở đâu:**

- **Cùng số tiền thì app vẫn hơn 7,4 tới 11,8 điểm.** Vậy phần hơn không chỉ do trả nhiều tiền hơn. Với người muốn rẻ nhất, app tìm được chỗ cùng giá mà hơn 9 tới 10 điểm.
- **Theo số đo thật, lợi rõ nhất là ngồi gần trục giữa.** Độ lệch trục giảm từ 17,7 xuống 6,7 độ ở rạp phim, từ 39,5 xuống 12,7 độ ở nhà hát, từ 15,8 xuống 12,6 độ ở sân ngoài trời (so với ngẫu nhiên). Ở hai nơi diễn nhạc, app còn gần sân khấu hơn 9 tới 12 mét, nhưng một phần nhờ vé đắt hơn: cùng giá thì chỉ gần hơn 2 tới 3 mét.
- **Phòng kín 90% app vẫn hơn** ngẫu nhiên 10 điểm ở rạp phim và 13 điểm ở hai nơi kia.
- **Nêu ý thích gần, xa, giữa phòng, gần trục, ít bị che thì được đúng thứ đó.** Ví dụ ở nhà hát, "ngồi gần" ra trung bình 10,1 m, "ngồi xa" ra 38,8 m.

**Kết quả không đẹp:**

- **"Hợp ý nhất" đắt hơn hẳn khi không đặt ngân sách.** Ở nhà hát là 1,585 triệu mỗi vé, chọn ngẫu nhiên trung bình 746 nghìn. "Đáng tiền nhất" cũng còn 1,337 triệu.
- **Ở rạp phim, app thua ngẫu nhiên về độ thoáng tầm nhìn.** Chỉ 15% ghế app chọn đạt mức tốt 200 mm của UNIC, ngẫu nhiên là 62%. Trong phòng này chỉ các hàng A tới F đạt mức đó, mà app hay chọn hàng G và I vì cỡ màn hình vừa mắt hơn. Mọi hàng đều trên 150 mm, mức UNIC coi là chấp nhận được.
- **Ưu tiên "Đỡ mỏi cổ" không có tác dụng ở rạp phim và nhà hát:** nêu hay không nêu ra số đo như nhau. Ở nhà hát và sân ngoài trời, ghế app chọn còn phải ngước hoặc cúi nhiều hơn ngẫu nhiên khoảng 3 tới 4 độ, vì ngồi gần sân khấu hơn. Công thức concert cho đủ 100 điểm từ cúi 15 độ tới ngước 10 độ nên trong khoảng đó nó không phân biệt.
- **Cho phép ngồi tách thì app tách nhóm hơi dễ.** Khoảng một nửa số lần vẫn còn nhóm ngồi liền đủ tiền mua mà "hợp ý nhất" lại là nhóm tách, đổi lấy 4 tới 8 điểm. App có xét ngồi liền nhưng chỉ khi hai nhóm bằng điểm nhau. Bù lại, nhóm tách vẫn quây gần nhau: hai người xa nhất cách trung bình khoảng 4 m, ngẫu nhiên là 10 tới 38 m.

Chưa sửa gì trong thuật toán hay công thức theo các kết quả này. Sửa rồi đo lại trên chính các phòng này thì phải ghi rõ là đã xem đề.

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
| Ghế thấy rõ: tia nhìn cao hơn đầu người phía trước ít nhất 200 mm ở rạp phim (mức tốt của UNIC), 90 mm ở concert (EN 13200-1) | Một phần, như trên. Mốc lấy từ tài liệu |
| Giá vé, nhóm có ngồi liền không, hai người xa nhau nhất bao nhiêu mét | Không |

**Nhóm tách không cần thiết** (thêm sau khi xem kết quả). Khi được ngồi tách, đếm xem bao nhiêu lần vẫn còn nhóm ngồi liền đủ tiền mua mà lựa chọn "hợp ý nhất" lại là nhóm tách.

**Có nêu ý thích.** Đo riêng với 2 người ngồi liền, không giới hạn ngân sách. Mỗi lần nêu một ý thích, rồi xem đúng số đo của ý thích đó. Có thêm cách "app, không nêu ý thích" để xem bộ lọc có tác dụng thật không.

## Giới hạn

- **Điểm cao không có nghĩa là người xem thích hơn.** Trọng số và mốc điểm là do dự án tự chọn. Hơn về điểm chỉ chứng tỏ thuật toán tìm đúng thứ công thức muốn. Muốn biết công thức có hợp ý người thật không thì phải khảo sát người thật.
- **Hai cách so sánh đều đơn giản.** Người mua thật thường nhìn sơ đồ rồi chọn chỗ giữa phòng, khó hơn bốc thăm nhiều. Phần đo này không có cách nào giống vậy.
- **Ghế đã bán là giả lập,** chưa có dữ liệu bán vé thật.
- **Chỉ có ba phòng và ba bảng giá,** đều do dự án tự đặt. Phòng khác có thể ra số khác.
- **Số trung bình phụ thuộc cách trộn tình huống.** Mỗi mức kín chỗ, số người, ngân sách được tính ngang nhau, ngoài đời thì không vậy. Nên xem bảng chia theo từng trường hợp.
- **Đừng so các mức kín chỗ với nhau** (thêm sau khi xem kết quả). Phòng càng kín thì càng nhiều tình huống không có nhóm ghế nào và bị bỏ, phần còn lại là các tình huống dễ hơn. Vì vậy nhà hát kín 90% có điểm cao hơn kín 70%. So các cách chọn trong cùng một mức thì vẫn đúng.
- **Rạp phim chỉ có hai mức giá,** nên khi ngồi liền thì ngân sách "vừa phải" và "chỉ đủ ghế rẻ nhất" là như nhau.
- **Không đo phần AI đọc câu,** phần đó ở [danh-gia-ai.md](danh-gia-ai.md). Ở đây bộ lọc được điền sẵn cho đúng.
