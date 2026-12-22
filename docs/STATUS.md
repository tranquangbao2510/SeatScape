# Tiến độ

**Task hiện tại:** T0 đã đạt nghiệm thu.

**Task kế tiếp:** T1. Phòng chiếu 3D.

## T0. Dựng khung dự án, 22/12/2026

| Điều kiện nghiệm thu | Bằng chứng |
|---|---|
| Làm theo README là chạy được | Chạy trên Windows (JDK 25, Node 24, PostgreSQL 17.11) và trên Linux với JDK 21. Chưa thử trên máy Windows vừa cài mới |
| Frontend gọi được API kiểm tra | Test Playwright mở trang thật và thấy "Backend và database đang chạy", chạy qua ở cả hai máy |
| Không có bí mật trong repo | `.env` nằm trong `.gitignore`; trong repo chỉ có `.env.example` với mật khẩu giả |

Test: 2 test backend, 4 test giao diện, 1 test trên trình duyệt. Codex đã rà soát, các góp ý đúng đã sửa.

**Đã xử lý:** bản đầu của `scripts/db.mjs` mở một cửa sổ đen cho database, đóng cửa sổ đó thì database tắt theo. Bản hiện tại chạy ẩn. Đã thử trên Windows: không còn cửa sổ, và đóng terminal đã gõ lệnh thì database vẫn chạy.
