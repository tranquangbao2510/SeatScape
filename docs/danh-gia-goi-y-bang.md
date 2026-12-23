# Bảng số liệu: gợi ý ghế so với chọn ngẫu nhiên và chọn rẻ nhất

File này do `SeatAdvisorEvaluation` ghi ra, đừng sửa tay. Cách đo, nhận xét và giới hạn: [danh-gia-goi-y.md](danh-gia-goi-y.md). Dữ liệu thô: [danh-gia-goi-y.csv.gz](danh-gia-goi-y.csv.gz).

Seed 2026, 300 phòng giả lập, 8100 tình huống.

## 0. Số tình huống không có nhóm ghế nào thoả điều kiện

Các tình huống này bị bỏ ở mọi cách chọn.

| Nơi diễn | Phải ngồi liền | Được ngồi tách | Có nêu ý thích |
|---|---|---|---|
| Rạp Sao Đêm | 332/1200 | 0/900 | 84/600 |
| Nhà hát Sóng Đêm | 141/1200 | 0/900 | 0/600 |
| Sân Bến Gió | 181/1200 | 0/900 | 6/600 |

## 1. Phải ngồi liền nhau, không nêu ý thích

### Rạp Sao Đêm (868 tình huống)

| Cách chọn | Giá mỗi vé (nghìn) | Điểm trung bình | Điểm ghế kém nhất | Góc nhìn màn hình (độ) | Lệch trục (độ) | Ngước hoặc cúi (độ) | Ghế thấy rõ (%) |
|---|---|---|---|---|---|---|---|
| App: hợp ý nhất | 98 | 93,1 | 92,6 | 47,1 | 6,7 | 6,5 | 15 |
| App: đáng tiền nhất | 92 | 92,3 | 91,8 | 45,4 | 6,3 | 7,4 | 10 |
| App: rẻ nhất | 90 | 91,7 | 91,1 | 45,3 | 6,7 | 7,6 | 11 |
| Ngẫu nhiên | 93 | 83,9 | 83,4 | 57,0 | 17,7 | 7,9 | 62 |
| Rẻ nhất, bốc thăm | 90 | 82,5 | 82,0 | 58,3 | 18,5 | 8,5 | 64 |
| Ngẫu nhiên, cùng giá với hợp ý nhất | 98 | 85,7 | 85,2 | 56,1 | 17,2 | 6,7 | 63 |

### Nhà hát Sóng Đêm (1059 tình huống)

| Cách chọn | Giá mỗi vé (nghìn) | Điểm trung bình | Điểm ghế kém nhất | Khoảng cách (m) | Lệch trục (độ) | Ngước hoặc cúi (độ) | Ghế thấy rõ (%) |
|---|---|---|---|---|---|---|---|
| App: hợp ý nhất | 959 | 81,9 | 81,7 | 25,0 | 12,7 | 5,1 | 98 |
| App: đáng tiền nhất | 748 | 78,7 | 78,5 | 28,7 | 10,0 | 6,8 | 100 |
| App: rẻ nhất | 452 | 73,3 | 73,2 | 34,7 | 8,7 | 6,4 | 100 |
| Ngẫu nhiên | 610 | 66,1 | 65,8 | 33,6 | 39,5 | 6,0 | 95 |
| Rẻ nhất, bốc thăm | 452 | 63,8 | 63,6 | 36,3 | 39,6 | 7,7 | 100 |
| Ngẫu nhiên, cùng giá với hợp ý nhất | 959 | 70,8 | 70,4 | 27,2 | 37,1 | 5,4 | 79 |

### Sân Bến Gió (1019 tình huống)

| Cách chọn | Giá mỗi vé (nghìn) | Điểm trung bình | Điểm ghế kém nhất | Khoảng cách (m) | Lệch trục (độ) | Ngước hoặc cúi (độ) | Ghế thấy rõ (%) |
|---|---|---|---|---|---|---|---|
| App: hợp ý nhất | 915 | 86,0 | 85,2 | 17,6 | 12,6 | 6,6 | 72 |
| App: đáng tiền nhất | 723 | 84,1 | 83,4 | 20,7 | 10,7 | 4,9 | 75 |
| App: rẻ nhất | 510 | 74,5 | 73,1 | 26,1 | 8,0 | 3,5 | 35 |
| Ngẫu nhiên | 651 | 68,9 | 68,6 | 29,3 | 15,8 | 2,8 | 40 |
| Rẻ nhất, bốc thăm | 510 | 64,2 | 64,0 | 28,7 | 12,5 | 3,1 | 6 |
| Ngẫu nhiên, cùng giá với hợp ý nhất | 915 | 74,2 | 73,8 | 20,9 | 18,2 | 5,2 | 15 |

## 2. Đối đầu từng tình huống, theo điểm trung bình của nhóm

Tính trên các tình huống ở mục 1. Hơn hay kém dưới 0,05 điểm tính là bằng.

| Nơi diễn | So | Hơn | Bằng | Kém |
|---|---|---|---|---|
| Rạp Sao Đêm | App: hợp ý nhất với ngẫu nhiên | 84,6% | 15,4% | 0,0% |
| Rạp Sao Đêm | App: hợp ý nhất với rẻ nhất, bốc thăm | 86,9% | 13,1% | 0,0% |
| Rạp Sao Đêm | App: hợp ý nhất với ngẫu nhiên, cùng giá với hợp ý nhất | 81,5% | 18,5% | 0,0% |
| Rạp Sao Đêm | App: đáng tiền nhất với ngẫu nhiên | 81,7% | 15,2% | 3,1% |
| Rạp Sao Đêm | App: rẻ nhất với rẻ nhất, bốc thăm | 82,7% | 17,3% | 0,0% |
| Nhà hát Sóng Đêm | App: hợp ý nhất với ngẫu nhiên | 97,6% | 2,3% | 0,1% |
| Nhà hát Sóng Đêm | App: hợp ý nhất với rẻ nhất, bốc thăm | 98,9% | 1,1% | 0,0% |
| Nhà hát Sóng Đêm | App: hợp ý nhất với ngẫu nhiên, cùng giá với hợp ý nhất | 95,1% | 4,9% | 0,0% |
| Nhà hát Sóng Đêm | App: đáng tiền nhất với ngẫu nhiên | 90,6% | 2,5% | 7,0% |
| Nhà hát Sóng Đêm | App: rẻ nhất với rẻ nhất, bốc thăm | 97,4% | 2,6% | 0,0% |
| Sân Bến Gió | App: hợp ý nhất với ngẫu nhiên | 95,3% | 4,6% | 0,1% |
| Sân Bến Gió | App: hợp ý nhất với rẻ nhất, bốc thăm | 96,1% | 3,9% | 0,0% |
| Sân Bến Gió | App: hợp ý nhất với ngẫu nhiên, cùng giá với hợp ý nhất | 91,0% | 9,0% | 0,0% |
| Sân Bến Gió | App: đáng tiền nhất với ngẫu nhiên | 93,2% | 4,6% | 2,2% |
| Sân Bến Gió | App: rẻ nhất với rẻ nhất, bốc thăm | 89,9% | 9,8% | 0,3% |

## 3. Theo ngân sách

Mỗi ô: điểm trung bình, trong ngoặc là giá mỗi vé (nghìn).

| Nơi diễn | Trường hợp | App: hợp ý nhất | App: đáng tiền nhất | Ngẫu nhiên | Rẻ nhất, bốc thăm |
|---|---|---|---|---|---|
| Rạp Sao Đêm | Không giới hạn | 95,9 (114) | 93,5 (96) | 86,3 (99) | 82,6 (91) |
| Rạp Sao Đêm | Vừa phải | 91,7 (90) | 91,7 (90) | 82,7 (90) | 83,0 (90) |
| Rạp Sao Đêm | Chỉ đủ ghế rẻ nhất | 91,7 (90) | 91,7 (90) | 82,7 (90) | 81,9 (90) |
| Nhà hát Sóng Đêm | Không giới hạn | 91,6 (1585) | 89,4 (1337) | 67,6 (746) | 64,2 (455) |
| Nhà hát Sóng Đêm | Vừa phải | 80,8 (839) | 73,4 (455) | 67,1 (634) | 63,8 (451) |
| Nhà hát Sóng Đêm | Chỉ đủ ghế rẻ nhất | 73,3 (450) | 73,3 (450) | 63,7 (450) | 63,6 (450) |
| Sân Bến Gió | Không giới hạn | 92,9 (1336) | 89,7 (882) | 71,8 (754) | 64,5 (514) |
| Sân Bến Gió | Vừa phải | 89,3 (874) | 87,2 (769) | 70,3 (687) | 64,3 (514) |
| Sân Bến Gió | Chỉ đủ ghế rẻ nhất | 74,7 (500) | 74,7 (500) | 64,2 (500) | 63,7 (500) |

## 4. Theo mức kín chỗ

Mỗi ô: điểm trung bình, trong ngoặc là giá mỗi vé (nghìn).

| Nơi diễn | Trường hợp | App: hợp ý nhất | App: đáng tiền nhất | Ngẫu nhiên | Rẻ nhất, bốc thăm |
|---|---|---|---|---|---|
| Rạp Sao Đêm | 10% đã bán | 94,9 (98) | 94,0 (91) | 85,5 (93) | 84,1 (90) |
| Rạp Sao Đêm | 30% đã bán | 93,3 (98) | 92,4 (92) | 83,8 (92) | 82,3 (90) |
| Rạp Sao Đêm | 50% đã bán | 92,7 (98) | 91,8 (91) | 83,6 (92) | 81,4 (90) |
| Rạp Sao Đêm | 70% đã bán | 91,5 (98) | 90,9 (93) | 83,3 (94) | 81,9 (90) |
| Rạp Sao Đêm | 90% đã bán | 91,0 (98) | 90,5 (94) | 81,0 (94) | 82,0 (91) |
| Nhà hát Sóng Đêm | 10% đã bán | 85,5 (1033) | 82,6 (880) | 67,6 (649) | 65,2 (450) |
| Nhà hát Sóng Đêm | 30% đã bán | 84,0 (1006) | 80,7 (804) | 66,5 (619) | 64,5 (450) |
| Nhà hát Sóng Đêm | 50% đã bán | 81,5 (948) | 77,9 (696) | 65,8 (599) | 63,0 (450) |
| Nhà hát Sóng Đêm | 70% đã bán | 77,6 (875) | 74,8 (653) | 64,2 (566) | 62,5 (460) |
| Nhà hát Sóng Đêm | 90% đã bán | 79,6 (893) | 76,0 (649) | 66,6 (618) | 64,0 (450) |
| Sân Bến Gió | 10% đã bán | 89,5 (962) | 87,6 (733) | 69,2 (660) | 64,1 (500) |
| Sân Bến Gió | 30% đã bán | 87,9 (937) | 86,0 (734) | 69,2 (661) | 63,7 (500) |
| Sân Bến Gió | 50% đã bán | 84,9 (909) | 83,1 (729) | 67,9 (630) | 64,1 (503) |
| Sân Bến Gió | 70% đã bán | 82,8 (869) | 81,1 (703) | 69,2 (649) | 65,0 (537) |
| Sân Bến Gió | 90% đã bán | 81,8 (864) | 79,9 (703) | 69,0 (661) | 64,7 (519) |

## 5. Theo kiểu bán trước

Mỗi ô: điểm trung bình, trong ngoặc là giá mỗi vé (nghìn).

| Nơi diễn | Trường hợp | App: hợp ý nhất | App: đáng tiền nhất | Ngẫu nhiên | Rẻ nhất, bốc thăm |
|---|---|---|---|---|---|
| Rạp Sao Đêm | Bán rải đều | 93,6 (98) | 92,7 (92) | 84,4 (93) | 82,8 (90) |
| Rạp Sao Đêm | Giữa phòng bán trước | 92,6 (98) | 91,9 (92) | 83,5 (93) | 82,2 (90) |
| Nhà hát Sóng Đêm | Bán rải đều | 83,6 (994) | 80,4 (795) | 68,1 (632) | 65,5 (454) |
| Nhà hát Sóng Đêm | Giữa phòng bán trước | 80,4 (925) | 77,2 (703) | 64,2 (590) | 62,2 (450) |
| Sân Bến Gió | Bán rải đều | 87,3 (940) | 85,2 (726) | 69,6 (674) | 64,5 (508) |
| Sân Bến Gió | Giữa phòng bán trước | 84,7 (892) | 83,1 (721) | 68,2 (630) | 63,9 (512) |

## 6. Theo số người

Mỗi ô: điểm trung bình, trong ngoặc là giá mỗi vé (nghìn).

| Nơi diễn | Trường hợp | App: hợp ý nhất | App: đáng tiền nhất | Ngẫu nhiên | Rẻ nhất, bốc thăm |
|---|---|---|---|---|---|
| Rạp Sao Đêm | 1 người | 94,7 (98) | 93,8 (91) | 83,1 (94) | 82,5 (90) |
| Rạp Sao Đêm | 2 người | 93,3 (98) | 92,4 (92) | 83,6 (92) | 81,2 (90) |
| Rạp Sao Đêm | 4 người | 91,3 (98) | 90,5 (92) | 84,2 (93) | 82,4 (90) |
| Rạp Sao Đêm | 6 người | 91,7 (97) | 91,2 (93) | 86,4 (93) | 86,2 (90) |
| Nhà hát Sóng Đêm | 1 người | 85,4 (1033) | 82,2 (862) | 67,3 (619) | 64,6 (450) |
| Nhà hát Sóng Đêm | 2 người | 82,5 (968) | 79,4 (761) | 66,4 (617) | 63,8 (450) |
| Nhà hát Sóng Đêm | 4 người | 80,4 (932) | 77,1 (693) | 65,1 (586) | 63,5 (450) |
| Nhà hát Sóng Đêm | 6 người | 78,2 (874) | 74,9 (635) | 65,3 (615) | 63,2 (460) |
| Sân Bến Gió | 1 người | 90,3 (957) | 87,1 (677) | 69,0 (659) | 64,2 (500) |
| Sân Bến Gió | 2 người | 85,8 (917) | 84,6 (747) | 68,7 (646) | 64,2 (507) |
| Sân Bến Gió | 4 người | 83,8 (904) | 82,6 (748) | 69,3 (653) | 64,0 (513) |
| Sân Bến Gió | 6 người | 82,1 (864) | 80,9 (731) | 68,5 (647) | 64,5 (523) |

## 7. Được ngồi tách, không nêu ý thích

### Rạp Sao Đêm (900 tình huống)

| Cách chọn | Giá mỗi vé (nghìn) | Điểm trung bình | Điểm ghế kém nhất | Nhóm ngồi liền (%) | Hai người xa nhau nhất (m) |
|---|---|---|---|---|---|
| App: hợp ý nhất | 100 | 93,6 | 92,0 | 28 | 3,5 |
| App: đáng tiền nhất | 92 | 92,4 | 91,1 | 31 | 4,0 |
| App: rẻ nhất | 90 | 91,3 | 89,8 | 31 | 4,2 |
| Ngẫu nhiên | 96 | 84,5 | 75,7 | 1 | 9,7 |
| Rẻ nhất, bốc thăm | 90 | 82,1 | 74,2 | 1 | 10,0 |

### Nhà hát Sóng Đêm (900 tình huống)

| Cách chọn | Giá mỗi vé (nghìn) | Điểm trung bình | Điểm ghế kém nhất | Nhóm ngồi liền (%) | Hai người xa nhau nhất (m) |
|---|---|---|---|---|---|
| App: hợp ý nhất | 1019 | 83,2 | 81,7 | 42 | 3,8 |
| App: đáng tiền nhất | 708 | 79,1 | 78,6 | 39 | 5,4 |
| App: rẻ nhất | 450 | 74,3 | 74,0 | 34 | 6,4 |
| Ngẫu nhiên | 678 | 68,0 | 61,9 | 0 | 38,3 |
| Rẻ nhất, bốc thăm | 450 | 64,8 | 59,3 | 0 | 42,4 |

### Sân Bến Gió (900 tình huống)

| Cách chọn | Giá mỗi vé (nghìn) | Điểm trung bình | Điểm ghế kém nhất | Nhóm ngồi liền (%) | Hai người xa nhau nhất (m) |
|---|---|---|---|---|---|
| App: hợp ý nhất | 954 | 86,4 | 83,7 | 38 | 4,0 |
| App: đáng tiền nhất | 749 | 84,1 | 81,6 | 37 | 4,2 |
| App: rẻ nhất | 500 | 75,3 | 72,2 | 7 | 6,6 |
| Ngẫu nhiên | 681 | 69,5 | 64,5 | 0 | 19,7 |
| Rẻ nhất, bốc thăm | 500 | 64,0 | 61,0 | 0 | 12,1 |

### Đưa nhóm ngồi tách dù vẫn còn nhóm ngồi liền

Chỉ xét lựa chọn "hợp ý nhất", ở các tình huống mà vẫn có nhóm ngồi liền đủ tiền mua. Bảng này thêm vào sau khi xem kết quả lần đầu.

| Nơi diễn | Còn nhóm ngồi liền | App vẫn đưa nhóm tách | Điểm được thêm nhờ tách |
|---|---|---|---|
| Rạp Sao Đêm | 568 | 312 (55%) | 4,1 |
| Nhà hát Sóng Đêm | 759 | 382 (50%) | 6,3 |
| Sân Bến Gió | 719 | 377 (52%) | 7,7 |

## 8. Có nêu ý thích

2 người, ngồi liền, không giới hạn ngân sách. Số đo là đúng thứ người dùng nêu, chưa đổi ra điểm.

| Nơi diễn | Ý thích | Số đo | App, có nêu ý thích | App, không nêu ý thích | Ngẫu nhiên | Rẻ nhất, bốc thăm |
|---|---|---|---|---|---|---|
| Rạp Sao Đêm | Ngồi gần | Khoảng cách (m) | 8,5 | 12,6 | 11,8 | 10,5 |
| Rạp Sao Đêm | Ngồi khoảng giữa | Cách mức giữa phòng (m) | 0,3 | 1,2 | 2,4 | 3,1 |
| Rạp Sao Đêm | Ngồi xa | Khoảng cách (m) | 15,9 | 12,6 | 11,5 | 11,2 |
| Rạp Sao Đêm | Gần trục giữa | Lệch trục (độ) | 5,3 | 6,8 | 19,3 | 20,1 |
| Rạp Sao Đêm | Ít bị che | Ghế thấy rõ (%) | 78 | 20 | 63 | 58 |
| Rạp Sao Đêm | Đỡ mỏi cổ | Ngước hoặc cúi (độ) | 4,3 | 4,3 | 6,7 | 8,6 |
| Nhà hát Sóng Đêm | Ngồi gần | Khoảng cách (m) | 10,1 | 12,1 | 31,3 | 36,2 |
| Nhà hát Sóng Đêm | Ngồi khoảng giữa | Cách mức giữa phòng (m) | 0,3 | 19,0 | 6,1 | 5,7 |
| Nhà hát Sóng Đêm | Ngồi xa | Khoảng cách (m) | 38,8 | 12,1 | 30,8 | 36,2 |
| Nhà hát Sóng Đêm | Gần trục giữa | Lệch trục (độ) | 11,1 | 18,8 | 37,2 | 38,0 |
| Nhà hát Sóng Đêm | Ít bị che | Ghế thấy rõ (%) | 100 | 97 | 88 | 100 |
| Nhà hát Sóng Đêm | Đỡ mỏi cổ | Ngước hoặc cúi (độ) | 8,1 | 8,1 | 5,0 | 7,8 |
| Sân Bến Gió | Ngồi gần | Khoảng cách (m) | 10,1 | 10,8 | 28,8 | 28,7 |
| Sân Bến Gió | Ngồi khoảng giữa | Cách mức giữa phòng (m) | 2,3 | 17,5 | 8,4 | 2,2 |
| Sân Bến Gió | Ngồi xa | Khoảng cách (m) | 38,8 | 10,8 | 29,3 | 28,7 |
| Sân Bến Gió | Gần trục giữa | Lệch trục (độ) | 12,4 | 16,7 | 19,0 | 13,0 |
| Sân Bến Gió | Ít bị che | Ghế thấy rõ (%) | 99 | 88 | 51 | 7 |
| Sân Bến Gió | Đỡ mỏi cổ | Ngước hoặc cúi (độ) | 7,1 | 10,3 | 3,0 | 3,1 |

## 9. Đo lại với seed khác

Điểm trung bình ở mục 1.

| Nơi diễn | Seed | App: hợp ý nhất | Ngẫu nhiên | Rẻ nhất, bốc thăm |
|---|---|---|---|---|
| Rạp Sao Đêm | 2026 | 93,1 | 83,9 | 82,5 |
| Rạp Sao Đêm | 1 | 92,8 | 83,7 | 82,0 |
| Rạp Sao Đêm | 2 | 93,1 | 83,4 | 81,7 |
| Nhà hát Sóng Đêm | 2026 | 81,9 | 66,1 | 63,8 |
| Nhà hát Sóng Đêm | 1 | 81,9 | 66,4 | 63,9 |
| Nhà hát Sóng Đêm | 2 | 82,0 | 66,3 | 63,9 |
| Sân Bến Gió | 2026 | 86,0 | 68,9 | 64,2 |
| Sân Bến Gió | 1 | 86,2 | 68,8 | 64,4 |
| Sân Bến Gió | 2 | 85,9 | 69,1 | 64,4 |
