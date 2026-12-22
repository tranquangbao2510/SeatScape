# Tiến độ

**Task hiện tại:** T1 đã đạt nghiệm thu.

**Task kế tiếp:** T2. Chọn ghế và xem góc nhìn.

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
