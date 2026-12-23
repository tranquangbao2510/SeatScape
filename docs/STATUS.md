# Tiến độ

**Task hiện tại:** T3 đã đạt nghiệm thu.

**Task kế tiếp:** T4. Khán phòng concert.

## T3. Chấm điểm ghế, 23/12/2026

| Điều kiện nghiệm thu | Bằng chứng |
|---|---|
| Test bằng các ca tính tay | Test với các hình có góc 45°, 90°, năm giá trị C-value tính tay, và ghế B8 trong phòng thật cộng tay ra 77 điểm. Ngoài ra một đoạn Python viết riêng, tính bằng phân số, cho 80 ghế nửa trái và giữa phòng, khớp cả 80 |
| Hai ghế đối xứng có điểm bằng nhau | Test mọi cặp ghế trái, phải trong phòng 14 và 15 ghế mỗi hàng |
| Hàng đầu xử lý đúng | Hàng đầu của mỗi khu không có C-value và được 100 điểm che khuất |
| Điểm luôn từ 0 đến 100 | Test các vị trí vô lý như cách 5 km hay cao 300 m, và ràng buộc CHECK trong database |

Phòng hiện tại: thấp nhất 66 điểm (A1, A15), cao nhất 83 điểm (ghế số 8 ở các hàng từ G đến J).

Test: 44 test backend, 30 test giao diện, 8 test trên trình duyệt, chạy qua trên máy Windows với backend thật.

**Rà soát chéo:** Gemini soi cả hai phần. ChatGPT hết lượt nên lần này không tham gia.
- Giao diện, đã sửa: bảng điểm bị các nút đè trên điện thoại, chú thích khó đọc khi nằm trên ghế sáng màu, màu mức thấp quá tối, câu chữ sai khi số đo bằng 0, trình đọc màn hình đọc dính số ghế với điểm.
- Backend, đã sửa: ghế B6 và B10 lệch 1 điểm cỡ màn hình do sai số `double`, API báo tên công thức đang chạy thay vì công thức đã chấm số điểm đang lưu, thiếu test ghế bên trái.

**Biết trước, chưa xử lý:**
- Điểm ứng với từng mốc và trọng số chưa được kiểm chứng với người xem thật.
- Phòng mẫu có bậc thấp nên phần lớn hàng ghế không đạt mốc che khuất của UNIC. Xem `docs/DECISIONS.md`.
- C-value lấy hàng liền trước trong cùng khu và giả định hàng thẳng. T4 có hàng cong và nhiều khu nên phải xem lại.
- Nạp nhiều file phòng chưa nằm trong một giao dịch: file sau lỗi ở database thì file trước đã được ghi. Sửa ở T6, khi suất chiếu bắt đầu giữ khoá ngoại tới ghế.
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

**Chưa đo:** FPS với 2.000 ghế trên máy thật và điện thoại, sẽ đo ở T4.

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
- Hai khu ghế trong cùng phòng đều được căn giữa nên sẽ chồng lên nhau. Thêm vị trí cho từng khu ở T4.
- Xoá một hàng rồi thêm lại thì ghế của hàng đó có id mới, mã ghế vẫn như cũ.
- Chưa đo FPS trên máy thật, sẽ đo ở T4.

## T0. Dựng khung dự án, 22/12/2026

| Điều kiện nghiệm thu | Bằng chứng |
|---|---|
| Làm theo README là chạy được | Chạy trên Windows (JDK 25, Node 24, PostgreSQL 17.11) và trên Linux với JDK 21. Chưa thử trên máy Windows vừa cài mới |
| Frontend gọi được API kiểm tra | Test Playwright mở trang thật và thấy "Backend và database đang chạy", chạy qua ở cả hai máy |
| Không có bí mật trong repo | `.env` nằm trong `.gitignore`; trong repo chỉ có `.env.example` với mật khẩu giả |

Test: 2 test backend, 4 test giao diện, 1 test trên trình duyệt. Codex đã rà soát, các góp ý đúng đã sửa.

**Đã xử lý:** bản đầu của `scripts/db.mjs` mở một cửa sổ đen cho database, đóng cửa sổ đó thì database tắt theo. Bản hiện tại chạy ẩn. Đã thử trên Windows: không còn cửa sổ, và đóng terminal đã gõ lệnh thì database vẫn chạy.
