# Bảng số liệu: gợi ý ghế so với chọn ngẫu nhiên và chọn rẻ nhất

File này do `SeatAdvisorEvaluation` ghi ra, đừng sửa tay. Cách đo, nhận xét và giới hạn: [danh-gia-goi-y.md](danh-gia-goi-y.md). Dữ liệu thô: [danh-gia-goi-y.csv.gz](danh-gia-goi-y.csv.gz).

Seed 20261224, 300 phòng giả lập, 8100 tình huống.

## 0. Số tình huống không có nhóm ghế nào thoả điều kiện

Các tình huống này bị bỏ ở mọi cách chọn.

| Nơi diễn | Phải ngồi liền | Được ngồi tách | Có nêu ý thích |
|---|---|---|---|
| Rạp Sao Đêm | 323/1200 | 0/900 | 84/600 |
| Nhà hát Sóng Đêm | 133/1200 | 0/900 | 0/600 |
| Sân Bến Gió | 172/1200 | 0/900 | 6/600 |

## 1. Phải ngồi liền nhau, không nêu ý thích

### Rạp Sao Đêm (877 tình huống)

| Cách chọn | Giá mỗi vé (nghìn) | Điểm trung bình | Điểm ghế kém nhất | Góc nhìn màn hình (độ) | Lệch trục (độ) | Ngước hoặc cúi (độ) | Ghế thấy rõ (%) |
|---|---|---|---|---|---|---|---|
| App: hợp ý nhất | 98 | 96,5 | 96,1 | 43,5 | 6,0 | 6,0 | 37 |
| App: đáng tiền nhất | 91 | 96,0 | 95,6 | 41,5 | 6,2 | 7,0 | 12 |
| App: rẻ nhất | 90 | 95,7 | 95,3 | 41,6 | 6,5 | 7,1 | 10 |
| Ngẫu nhiên | 93 | 88,3 | 87,9 | 53,5 | 15,8 | 7,1 | 73 |
| Rẻ nhất, bốc thăm | 90 | 87,1 | 86,7 | 54,6 | 16,9 | 7,6 | 70 |
| Ngẫu nhiên, cùng giá với hợp ý nhất | 98 | 89,8 | 89,3 | 52,1 | 15,0 | 6,2 | 78 |

### Nhà hát Sóng Đêm (1067 tình huống)

| Cách chọn | Giá mỗi vé (nghìn) | Điểm trung bình | Điểm ghế kém nhất | Khoảng cách (m) | Lệch trục (độ) | Ngước hoặc cúi (độ) | Ghế thấy rõ (%) |
|---|---|---|---|---|---|---|---|
| App: hợp ý nhất | 958 | 82,1 | 81,9 | 24,9 | 12,6 | 5,1 | 99 |
| App: đáng tiền nhất | 763 | 78,9 | 78,7 | 28,5 | 10,2 | 6,9 | 100 |
| App: rẻ nhất | 455 | 73,2 | 73,0 | 34,7 | 9,4 | 6,4 | 100 |
| Ngẫu nhiên | 607 | 66,6 | 66,3 | 33,5 | 38,0 | 6,0 | 95 |
| Rẻ nhất, bốc thăm | 455 | 63,9 | 63,6 | 36,3 | 39,9 | 7,7 | 100 |
| Ngẫu nhiên, cùng giá với hợp ý nhất | 958 | 71,0 | 70,6 | 27,2 | 37,5 | 5,4 | 81 |

### Sân Bến Gió (1028 tình huống)

| Cách chọn | Giá mỗi vé (nghìn) | Điểm trung bình | Điểm ghế kém nhất | Khoảng cách (m) | Lệch trục (độ) | Ngước hoặc cúi (độ) | Ghế thấy rõ (%) |
|---|---|---|---|---|---|---|---|
| App: hợp ý nhất | 909 | 86,3 | 85,5 | 17,7 | 12,5 | 6,6 | 73 |
| App: đáng tiền nhất | 719 | 84,4 | 83,7 | 20,8 | 10,7 | 4,8 | 75 |
| App: rẻ nhất | 510 | 76,0 | 74,6 | 26,0 | 7,6 | 3,5 | 39 |
| Ngẫu nhiên | 662 | 69,5 | 69,3 | 29,0 | 16,0 | 2,9 | 40 |
| Rẻ nhất, bốc thăm | 510 | 64,9 | 64,7 | 28,5 | 12,4 | 3,2 | 5 |
| Ngẫu nhiên, cùng giá với hợp ý nhất | 909 | 74,6 | 74,2 | 21,0 | 18,6 | 5,1 | 15 |

## 2. Đối đầu từng tình huống, theo điểm trung bình của nhóm

Tính trên các tình huống ở mục 1. Hơn hay kém dưới 0,05 điểm tính là bằng.

| Nơi diễn | So | Hơn | Bằng | Kém |
|---|---|---|---|---|
| Rạp Sao Đêm | App: hợp ý nhất với ngẫu nhiên | 84,9% | 15,1% | 0,0% |
| Rạp Sao Đêm | App: hợp ý nhất với rẻ nhất, bốc thăm | 86,2% | 13,8% | 0,0% |
| Rạp Sao Đêm | App: hợp ý nhất với ngẫu nhiên, cùng giá với hợp ý nhất | 78,9% | 21,1% | 0,0% |
| Rạp Sao Đêm | App: đáng tiền nhất với ngẫu nhiên | 80,8% | 14,7% | 4,4% |
| Rạp Sao Đêm | App: rẻ nhất với rẻ nhất, bốc thăm | 82,6% | 17,4% | 0,0% |
| Nhà hát Sóng Đêm | App: hợp ý nhất với ngẫu nhiên | 96,8% | 3,0% | 0,2% |
| Nhà hát Sóng Đêm | App: hợp ý nhất với rẻ nhất, bốc thăm | 97,6% | 2,2% | 0,2% |
| Nhà hát Sóng Đêm | App: hợp ý nhất với ngẫu nhiên, cùng giá với hợp ý nhất | 94,0% | 5,9% | 0,1% |
| Nhà hát Sóng Đêm | App: đáng tiền nhất với ngẫu nhiên | 89,6% | 3,2% | 7,2% |
| Nhà hát Sóng Đêm | App: rẻ nhất với rẻ nhất, bốc thăm | 95,7% | 4,1% | 0,2% |
| Sân Bến Gió | App: hợp ý nhất với ngẫu nhiên | 94,4% | 5,6% | 0,0% |
| Sân Bến Gió | App: hợp ý nhất với rẻ nhất, bốc thăm | 95,1% | 4,9% | 0,0% |
| Sân Bến Gió | App: hợp ý nhất với ngẫu nhiên, cùng giá với hợp ý nhất | 90,1% | 9,9% | 0,0% |
| Sân Bến Gió | App: đáng tiền nhất với ngẫu nhiên | 91,6% | 5,8% | 2,5% |
| Sân Bến Gió | App: rẻ nhất với rẻ nhất, bốc thăm | 89,1% | 10,9% | 0,0% |

## 3. Theo ngân sách

Mỗi ô: điểm trung bình, trong ngoặc là giá mỗi vé (nghìn).

| Nơi diễn | Trường hợp | App: hợp ý nhất | App: đáng tiền nhất | Ngẫu nhiên | Rẻ nhất, bốc thăm |
|---|---|---|---|---|---|
| Rạp Sao Đêm | Không giới hạn | 98,1 (112) | 96,6 (94) | 90,5 (99) | 86,9 (91) |
| Rạp Sao Đêm | Vừa phải | 95,7 (90) | 95,7 (90) | 87,4 (90) | 87,3 (90) |
| Rạp Sao Đêm | Chỉ đủ ghế rẻ nhất | 95,7 (90) | 95,7 (90) | 87,1 (90) | 87,2 (90) |
| Nhà hát Sóng Đêm | Không giới hạn | 92,1 (1573) | 89,9 (1365) | 68,1 (731) | 64,2 (458) |
| Nhà hát Sóng Đêm | Vừa phải | 80,9 (841) | 73,6 (468) | 67,3 (638) | 63,7 (458) |
| Nhà hát Sóng Đêm | Chỉ đủ ghế rẻ nhất | 73,2 (450) | 73,2 (450) | 64,4 (450) | 63,6 (450) |
| Sân Bến Gió | Không giới hạn | 92,8 (1323) | 89,7 (892) | 72,8 (784) | 64,9 (514) |
| Sân Bến Gió | Vừa phải | 89,0 (872) | 86,6 (749) | 70,7 (690) | 65,1 (514) |
| Sân Bến Gió | Chỉ đủ ghế rẻ nhất | 76,2 (500) | 76,2 (500) | 64,7 (500) | 64,9 (500) |

## 4. Theo mức kín chỗ

Mỗi ô: điểm trung bình, trong ngoặc là giá mỗi vé (nghìn).

| Nơi diễn | Trường hợp | App: hợp ý nhất | App: đáng tiền nhất | Ngẫu nhiên | Rẻ nhất, bốc thăm |
|---|---|---|---|---|---|
| Rạp Sao Đêm | 10% đã bán | 97,8 (98) | 97,2 (90) | 89,2 (93) | 88,1 (90) |
| Rạp Sao Đêm | 30% đã bán | 97,2 (98) | 96,7 (91) | 89,0 (93) | 87,6 (90) |
| Rạp Sao Đêm | 50% đã bán | 96,4 (98) | 95,9 (91) | 88,2 (94) | 86,3 (90) |
| Rạp Sao Đêm | 70% đã bán | 94,6 (97) | 94,1 (92) | 87,5 (92) | 86,3 (90) |
| Rạp Sao Đêm | 90% đã bán | 95,4 (98) | 94,9 (93) | 86,1 (94) | 86,4 (91) |
| Nhà hát Sóng Đêm | 10% đã bán | 85,6 (1033) | 82,7 (880) | 68,2 (617) | 64,8 (450) |
| Nhà hát Sóng Đêm | 30% đã bán | 84,2 (1002) | 81,0 (815) | 67,6 (627) | 64,7 (450) |
| Nhà hát Sóng Đêm | 50% đã bán | 82,2 (940) | 78,4 (720) | 66,7 (604) | 63,6 (450) |
| Nhà hát Sóng Đêm | 70% đã bán | 77,5 (871) | 74,5 (669) | 63,8 (576) | 62,3 (467) |
| Nhà hát Sóng Đêm | 90% đã bán | 79,7 (919) | 76,6 (689) | 66,9 (615) | 63,8 (464) |
| Sân Bến Gió | 10% đã bán | 89,9 (964) | 87,9 (733) | 69,8 (666) | 65,0 (500) |
| Sân Bến Gió | 30% đã bán | 88,6 (937) | 86,8 (738) | 69,9 (676) | 64,7 (500) |
| Sân Bến Gió | 50% đã bán | 85,2 (902) | 83,0 (713) | 68,9 (636) | 64,3 (501) |
| Sân Bến Gió | 70% đã bán | 82,3 (834) | 80,9 (698) | 68,9 (651) | 65,6 (537) |
| Sân Bến Gió | 90% đã bán | 82,6 (881) | 80,7 (702) | 70,5 (703) | 65,6 (521) |

## 5. Theo kiểu bán trước

Mỗi ô: điểm trung bình, trong ngoặc là giá mỗi vé (nghìn).

| Nơi diễn | Trường hợp | App: hợp ý nhất | App: đáng tiền nhất | Ngẫu nhiên | Rẻ nhất, bốc thăm |
|---|---|---|---|---|---|
| Rạp Sao Đêm | Bán rải đều | 96,9 (98) | 96,4 (92) | 88,9 (93) | 87,8 (90) |
| Rạp Sao Đêm | Giữa phòng bán trước | 96,1 (97) | 95,6 (91) | 87,7 (93) | 86,3 (90) |
| Nhà hát Sóng Đêm | Bán rải đều | 83,5 (985) | 80,6 (821) | 68,9 (652) | 65,2 (461) |
| Nhà hát Sóng Đêm | Giữa phòng bán trước | 80,8 (931) | 77,3 (707) | 64,4 (563) | 62,5 (450) |
| Sân Bến Gió | Bán rải đều | 87,3 (929) | 85,3 (724) | 70,0 (677) | 65,0 (506) |
| Sân Bến Gió | Giữa phòng bán trước | 85,2 (889) | 83,5 (715) | 69,0 (648) | 64,9 (513) |

## 6. Theo số người

Mỗi ô: điểm trung bình, trong ngoặc là giá mỗi vé (nghìn).

| Nơi diễn | Trường hợp | App: hợp ý nhất | App: đáng tiền nhất | Ngẫu nhiên | Rẻ nhất, bốc thăm |
|---|---|---|---|---|---|
| Rạp Sao Đêm | 1 người | 97,9 (98) | 97,3 (90) | 88,0 (93) | 86,2 (90) |
| Rạp Sao Đêm | 2 người | 97,0 (98) | 96,4 (91) | 87,3 (93) | 86,8 (90) |
| Rạp Sao Đêm | 4 người | 94,6 (97) | 94,2 (92) | 88,8 (94) | 86,8 (90) |
| Rạp Sao Đêm | 6 người | 95,9 (98) | 95,5 (93) | 91,0 (94) | 91,5 (91) |
| Nhà hát Sóng Đêm | 1 người | 85,3 (1030) | 82,3 (867) | 67,9 (632) | 64,9 (450) |
| Nhà hát Sóng Đêm | 2 người | 82,9 (982) | 79,9 (792) | 67,0 (615) | 63,8 (455) |
| Nhà hát Sóng Đêm | 4 người | 81,1 (922) | 77,5 (707) | 65,8 (580) | 63,7 (450) |
| Nhà hát Sóng Đêm | 6 người | 78,0 (870) | 74,8 (648) | 65,3 (593) | 62,9 (467) |
| Sân Bến Gió | 1 người | 91,1 (949) | 87,4 (655) | 70,3 (685) | 64,8 (500) |
| Sân Bến Gió | 2 người | 86,4 (926) | 85,3 (757) | 69,3 (651) | 65,0 (508) |
| Sân Bến Gió | 4 người | 83,5 (880) | 82,4 (742) | 69,1 (649) | 65,0 (512) |
| Sân Bến Gió | 6 người | 82,0 (861) | 80,9 (735) | 69,1 (660) | 64,9 (524) |

## 7. Được ngồi tách, không nêu ý thích

### Rạp Sao Đêm (900 tình huống)

| Cách chọn | Giá mỗi vé (nghìn) | Điểm trung bình | Điểm ghế kém nhất | Nhóm ngồi liền (%) | Hai người xa nhau nhất (m) |
|---|---|---|---|---|---|
| App: hợp ý nhất | 98 | 95,7 | 94,5 | 64 | 3,0 |
| App: đáng tiền nhất | 92 | 95,1 | 93,9 | 64 | 3,4 |
| App: rẻ nhất | 90 | 94,3 | 92,9 | 63 | 3,6 |
| Ngẫu nhiên | 96 | 88,9 | 81,6 | 0 | 9,7 |
| Rẻ nhất, bốc thăm | 90 | 86,9 | 79,9 | 0 | 10,2 |

### Nhà hát Sóng Đêm (900 tình huống)

| Cách chọn | Giá mỗi vé (nghìn) | Điểm trung bình | Điểm ghế kém nhất | Nhóm ngồi liền (%) | Hai người xa nhau nhất (m) |
|---|---|---|---|---|---|
| App: hợp ý nhất | 927 | 80,6 | 80,0 | 85 | 3,0 |
| App: đáng tiền nhất | 692 | 77,1 | 76,8 | 85 | 4,0 |
| App: rẻ nhất | 450 | 72,7 | 72,4 | 84 | 4,4 |
| Ngẫu nhiên | 689 | 68,2 | 62,0 | 0 | 39,6 |
| Rẻ nhất, bốc thăm | 450 | 64,8 | 59,4 | 0 | 43,3 |

### Sân Bến Gió (900 tình huống)

| Cách chọn | Giá mỗi vé (nghìn) | Điểm trung bình | Điểm ghế kém nhất | Nhóm ngồi liền (%) | Hai người xa nhau nhất (m) |
|---|---|---|---|---|---|
| App: hợp ý nhất | 892 | 83,5 | 81,8 | 81 | 2,9 |
| App: đáng tiền nhất | 736 | 82,0 | 80,4 | 81 | 2,9 |
| App: rẻ nhất | 500 | 73,0 | 70,5 | 75 | 4,1 |
| Ngẫu nhiên | 684 | 69,9 | 64,9 | 0 | 20,0 |
| Rẻ nhất, bốc thăm | 500 | 64,9 | 61,7 | 1 | 12,1 |

### Đưa nhóm ngồi tách dù vẫn còn nhóm ngồi liền

Chỉ xét lựa chọn "hợp ý nhất", ở các tình huống mà vẫn có nhóm ngồi liền đủ tiền mua. Bảng này thêm vào sau khi xem kết quả lần đầu.

| Nơi diễn | Còn nhóm ngồi liền | App vẫn đưa nhóm tách | Điểm được thêm nhờ tách |
|---|---|---|---|
| Rạp Sao Đêm | 577 | 0 (0%) | 0,0 |
| Nhà hát Sóng Đêm | 767 | 0 (0%) | 0,0 |
| Sân Bến Gió | 728 | 0 (0%) | 0,0 |

## 8. Có nêu ý thích

2 người, ngồi liền, không giới hạn ngân sách. Số đo là đúng thứ người dùng nêu, chưa đổi ra điểm.

| Nơi diễn | Ý thích | Số đo | App, có nêu ý thích | App, không nêu ý thích | Ngẫu nhiên | Rẻ nhất, bốc thăm |
|---|---|---|---|---|---|---|
| Rạp Sao Đêm | Ngồi gần | Khoảng cách (m) | 9,2 | 13,7 | 12,8 | 12,4 |
| Rạp Sao Đêm | Ngồi khoảng giữa | Cách mức giữa phòng (m) | 0,3 | 1,1 | 2,6 | 3,4 |
| Rạp Sao Đêm | Ngồi xa | Khoảng cách (m) | 17,2 | 13,7 | 12,7 | 11,8 |
| Rạp Sao Đêm | Gần trục giữa | Lệch trục (độ) | 3,9 | 4,4 | 16,8 | 18,5 |
| Rạp Sao Đêm | Ít bị che | Ghế thấy rõ (%) | 98 | 94 | 81 | 71 |
| Rạp Sao Đêm | Đỡ mỏi cổ | Phải ngước (độ) | 0,0 | 0,0 | 2,9 | 4,7 |
| Rạp Sao Đêm | Đỡ mỏi cổ | Ngước hoặc cúi (độ) | 3,6 | 3,6 | 5,8 | 7,2 |
| Rạp Sao Đêm | Đỡ mỏi cổ | Điểm trung bình | 98,5 | 98,5 | 90,2 | 87,4 |
| Nhà hát Sóng Đêm | Ngồi gần | Khoảng cách (m) | 9,8 | 11,3 | 30,4 | 36,4 |
| Nhà hát Sóng Đêm | Ngồi khoảng giữa | Cách mức giữa phòng (m) | 0,4 | 19,7 | 5,7 | 5,5 |
| Nhà hát Sóng Đêm | Ngồi xa | Khoảng cách (m) | 38,8 | 11,3 | 29,9 | 36,1 |
| Nhà hát Sóng Đêm | Gần trục giữa | Lệch trục (độ) | 10,4 | 16,0 | 39,9 | 35,4 |
| Nhà hát Sóng Đêm | Ít bị che | Ghế thấy rõ (%) | 100 | 95 | 79 | 100 |
| Nhà hát Sóng Đêm | Đỡ mỏi cổ | Phải ngước (độ) | 0,2 | 8,2 | 1,3 | 0,0 |
| Nhà hát Sóng Đêm | Đỡ mỏi cổ | Ngước hoặc cúi (độ) | 0,6 | 8,4 | 4,7 | 7,6 |
| Nhà hát Sóng Đêm | Đỡ mỏi cổ | Điểm trung bình | 81,2 | 93,4 | 70,1 | 64,3 |
| Sân Bến Gió | Ngồi gần | Khoảng cách (m) | 9,5 | 10,2 | 27,1 | 28,3 |
| Sân Bến Gió | Ngồi khoảng giữa | Cách mức giữa phòng (m) | 2,1 | 17,8 | 9,0 | 1,8 |
| Sân Bến Gió | Ngồi xa | Khoảng cách (m) | 38,7 | 10,2 | 29,4 | 28,7 |
| Sân Bến Gió | Gần trục giữa | Lệch trục (độ) | 12,9 | 16,3 | 19,7 | 12,3 |
| Sân Bến Gió | Ít bị che | Ghế thấy rõ (%) | 99 | 87 | 45 | 6 |
| Sân Bến Gió | Đỡ mỏi cổ | Phải ngước (độ) | 5,6 | 10,5 | 2,7 | 3,1 |
| Sân Bến Gió | Đỡ mỏi cổ | Ngước hoặc cúi (độ) | 5,6 | 10,5 | 3,0 | 3,2 |
| Sân Bến Gió | Đỡ mỏi cổ | Điểm trung bình | 89,8 | 93,5 | 71,8 | 65,0 |

## 9. Đo lại với seed khác

Điểm trung bình ở mục 1.

| Nơi diễn | Seed | App: hợp ý nhất | Ngẫu nhiên | Rẻ nhất, bốc thăm |
|---|---|---|---|---|
| Rạp Sao Đêm | 20261224 | 96,5 | 88,3 | 87,1 |
| Rạp Sao Đêm | 3 | 96,5 | 88,5 | 86,8 |
| Rạp Sao Đêm | 4 | 96,6 | 88,2 | 87,5 |
| Nhà hát Sóng Đêm | 20261224 | 82,1 | 66,6 | 63,9 |
| Nhà hát Sóng Đêm | 3 | 82,2 | 66,1 | 64,2 |
| Nhà hát Sóng Đêm | 4 | 81,9 | 66,8 | 64,2 |
| Sân Bến Gió | 20261224 | 86,3 | 69,5 | 64,9 |
| Sân Bến Gió | 3 | 86,4 | 69,4 | 65,2 |
| Sân Bến Gió | 4 | 85,9 | 69,2 | 64,8 |
