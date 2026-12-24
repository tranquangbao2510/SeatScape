# Kế hoạch khảo sát và phân tích

Viết ngày 24/12/2026, trước khi có câu trả lời nào. Cách phân tích trong tài liệu này được chốt trước. Mọi thay đổi sau khi bắt đầu thu dữ liệu phải ghi vào mục 6, kèm ngày và lý do.

## 1. Câu hỏi cần trả lời

1. **Khảo sát ảnh:** khi phải chọn giữa hai ghế, người xem có chọn ghế mà công thức chấm điểm cao hơn không?
2. **Đo thời gian:** chọn ghế trong phòng 3D nhanh hơn hay lâu hơn trên sơ đồ 2D?

## 2. Khảo sát ảnh

### 2.1. Cách hỏi

Mỗi câu đưa ra hai ảnh chụp từ hai ghế trong cùng một phòng. Người trả lời bắt buộc chọn một. Từ các lựa chọn này suy ra thứ hạng của tám ghế.

Cách hỏi từng cặp được chọn thay cho việc bắt người trả lời tự xếp hạng tám ảnh, vì ba lý do:

- Mantiuk và cộng sự (2012) so bốn cách đánh giá ảnh và thấy bắt buộc chọn một trong hai cho kết quả nhạy nhất.
- Jeon và cộng sự (2008) cũng so sánh từng cặp và dùng thang điểm để đánh giá chín ghế trong một nhà hát opera.
- Trên điện thoại, xem hai ảnh dễ hơn nhiều so với kéo thả tám ảnh.

Dùng ảnh thay cho trải nghiệm thật là có cơ sở: Chen, Cabrera và Yadav (2023) khảo sát góc nhìn sân khấu bằng cả thực tế ảo và bảng hỏi trực tuyến có ảnh, kết quả của hai cách thống nhất với nhau. Nghiên cứu đó làm trên dàn nhạc giao hưởng, chưa chắc đúng cho rạp phim.

### 2.2. Cách chọn ghế

Chương trình `chon-ghe.mjs` bốc thăm theo luật dưới đây, không ai chọn tay. Mỗi phòng tám ghế, ghép thành 16 cặp.

| Luật | Lý do |
|---|---|
| Chia khoảng điểm của phòng thành tám nấc bằng nhau, mỗi nấc bốc thăm một ghế | Có đủ ghế điểm thấp, vừa và cao |
| Mỗi ghế nằm trong đúng bốn cặp, mọi ghế nối được với nhau qua các cặp | Không ghế nào được hỏi nhiều hơn, và xếp hạng chung được cả tám ghế |
| Hai ghế trong một cặp lệch ít nhất 5 điểm | Lệch ít hơn thì công thức coi như ngang nhau, chọn ghế nào cũng không nói lên điều gì |
| Điểm khi bỏ phần che khuất cũng phải lệch ít nhất 5, cùng chiều với điểm tổng | Ảnh chụp phòng trống nên người trả lời không thấy ai che. Hai loại điểm trái chiều thì không biết nên so với loại nào |
| Ít nhất 5 trong 16 cặp, công thức nói ngược với luật "gần hơn là hơn" ở nhà hát, "xa hơn là hơn" ở rạp phim. Tương tự với luật "giữa hơn là hơn" | Nếu công thức luôn trùng với một luật đơn giản thì không biết người ta theo công thức hay theo luật đó |
| Một nửa số cặp để ghế điểm cao ở ảnh A, nửa còn lại ở ảnh B | Ai quen chọn ảnh trên cũng không làm lệch kết quả |

Mỗi phòng hỏi lại hai cặp, đổi chỗ hai ảnh, để biết một người có nhất quán không. Có thêm một câu kiểm tra người trả lời có đọc hay không. Tổng cộng 37 câu chọn ảnh.

**Không khảo sát Sân Bến Gió.** Sân dùng chung công thức với nhà hát. Ở đó, trong các cặp ghế đạt điều kiện trên, ghế gần hơn gần như luôn là ghế điểm cao hơn (chỉ khoảng 4 trên 10.000 cặp là ngược lại), nên không tách được công thức khỏi luật "cứ gần là hơn".

Danh sách ghế nằm ở phụ lục. Người trả lời không được thấy điểm, mã ghế hay phụ lục này trước khi làm.

### 2.3. Người trả lời và cỡ mẫu

Người từ 18 tuổi trở lên, mời qua người quen và nhóm sinh viên. Thu **ít nhất 40 phiếu hợp lệ**. Đóng biểu mẫu khi đủ 60 phiếu hoặc sau 14 ngày, tuỳ điều nào tới trước. Không xem kết quả giữa chừng để quyết định thu tiếp hay dừng. Sau 14 ngày mà chưa đủ 40 thì vẫn phân tích và ghi rõ là thiếu.

Con số 40 lấy từ mô phỏng, giả định mức khớp của từng người dao động quanh mức chung với độ lệch chuẩn 10 điểm phần trăm:

| Số phiếu | Sai số của mức khớp (95%) | Khả năng phát hiện nếu mức khớp thật là 58% | Nếu là 60% |
|---|---|---|---|
| 20 | ±7 điểm phần trăm | 46% | 67% |
| 30 | ±6 | 66% | 86% |
| **40** | **±5** | **81%** | **95%** |
| 60 | ±4 | 95% | trên 99% |

Trước khi gửi rộng, nhờ hai hoặc ba người làm thử để tìm câu khó hiểu và đo thời gian làm bài. Phiếu làm thử không tính vào kết quả.

### 2.4. Phiếu bị loại

Loại theo thứ tự, mỗi phiếu tính lý do đầu tiên gặp phải:

1. Không đồng ý tham gia hoặc dưới 18 tuổi.
2. Bỏ trống câu so sánh ghế.
3. Sai câu kiểm tra.
4. Mọi câu so sánh đều chọn cùng một bên.

Trả lời không nhất quán ở câu hỏi lại **không** phải lý do loại, vì có thể hai chỗ thật sự ngang nhau với người đó.

### 2.5. Phân tích

Rạp phim và nhà hát tính riêng, vì dùng hai công thức khác nhau.

**Kết quả chính.** Với mỗi người, tính tỉ lệ cặp mà người đó chọn ghế có điểm cao hơn, trong 16 cặp chính. Lấy trung bình mọi người, kèm khoảng tin cậy 95% theo phân phối t, rồi so với 50% là mức đoán mò. Hai phòng là hai lần kiểm định nên p được chỉnh theo Holm.

| Khoảng tin cậy | Kết luận được viết |
|---|---|
| Nằm hẳn trên 50% và p đã chỉnh dưới 0,05 | Công thức khớp với lựa chọn của người trả lời hơn đoán mò |
| Nằm hẳn dưới 50% và p đã chỉnh dưới 0,05 | Công thức ngược với lựa chọn của người trả lời |
| Trường hợp khác | Chưa kết luận được |

**So với luật đơn giản.** Tính cùng tỉ lệ đó cho luật khoảng cách và luật ngồi giữa, rồi lấy hiệu trên từng người. Chỉ viết "công thức khớp hơn luật này" khi khoảng tin cậy của hiệu nằm hẳn trên 0. Nếu không thì phải ghi là chưa thấy công thức hơn một luật đơn giản, kể cả khi kết quả chính đẹp.

**Số liệu phụ, để hiểu kết quả chứ không dùng để kết luận:**

- Một người giống số đông những người còn lại ở bao nhiêu phần trăm số cặp. Người thật cũng không đồng ý với nhau hoàn toàn, nên công thức khó khớp cao hơn mức này nhiều.
- Tỉ lệ chọn lại đúng ghế cũ ở câu hỏi lại.
- Thứ hạng tám ghế theo mô hình Bradley-Terry, so với thứ hạng theo điểm bằng hệ số Kendall tau-b. Tám ghế là ít nên con số này dao động mạnh.
- Khoảng tin cậy khi lấy mẫu lại cả người lẫn cặp ghế.
- Từng cặp: bao nhiêu phần trăm chọn ghế điểm cao. Cặp nào số đông ngược với công thức thì được đánh dấu.

**Không chỉnh trọng số rồi báo cáo trên cùng dữ liệu.** Nếu kết quả gợi ý nên sửa công thức thì sửa xong phải khảo sát lại với ghế khác và người khác.

### 2.6. Giới hạn

- **Không kiểm chứng được phần che khuất,** chiếm 20% điểm. Ảnh chụp phòng trống nên không có đầu người phía trước. Hệ quả là các hàng B tới R ở sàn nhà hát (510 ghế), nơi phần này kéo điểm xuống nhiều nhất, không có ghế nào được chọn.
- **Ảnh không cho cảm giác mỏi cổ.** Camera luôn hướng thẳng vào màn hình hoặc sân khấu, nên phần ngước và cúi chỉ thể hiện rất ít. Ghế gần có thể được thích hơn trong ảnh so với ngoài đời.
- **Hình trên điện thoại nhỏ** hơn góc nhìn thật nhiều.
- **Chỉ có 16 ghế của hai phòng tự thiết kế.** Khoảng tin cậy nói về người trả lời khác, không nói về phòng khác.
- **Người trả lời là người quen,** không đại diện cho mọi khán giả.
- **Phiếu ẩn danh nên không phát hiện được một người trả lời hai lần.**

## 3. Đo thời gian chọn ghế

Cách tiến hành từng bước nằm ở [do-thoi-gian.md](do-thoi-gian.md).

### 3.1. Thiết kế

Mỗi người làm cả hai cách xem, mỗi cách hai việc:

| | Bộ đề A | Bộ đề B |
|---|---|---|
| Việc 1, rạp phim: tìm ghế theo đề | Hai ghế liền nhau ở hàng F, khu giữa hai lối đi | Hai ghế liền nhau ở hàng C, khu giữa hai lối đi |
| Việc 2, nhà hát: chọn theo ý thích | Hai ghế liền nhau thích nhất, mỗi vé không quá 850.000 đồng | Hai ghế liền nhau thích nhất, mỗi vé không quá 1.200.000 đồng |

Làm lần sau thường nhanh hơn vì đã quen, và hai bộ đề có thể khó dễ khác nhau. Vì vậy người tham gia chia vào bốn nhóm, bốc thăm theo từng khối bốn người:

| Nhóm | Lượt trước | Lượt sau |
|---|---|---|
| 1 | 3D, đề A | 2D, đề B |
| 2 | 2D, đề A | 3D, đề B |
| 3 | 3D, đề B | 2D, đề A |
| 4 | 2D, đề B | 3D, đề A |

### 3.2. Cỡ mẫu

**24 người,** mỗi nhóm sáu người. Nếu độ lệch chuẩn của chênh lệch thời gian (theo logarit) là 0,5 thì 24 người cho 80% khả năng phát hiện khi một cách lâu hơn cách kia 35%. Chênh ít hơn thì có thể không thấy: lâu hơn 20% thì chỉ còn 40% khả năng. Con số 0,5 là giả định, chưa có dữ liệu để kiểm.

### 3.3. Phân tích

**Kết quả chính.** Lấy logarit thời gian, trung bình hai việc của mỗi người ở từng cách, rồi lấy hiệu 3D trừ 2D. Kiểm định t bắt cặp, đổi ngược lại thành tỉ số thời gian 3D trên 2D kèm khoảng tin cậy 95%. Chỉ kết luận cách nào nhanh hơn khi khoảng này không chứa 1. Dùng trung bình nhân theo khuyến nghị của Sauro và Lewis (2010) cho nghiên cứu dưới 25 người, vì thời gian làm việc thường lệch về phía vài người rất chậm.

Quá 180 giây thì dừng, ghi 180 giây và ghi là không đạt. Chọn sai yêu cầu thì giữ nguyên thời gian và ghi là không đạt. Cả hai trường hợp vẫn nằm trong kết quả chính. Có thêm một dòng chỉ tính người đạt cả bốn việc để đối chiếu. Người bỏ dở không nằm trong kết quả, chỉ được đếm.

**Số liệu phụ:** từng việc riêng, số lần đạt, điểm dễ dùng, điểm tự tin về ghế đã chọn ở việc 2, mức quen tay giữa hai lượt, số lần ngồi thử ở 3D, và cách nào được thích hơn.

3D lâu hơn chưa hẳn là dở: người dùng có thể mất thêm thời gian để ngồi thử. Vì vậy phải đọc cùng điểm tự tin.

### 3.4. Giới hạn

- So hai cách xem đúng như app đang có, không phải chỉ so 3D với 2D. Sơ đồ 2D mở ra đã tô màu theo giá, còn phòng 3D thì không.
- Lượt 2D không có "Xem từ" và "So sánh góc nhìn", vì hai nút đó mở cảnh 3D. Người dùng thật thì bấm được.
- Phòng trống toàn bộ ghế, nên không đo được việc phải tránh ghế đã bán.
- App hiện điểm của ghế vừa chọn ở cả hai cách xem, nên điểm tự tin ở việc 2 có thể chịu ảnh hưởng của con số đó.
- Thời gian gồm cả lúc di chuột tới nút "Xong", như nhau ở hai cách.
- Đo trên một máy tính, không nói được gì về điện thoại.

## 4. Dữ liệu và quyền riêng tư

- Phiếu khảo sát không hỏi tên, email, số điện thoại, ngày sinh hay nơi học. Phiếu đo thời gian chỉ ghi mã P01 tới P24. Không lập danh sách nối mã với tên.
- Tham gia tự nguyện, phải bấm đồng ý. Điều 9 [Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15](https://thuvienphapluat.vn/van-ban/Bo-may-hanh-chinh/Luat-Bao-ve-du-lieu-ca-nhan-2025-so-91-2025-QH15-625628.aspx) quy định đồng ý phải tự nguyện, im lặng không được coi là đồng ý.
- Câu trả lời thô nằm trong `khao-sat/du-lieu/`, thư mục này không đưa lên GitHub. Trước khi nộp hay công bố dữ liệu thô thì xoá cột giờ gửi phiếu.
- Cần hỏi giảng viên xem trường có thủ tục riêng cho khảo sát người thật hay không. Chưa tìm hiểu được quy định này.

## 5. Dữ liệu giả

Hai chương trình phân tích đã được thử bằng dữ liệu giả do `tao-du-lieu-gia.mjs` tạo ra. File giả nằm ngoài dự án, có cột `DU_LIEU_GIA`, và báo cáo tạo từ file đó luôn mở đầu bằng cảnh báo. Không có con số nào từ dữ liệu giả được đưa vào tài liệu.

Trang đo thời gian có nút "Chạy thử". Số liệu từ nút đó cất riêng, mã bắt đầu bằng `THU`, có cột `CHAY_THU`, báo cáo cũng luôn mở đầu bằng cảnh báo. Script từ chối file để lẫn chạy thử với đo thật.

## 6. Thay đổi so với kế hoạch

**25/12/2026, chưa đo người nào.** Phần đo thời gian chuyển từ bấm giờ bằng tay sang trang `/study` trong app. Bốn nhóm, hai bộ đề, thứ tự bốc thăm, mốc 180 giây và cách tính kết quả chính giữ nguyên.

| Thay đổi | Lý do |
|---|---|
| Máy bấm giờ, chấm đúng sai và ghi phiếu | Bớt sai số tay và lỗi chép |
| Phòng luôn trống và giá cố định, không dùng suất thật | Suất thật có thể bị người khác mua ghế, đổi giá, hoặc diễn xong trước khi đo hết 24 người |
| Ẩn hẳn "Tư vấn ghế", và ẩn "Xem từ", "So sánh góc nhìn" ở lượt 2D | Trước đó chỉ dặn miệng là đừng bấm |
| Lượt 3D được dùng "So sánh góc nhìn" | Nút này có sau khi viết kế hoạch và là một phần của cách xem 3D |
| Phải có đúng hai ghế mới bấm "Xong" được | Không còn lỗi chọn thiếu hay thừa ghế, chỉ còn chọn sai chỗ |
| Báo cáo thêm số lần ngồi thử và số lần bỏ dở | Để hiểu vì sao 3D lâu hơn, nếu có |

## Tài liệu tham khảo

Đọc qua trang giới thiệu và bản trích nội dung trên web, chưa đọc trọn bài. Cần đọc bản gốc trước khi trích vào luận văn.

- Chen, Y., Cabrera, D., & Yadav, M. (2023). Finding the Seat With the Best View: Stage-View Preference for Orchestra. *SAGE Open*, 13(2). [doi:10.1177/21582440231181585](https://doi.org/10.1177/21582440231181585)
- Jeon, J. Y., Kim, Y. H., Cabrera, D., & Bassett, J. (2008). The effect of visual and auditory cues on seat preference in an opera theater. *The Journal of the Acoustical Society of America*, 123(6), 4272–4282. [doi:10.1121/1.2912435](https://doi.org/10.1121/1.2912435)
- Mantiuk, R. K., Tomaszewska, A., & Mantiuk, R. (2012). [Comparison of four subjective methods for image quality assessment](https://www.cl.cam.ac.uk/~rkm38/pdfs/mantiuk12cfms.pdf). *Computer Graphics Forum*.
- Sauro, J., & Lewis, J. R. (2010). [Average Task Times in Usability Tests: What to Report?](https://measuringu.com/wp-content/uploads/2017/07/Sauro_Lewis_CHI2010.pdf) *CHI 2010*.

## Phụ lục. Các ghế được chọn

Bốc thăm với seed 20261225. Hai ghế đối xứng qua trục giữa có điểm bằng nhau, nên cột lệch trục ghi trị tuyệt đối.

**Rạp Sao Đêm, phòng 1** (công thức `cinema-2`)

| Ghế | Điểm | Điểm bỏ phần che khuất | Khoảng cách (m) | Lệch trục (độ) | Ngước (+) hoặc cúi (-) (độ) |
|---|---|---|---|---|---|
| A2 | 75 | 68,3 | 8,88 | 33,7 | 13,0 |
| B2 | 80 | 74,9 | 9,70 | 30,0 | 8,9 |
| A8 | 81 | 75,8 | 7,47 | 0,0 | 15,5 |
| B10 | 84 | 80,1 | 8,52 | 8,2 | 10,1 |
| J15 | 90 | 92,4 | 18,11 | 17,5 | -7,9 |
| I15 | 92 | 92,1 | 17,00 | 18,6 | -6,8 |
| J11 | 95 | 97,8 | 17,38 | 6,0 | -8,3 |
| H11 | 98 | 97,4 | 15,08 | 6,9 | -5,7 |

**Nhà hát Sóng Đêm** (công thức `concert-2`)

| Ghế | Điểm | Điểm bỏ phần che khuất | Khoảng cách (m) | Lệch trục (độ) | Ngước (+) hoặc cúi (-) (độ) |
|---|---|---|---|---|---|
| Tầng 2 F119 | 58 | 46,9 | 38,34 | 52,8 | -8,9 |
| Tầng 1 D98 | 64 | 55,1 | 28,52 | 64,3 | -1,5 |
| Tầng 1 A3 | 68 | 59,7 | 25,92 | 60,8 | 0,7 |
| Tầng 1 G33 | 74 | 67,6 | 32,26 | 24,1 | -3,2 |
| Tầng 1 C53 | 80 | 74,5 | 28,76 | 11,5 | -0,8 |
| Tầng 1 A38 | 83 | 78,3 | 26,99 | 5,7 | 0,6 |
| Sàn A6 | 90 | 87,8 | 9,91 | 44,6 | 7,5 |
| Sàn A14 | 99 | 98,6 | 7,18 | 7,3 | 10,4 |
