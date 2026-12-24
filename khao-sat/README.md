# Khảo sát người dùng

Trả lời hai câu: điểm ghế của app có khớp với ý người thật không, và chọn ghế ở 3D nhanh hay chậm hơn 2D. **Hiện mới là bản soạn sẵn, chưa hỏi ai và chưa có kết quả nào.**

| File | Dùng làm gì |
|---|---|
| [ke-hoach.md](ke-hoach.md) | Cách chọn ghế, cỡ mẫu, cách phân tích và giới hạn, chốt trước khi có dữ liệu |
| [cau-hoi-google-forms.md](cau-hoi-google-forms.md) | Lời mở đầu và toàn bộ câu hỏi để chép vào Google Forms |
| `anh/` | 37 ảnh ghép, mỗi câu một ảnh, tên file là mã câu |
| [do-thoi-gian.md](do-thoi-gian.md) | Hướng dẫn đo thời gian 3D so với 2D |
| `phieu-do-thoi-gian.csv` | Phiếu ghi thời gian cho 24 người, đã chia nhóm sẵn |
| `bo-cau-hoi.json` | Câu nào so ghế nào, kèm điểm của ghế lúc chọn. Script phân tích đọc file này |

## Khi có dữ liệu

Tải câu trả lời từ Google Forms dạng CSV, để vào `khao-sat/du-lieu/ghe.csv`. Phiếu đo thời gian thì để vào `khao-sat/du-lieu/thoi-gian.csv`. Thư mục `du-lieu` không được đưa lên GitHub. Đứng ở thư mục gốc `D:\seatscape`:

```powershell
node khao-sat/phan-tich-ghe.mjs khao-sat/du-lieu/ghe.csv
node khao-sat/phan-tich-thoi-gian.mjs khao-sat/du-lieu/thoi-gian.csv
```

Báo cáo in ra màn hình dạng Markdown. Không cần cài thêm gì ngoài Node.

## Thử script bằng dữ liệu giả

```powershell
node --test khao-sat/phan-tich.test.mjs
node khao-sat/tao-du-lieu-gia.mjs
```

Lệnh thứ hai ghi hai file tên bắt đầu bằng `GIA` vào thư mục tạm của máy. Báo cáo từ các file này luôn mở đầu bằng cảnh báo dữ liệu giả.

## Đổi ghế hoặc chụp lại ảnh

Chỉ làm khi **chưa** thu câu trả lời nào, và bắt buộc làm nếu sơ đồ ghế hay công thức điểm thay đổi. App phải đang chạy và đã chạy `npm ci` trong `frontend`:

```powershell
node khao-sat/chon-ghe.mjs
node khao-sat/chup-anh.mjs
```

Sau đó sửa lại phụ lục trong `ke-hoach.md` cho khớp. Nếu chỉ sửa màu hay hình trong cảnh 3D thì chạy riêng lệnh thứ hai.
