# Quyết định kỹ thuật

## 22/12/2026, T0

**Phiên bản đã khoá**

| Phần | Phiên bản | Ghi chú |
|---|---|---|
| React, React DOM | 19.3.1 | Fiber 9.8.2 nhận React từ 19 tới dưới 19.4 |
| Three.js | 0.188.0 | |
| React Three Fiber, drei | 9.8.2, 10.7.9 | drei 10 đi với Fiber 9 |
| Vite, Vitest | 8.4.5, 5.1.2 | |
| TypeScript | 6.0.3 | Không dùng 7.x: typescript-eslint 8.77 chỉ hỗ trợ dưới 6.1 |
| Spring Boot | 4.2.1 | Cần Java 17 trở lên |
| Java | biên dịch cho 21 | Chạy được bằng JDK 21 hoặc 25 |
| PostgreSQL | 17 | Test dùng 17.12 |
| Flyway, driver PostgreSQL | theo Spring Boot | Không tự đặt phiên bản riêng |

**Không dùng Docker, không dùng Testcontainers (khác mục 4.3 của kế hoạch).** Máy phát triển chưa có Docker và WSL, nhưng đã có PostgreSQL 17. Database của dự án là một cụm PostgreSQL riêng trong `.pgdata`, cổng 5433. Test dùng `embedded-postgres`, cũng là PostgreSQL thật. Cái giá: mỗi máy phải cài PostgreSQL 17 và khai báo `PG_BIN`.

**Frontend gọi API qua proxy của Vite.** Trình duyệt chỉ thấy một địa chỉ nên không cần cấu hình CORS lúc phát triển. Khi triển khai (T10) cần làm điều tương tự ở máy chủ.

**Một file `.env` ở thư mục gốc** cho cả database, backend và frontend, để không phải khai báo một giá trị ở nhiều nơi.

**Dùng `JdbcClient`, chưa thêm JPA.** T0 chỉ có một câu truy vấn. Quyết định lại ở T1 khi có bảng thật.

## 22/12/2026, T1

**Giữ `JdbcClient`, không thêm JPA.** Các phần khó sắp tới (ghi hàng loạt ghế, khoá dòng khi giữ ghế) cần kiểm soát chính xác câu SQL. Cái giá: tự viết phần chuyển dòng dữ liệu thành đối tượng.

**Cấu hình phòng là file JSON trong `backend/src/main/resources/venues`.** Mỗi lần khởi động, backend sinh lại ghế và làm database khớp theo: ghế còn trong cấu hình giữ nguyên id, ghế thừa bị xoá. Từ T6, `session_seats` phải có khoá ngoại tới `seats` và không dùng `ON DELETE CASCADE`, để không xoá được ghế đã gắn với suất chiếu.

**Đường dẫn API là `/api/venues/{code}/layout`,** vì suất chiếu tới T6 mới có. Khi đó thêm `/api/sessions/{id}/layout` theo kế hoạch, dùng lại phần trả lời này. Bảng `venues` có thêm cột `code` (tên file) để làm địa chỉ ổn định.

**Cấu hình có thêm `eyeHeight` và `aisleWidth`** so với ví dụ ở mục 5.2. API trả thêm `tiers` (bậc sàn) để frontend không phải suy ngược từ vị trí ghế.

**Quy ước mã ghế:** hàng A gần màn hình nhất, ghế số 1 ở bên trái khi ngồi nhìn lên màn hình. `seats.y` là độ cao sàn, mắt người ngồi ở `y + eyeHeight`.

**Hình ghế tách khỏi vị trí ghế.** `SeatModel` trong `frontend/src/venue/scene/seatModel.ts` (tải ở `useSeatModel.ts`) chỉ gồm hình và chất liệu. Đổi hình ghế không đụng tới bộ sinh ghế hay API. Quy ước cho model ghi ngay trong file đó.

**Vỏ phòng do frontend tự tính** từ vùng ghế và màn hình, vì tường và đèn chỉ để trang trí, không ảnh hưởng chấm điểm hay đặt vé.

## 22/12/2026, model ghế

**Ghế dựng bằng script Blender (thư mục `models`), không nặn tay.** Muốn đổi thì sửa số rồi chạy lại, và Git thấy được đã sửa gì. Cái giá: khó làm các chi tiết tự do như vải nhăn.

(Đã thay ngày 24/12/2026, xem mục cuối.) **Tối đa 800 tam giác một ghế,** có test giữ giới hạn này. Bản hiện tại có 652, ghế khối cũ có 960. Phòng 2.000 ghế là hơn 1,3 triệu tam giác, vẫn hai lần vẽ cho toàn bộ ghế.

**Bóng ở khe kẽ được tính sẵn trong Blender và lưu vào màu của từng đỉnh,** nên lúc chạy web không tốn thêm phép tính hay ảnh nào. Cái giá: bóng này không đổi khi đèn trong phòng đổi.

**Vải và khung là hai phần riêng,** để T2 đổi màu ghế đang chọn mà chỉ đụng phần vải.

**Không tải được model thì dùng lại ghế khối,** vì hình ghế không đáng để làm hỏng việc đặt vé.

## 22/12/2026, T2

**Bấm vào ghế chỉ chọn ghế, muốn ngồi thử thì bấm nút "Xem từ C7".** Nếu bấm là bay ngay thì chọn bốn ghế cho cả nhóm phải bay đi bay về bốn lần. Cái giá: thêm một lần bấm để xem góc nhìn.

**Tối đa 8 ghế,** theo mục 5.4 của kế hoạch. Số này đang nằm ở `seatSelection.ts`. Từ T7, backend mới là nơi quyết định và giao diện phải lấy số từ đó.

**Một camera, hai chế độ** (`CameraRig.tsx`): đứng ngoài thì xoay quanh phòng, ngồi vào ghế thì đứng yên và chỉ quay đầu. Quay lại thì về đúng chỗ đứng trước đó, không về góc ban đầu.

**Mắt ở `(x, y + eyeHeight, z)` của ghế và nhìn vào tâm màn hình.** Góc nhìn của camera cố định cho mọi ghế (60 độ theo chiều dọc) để so sánh ghế này với ghế kia được. Màn hình điện thoại dựng dọc thì mở rộng để bề ngang đủ 50 độ. Đây là khung hình trên màn hình, không phải góc nhìn của mắt người.

**Bậc, tường và màn hình cũng nhận cú bấm rồi bỏ đi,** để không chọn trúng ghế bị khuất phía sau chúng.

**Ghế đang chọn vừa đổi màu vừa có nhãn mã ghế,** để không phải phân biệt chỉ bằng màu. Đổi màu bằng màu riêng của từng bản sao trong `InstancedMesh`, số lần vẽ không tăng.

**Máy bật giảm chuyển động thì chuyển cảnh ngay,** không bay.

## 23/12/2026, T3

**Mốc chấm điểm rạp phim** nằm trong `backend/src/main/resources/scoring/cinema.json`, bản `cinema-2`:

| Tiêu chí | Trọng số | Mốc và nguồn |
|---|---|---|
| Cỡ màn hình (góc nhìn ngang) | 35 | 30° theo SMPTE EG 18-1994, 36° thường được gắn với THX. UNIC: dưới 80° là thoải mái, không quá 90° |
| Độ lệch khỏi trục giữa | 30 | UNIC: tới 35° là tốt, tới 45° là chấp nhận được. SMPTE cũng lấy 45° làm giới hạn |
| Ngước hay cúi (tới tâm màn hình) | 15 | SMPTE: ngước tới tâm nên trong 15°. UNIC: hàng đầu dưới 25° |
| Che khuất (C-value) | 20 | UNIC mục 6.7: từ 200 mm là tốt, 150 đến 200 là chấp nhận được, 120 đến 150 là kém, dưới 120 là không đạt |

Nguồn: [SMPTE EG 18-1994](https://pub.smpte.org/doc/eg18/19940325-pub/eg0018-1994_withdrawn2003.pdf) (đã bị rút năm 2003, chỉ dùng để tham khảo), [UNIC Cinema Auditorium Design](https://unic-cinemas.org/fileadmin/CinemaAuditoriumDesign_v1.0.pdf). Số điểm gắn với từng mốc và các trọng số là do dự án tự chọn, chưa kiểm chứng với người xem thật.

**C-value theo UNIC, không theo mốc 60, 80, 120 mm ở mục 5.5 của kế hoạch** (Bảo chốt 23/12/2026). UNIC viết riêng cho rạp phim, còn mốc của kế hoạch là mốc hay gặp ở sân vận động. Cách đo của UNIC cũng là cách code đang làm: mắt cao 1,2 m, nhìn tới mép dưới màn hình, đo ở vị trí mắt người hàng trước. Bốn mức của UNIC ứng với 100, từ 60, từ 20 và dưới 20 điểm.

**Bậc của phòng mẫu nâng từ 0,3 m lên 0,5 m** để hợp với mốc UNIC. Với bậc 0,3 m, từ hàng F trở ra sau là không đạt. (Số dưới đây tính khi hàng A cách màn hình 6 m, xem mục cuối.) Với 0,5 m, hàng thấp nhất (J) có 154 mm, tức là mọi hàng đều từ mức chấp nhận được trở lên. Cái giá: phòng dốc hơn. Muốn mọi hàng đạt mức tốt thì bậc phải cao 0,63 m.

**C-value tính tới mép dưới màn hình** và giả định người hàng trước ngồi ngay trước mặt. Vì vậy mọi ghế trong một hàng thẳng có cùng giá trị, và công thức không xét ghế so le hay lối đi phía trước.

**Khoảng cách chỉ hiện ra, không chấm riêng,** vì trong rạp phim nó đã nằm trong cỡ màn hình. Chấm cả hai là tính một thứ hai lần. T4 xem lại cho concert.

**Hàng đầu của mỗi khu được 100 điểm che khuất** vì coi như không có ai phía trước. Nếu sau này có hai khu nối nhau trên cùng mặt sàn thì phải xét cả khu phía trước. `cValueMm` khi đó là `null`, không phải 0.

**Số đo làm tròn trước rồi mới chấm,** để lấy số trên màn hình tính tay cũng ra đúng điểm đó. Phần nội suy dùng `BigDecimal`, vì `double` làm vài giá trị x,5 bị tròn xuống.

**Backend chấm điểm và lưu vào `seat_views`,** chấm lại mọi phòng có file cấu hình mỗi lần khởi động. API trả kèm tên bản công thức đã chấm số điểm đang lưu. Frontend chỉ đổi số thành lời, không tự tính điểm. Bảng lưu thêm điểm từng tiêu chí so với mục 5.3 của kế hoạch.

**Bản đồ màu chia năm mức cố định,** không co giãn theo từng phòng, để cùng một màu luôn là cùng một mức điểm. Màu khác nhau cả về độ sáng, và điểm luôn hiện bằng số khi rê chuột.

## 23/12/2026, T4

**Khu ghế có hai kiểu, `STRAIGHT` và `ARC`, mỗi kiểu một record riêng** thay vì một record chung với các mục có khi bỏ trống. Phần tính toán của từng kiểu nằm trong `SeatRow.java`. Thêm kiểu thứ ba thì trình biên dịch chỉ ra những chỗ phải sửa.

**Hàng cong lấy tâm ở giữa mép trước sân khấu,** ghế nào cũng quay mặt về đó. Số ghế mỗi hàng tính từ chiều dài hàng nên hàng ngoài nhiều ghế hơn, khoảng cách giữa hai ghế giữ nguyên.

**Hướng ghế (`yaw`) do backend tính và lưu,** giống vị trí ghế, để 3D, 2D và chấm điểm dùng chung một nguồn.

**Hai khu có ghế chồng lên nhau thì backend không khởi động.** Kiểm tra lúc đọc file, trước khi ghi bất cứ phòng nào.

**Đường bay của camera tự vồng cao hơn khi có khán đài chắn giữa,** tính một lần trước lúc bay ở `flight.ts`. Đẩy camera lên từng khung hình thì đơn giản hơn nhưng giật ở mép mỗi bậc.

**Mã khu là tên người dùng đọc được,** như `Sàn`, `Tầng 1`, vì khu nào cũng có hàng A. Phòng chỉ có một khu dùng mã `MAIN` và giao diện không nhắc tới khu.

**C-value xét mọi hàng mà tia nhìn cắt qua, ở khu nào cũng tính, rồi lấy hàng che nhiều nhất** (trước đây chỉ xét hàng liền trước trong cùng khu). Ngồi trên khán đài thì hàng che nhiều nhất có khi là hàng đầu của sàn, không phải hàng gần mình nhất. Khoảng cách đo dọc theo tia nhìn nên dùng được cho cả hàng cong. Điểm của rạp phim không đổi.

**Điểm cần nhìn trong concert** là vùng rộng 14 m, cao 2 m, cách mép trước sân khấu 2 m, là chỗ nghệ sĩ đứng. Mép dưới của vùng là mặt sân khấu nên C-value trả lời câu "có thấy chân nghệ sĩ không".

**Công thức `concert-1`** nằm trong `scoring/concert.json` (mốc che khuất đã thay bằng `concert-2` ngày 24/12/2026, xem mục cuối):

| Tiêu chí | Trọng số | Mốc và nguồn |
|---|---|---|
| Khoảng cách | 45 | Các nhà thiết kế nhà hát được [TheatreConsultants](https://theatreconsultants.org/how-far-is-too-far/) dẫn lại: khoảng 20 m (65 feet) để thấy nét mặt, 24 m (80 feet) cho kịch, 36 m (120 feet) cho opera và nhạc kịch |
| Độ lệch khỏi trục giữa | 25 | Dự án tự chọn, nới hơn rạp phim vì người trên sân khấu nhìn xiên không bị méo như màn hình |
| Ngước hay cúi | 10 | Dự án tự chọn |
| Che khuất (C-value) | 20 | 60 mm là tối thiểu, 90 là nên có, 120 là tốt, theo [Wikipedia](https://en.wikipedia.org/wiki/Sightline_(architecture)) và khớp mục 5.5 của kế hoạch |

Các mốc C-value này viết cho sân vận động và mới có nguồn thứ cấp: phải tìm tài liệu gốc trước khi đưa vào luận văn. Số điểm gắn với từng mốc và trọng số là do dự án tự chọn.

**Concert chấm khoảng cách, rạp phim chấm cỡ màn hình, không chấm cả hai.** Màn hình to nhỏ tuỳ phòng nên phải xét góc nhìn. Người trên sân khấu thì phòng nào cũng cỡ đó nên khoảng cách nói đủ.

**Sàn concert phẳng,** đúng như ghế kê tạm ngoài thực tế. Vì vậy từ hàng B trở đi sàn bị điểm che khuất thấp, và giữa tầng 1 hàng đầu (83 điểm) ngang với hàng E của sàn dù xa hơn 16 m.

**Vẽ ghế từ hàng sau tới hàng trước, và vẽ trước sàn, tường.** Camera thường ở phía sau nhìn tới nên ghế gần được vẽ trước, card đồ hoạ bỏ qua phần bị che. Đo trên laptop của Bảo, một khung hình khi ngồi ở hàng cuối giảm từ khoảng 17,7 ms xuống 13,6 ms.

**Sân khấu không có đèn thật,** chỉ có luồng sáng vẽ sẵn. Hai đèn thử ban đầu tốn thêm khoảng 2,5 ms mỗi khung hình vì phải tính trên cả phòng, mà nhìn gần như không khác.

## 23/12/2026, T5

**Sơ đồ là hình nhìn từ trên xuống, vẽ thẳng từ `x`, `z` và `yaw` của ghế trong API.** Không có dữ liệu riêng cho 2D nên đổi cấu hình phòng thì sơ đồ đổi theo. Vẽ được vì backend đã chặn hai khu có ghế chồng lên nhau trên mặt bằng. Cái giá: khoảng cách giống thật nên giữa màn hình và hàng A có khoảng trống lớn, không gọn như sơ đồ rạp vẽ tay.

**Dùng SVG, mỗi ghế một phần tử,** không dùng canvas. Bàn phím và trình đọc màn hình cần ghế là phần tử thật trên trang. Cái giá: concert có hơn hai nghìn phần tử, nên mỗi ghế được bọc trong `memo` để chọn một ghế thì chỉ ghế đó vẽ lại.

**Cả sơ đồ là một điểm dừng của phím Tab,** đi tiếp bằng phím mũi tên, theo [hướng dẫn bàn phím của W3C](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/). Nếu ghế nào cũng nhận Tab thì phải bấm hai nghìn lần mới qua được sơ đồ.

**Các ghế đang chọn vẫn nằm ở `VenuePage`,** 3D và 2D chỉ nhận vào rồi vẽ. Không có hai bản để phải đồng bộ.

**Ngồi thử luôn là 3D.** Bấm "Xem từ ..." trong sơ đồ thì qua 3D, đứng dậy thì về lại sơ đồ, đúng chỗ đang phóng to.

**Nhớ người dùng đang xem kiểu nào** trong `localStorage`. Máy yếu đã chọn sơ đồ thì lần sau không phải tải 3D nữa, tới lúc ngồi thử mới tải.

**Trên màn hình cảm ứng, ghế còn quá nhỏ thì chạm lần đầu chỉ phóng to.** Ghế concert trên điện thoại chỉ rộng vài pixel, chọn luôn thì gần như chắc chắn nhầm. Cái giá: thêm một lần chạm.

## 23/12/2026, T6

**Đăng nhập bằng phiên lưu ở server, trình duyệt giữ cookie, không dùng JWT.** Đăng xuất là phiên mất hiệu lực ngay, và cookie `HttpOnly` thì mã JavaScript chạy lén trong trang không đọc được. JWT đỡ được một lần hỏi database, nhưng muốn huỷ giữa chừng thì lại phải lưu danh sách huỷ. Cái giá: phải chống CSRF, và mỗi yêu cầu có đăng nhập tốn thêm một lần đọc phiên.

**Phiên nằm trong PostgreSQL (Spring Session JDBC),** nên khởi động lại backend không làm mọi người bị đăng xuất. Hai bảng `spring_session` do Flyway tạo. Không dùng phiên trong 7 ngày thì hết hạn. Nâng Spring Security lên bản lớn hơn có thể không đọc được phiên cũ: khi đó xoá dữ liệu bảng `spring_session`, ai cũng phải đăng nhập lại.

**Dùng phần đăng nhập, đăng xuất, CSRF có sẵn của Spring Security** (`formLogin`, `csrf.spa`), không tự viết. Vì vậy `/api/auth/login` nhận dạng form chứ không phải JSON.

**Mật khẩu băm bằng bcrypt,** từ 8 ký tự tới 72 byte vì bcrypt bỏ qua phần sau byte thứ 72. Không bắt phải có chữ hoa hay ký tự lạ, theo [hướng dẫn của NIST](https://pages.nist.gov/800-63-4/sp800-63b/passwords).

**API mới mà quên khai quyền thì mặc định phải đăng nhập.** Danh sách ai gọi được gì nằm một chỗ, ở `SecurityConfig.java`.

**Tài khoản quản trị lấy từ `.env`,** không có API nào nâng quyền. Mỗi lần khởi động, database được làm khớp theo: đổi email hay bỏ trống thì người cũ mất quyền và bị đăng xuất, ai đăng ký trước bằng email đó cũng không giữ được tài khoản.

**Đơn của người khác trả 404, không phải 403,** để không lộ là đơn đó có thật. Câu truy vấn luôn kèm `user_id` thay vì lấy đơn ra rồi mới so.

**Suất mẫu sinh theo lịch lặp lại,** không ghi ngày cố định, để mở app lúc nào cũng có suất sắp diễn. Đổi lịch thì suất cũ bị thay, trừ suất đã có người giữ ghế hoặc đặt vé. Hai suất chồng giờ trong một phòng thì backend không khởi động.

**Mỗi suất có sẵn một dòng `session_seats` cho từng ghế.** T7 chỉ cần khoá và sửa các dòng này. Nếu chỉ thêm dòng khi có người giữ thì ghế trống không có gì để khoá. Cái giá: mỗi suất concert là 2.059 dòng. Ràng buộc CHECK không cho có ghế "đang giữ" mà thiếu người giữ hay hạn giữ, hoặc "đã bán" mà thiếu đơn.

**"Còn trống" được định nghĩa một lần, ở view `session_seat_states`:** giữ quá hạn tính là còn trống. Mọi chỗ đếm hay hiện trạng thái đều đọc qua view này.

**Bỏ bớt ghế trong cấu hình phòng thì ghế còn trống được rút khỏi các suất,** ghế đã bán hoặc đang giữ thì database chặn và backend không khởi động. Khoá ngoại không dùng `ON DELETE CASCADE`.

**Các file phòng được lưu trong một giao dịch,** các file sự kiện trong một giao dịch khác. Một file phòng lỗi thì không phòng nào đổi. File phòng đúng mà file sự kiện lỗi thì phòng đã đổi rồi, sửa file sự kiện và chạy lại là xong.

**`layout` và `availability` là hai API riêng.** Vị trí ghế gần như không đổi nên tải một lần, còn giá và trạng thái thì T7 sẽ hỏi lại vài giây một lần.

**Giờ diễn luôn hiện theo giờ Việt Nam,** dù máy người xem đặt múi giờ khác, vì khán phòng ở Việt Nam.

**Dùng React Router** cho các địa chỉ trang. Hai nút tạm "Rạp phim" và "Concert" đã bỏ. Còn `/venues/{mã phòng}` để xem phòng không gắn với suất, dùng cho thử cấu hình, test và đo FPS.

**Trang quản trị chỉ xem,** đúng mức tối thiểu của bản 1.

## 23/12/2026, T7

**Chống giữ trùng bằng cách khoá dòng trong PostgreSQL** (`SELECT ... FOR UPDATE`). Người tới sau phải chờ người trước xong rồi mới được đọc, nên luôn thấy ghế đã có người lấy. Khoá trong bộ nhớ của backend thì nhanh hơn, nhưng chạy hai bản backend là mất tác dụng. Cái giá: người giành cùng một ghế phải xếp hàng chờ nhau vài mili giây.

**Thứ tự khoá luôn là dòng của người dùng, rồi tới các ghế theo `seat_id` tăng dần.** Khoá người dùng để hai tab của một người không cùng lúc giữ hai nhóm. Ghế muốn lấy và ghế đang giữ được khoá trong cùng một câu, để cả hai loại cùng theo một thứ tự. T8 phải theo đúng thứ tự này.

**So giờ hết hạn bằng `statement_timestamp()`, không bằng `now()`.** Trong PostgreSQL, `now()` là giờ lúc giao dịch bắt đầu. Đứng chờ khoá vài giây rồi mới tới lượt thì `now()` đã cũ, ghế vừa hết hạn vẫn bị coi là còn người giữ.

**Lúc nạp dữ liệu mẫu, backend khoá cả bảng `session_seats`.** Người bấm giữ ghế đúng lúc đó chờ một chút. Không khoá thì suất sắp bị bỏ vẫn có thể vừa có người giữ, và hai bên có thể chờ nhau mãi.

**Mỗi người có một nhóm ghế đang giữ trong mỗi suất, giữ nhóm mới là thay nhóm cũ.** Ghế mới bị người khác lấy mất thì nhóm cũ vẫn còn nguyên, không có lúc nào tay trắng. Nhóm mới dùng tiếp thời gian còn lại nên không kéo dài giờ giữ bằng cách đổi ghế được. Gửi lại đúng nhóm cũ thì không có gì thay đổi, nên mạng chập chờn mà gửi hai lần vẫn đúng. Bỏ giữ rồi giữ lại thì cũng vậy, xem mục ngày 24/12/2026 về lượt giữ.

**Backend gửi số mili giây còn lại, không gửi giờ hết hạn,** vì đồng hồ máy người xem có thể sai. Trình duyệt đếm lùi từ số đó, và chỉnh lại sau mỗi lần hỏi.

**Không có việc dọn ghế hết hạn chạy định kỳ.** Mọi câu SQL đều tự so với giờ hiện tại, nên dòng cũ còn nằm đó cũng không sai. Lần giữ sau sẽ ghi đè lên.

**Tách giá ra `/prices`, còn `/availability` chỉ gồm ghế không còn trống** (khác mục 5.7 của kế hoạch, ở đó hai thứ nằm chung). Trang chọn ghế hỏi lại 4 giây một lần, mà giá thì gần như không đổi. Phòng 2.059 ghế lúc còn trống giảm từ khoảng 105 KB mỗi lần hỏi xuống dưới 100 byte.

**Hỏi lại 4 giây một lần, không dùng WebSocket,** theo mục 4.3. Tab đang ẩn thì không hỏi. Cái giá: có thể thấy ghế trống thêm vài giây sau khi có người lấy, lúc bấm giữ thì backend mới báo.

**Các ghế đang chọn được nhớ trong `sessionStorage` của tab,** nên đăng nhập hay tải lại trang vẫn còn. Đây chỉ là lựa chọn trên màn hình, ghế thật sự được giữ hay chưa do database quyết định.

**Trong cảnh 3D, ghế không chọn được chỉ khác ở chỗ tối hẳn đi,** rê chuột thì có chữ. Vẽ ký hiệu lên từng ghế tốn thêm nhiều hình. Sơ đồ 2D có ký hiệu trên từng ghế.

## 23/12/2026, T8

**Tạo đơn, bán ghế và xuất vé nằm trong một giao dịch** (`OrderService.buy`). Hỏng ở bước nào thì huỷ hết, không có cảnh mất tiền mà không có vé. Làm được vậy vì thanh toán là mô phỏng. Nối cổng thanh toán thật thì phải tách ra: tạo đơn `PENDING`, chờ cổng trả lời ở ngoài giao dịch, rồi mới bán ghế. Trạng thái `PENDING` đã có sẵn nhưng bản 1 không dùng.

**Khoá trước rồi mới tìm đơn cũ theo `idempotency_key`.** Hai yêu cầu giống hệt tới cùng lúc thì yêu cầu sau chờ ở dòng người dùng, tới lượt là thấy đơn của yêu cầu trước. Tìm trước khi khoá thì cả hai cùng thấy chưa có đơn.

**Trình duyệt tạo `idempotency_key` cho mỗi lần trả tiền.** Mất kết nối thì gửi lại đúng mã đó. Có câu trả lời rõ ràng rồi thì lần sau dùng mã mới, nên bị từ chối vẫn thử lại được. Đang chưa rõ kết quả mà đồng hồ về 0 thì trang vẫn cho bấm lại, vì có thể đã mua được từ trước. Dùng lại mã cho ghế khác thì backend trả 422, theo [bản nháp của IETF](https://datatracker.ietf.org/doc/html/draft-ietf-httpapi-idempotency-key-header).

**Yêu cầu trả tiền phải kèm đúng các ghế và số tiền đang thấy trên màn hình.** Đổi ghế ở tab khác thì tab này không thể trả tiền nhầm cho nhóm ghế mới.

**Bị từ chối hay quá hạn vẫn trả HTTP 200 kèm đơn,** vì yêu cầu đã được xử lý xong. Hết giờ giữ thật thì trả 409 và không tạo đơn, vì chưa có gì để trả tiền. Đơn `EXPIRED` chỉ có khi người mua chọn thử kết quả quá thời gian.

**Đơn nhớ ghế trong cột `seat_ids`,** để đơn hỏng vẫn nói được là định mua ghế nào. Cột này không có khoá ngoại: đơn hỏng không được cản việc bỏ ghế khỏi phòng. Ghế đã bán vẫn được giữ lại nhờ `tickets` và `session_seats`.

**Mã QR là một UUID ngẫu nhiên do PostgreSQL sinh,** không chứa tên, email hay số ghế. Ai chụp được mã cũng chỉ thấy một chuỗi vô nghĩa, muốn biết là vé gì thì phải hỏi database. Cái giá: không có mạng thì cửa soát vé không kiểm tra được. Ai có mã là có vé, nên mã chỉ gửi cho chủ đơn, trang quản trị cũng không thấy.

**Vé có ràng buộc duy nhất theo suất và ghế, chỉ tính vé còn hiệu lực.** Đây là lớp chặn cuối nếu code có lỗi. Vé đã huỷ thì không tính, để sau này bán lại được ghế.

**Vẽ mã QR trong trình duyệt bằng `qrcode.react` 4.2.0,** không gửi mã tới dịch vụ tạo QR nào. Thư viện không kéo theo thư viện nào khác, giấy phép ISC.

**Không làm `/api/tickets/{id}`** (khác mục 5.7 của kế hoạch). `/api/orders/{id}` đã trả kèm các vé, cả nhóm bốn người chỉ cần một trang.

**Danh sách vé nằm trong trang "Tài khoản",** không thêm link thứ ba ở góc trên, vì trên điện thoại hẹp nó đè lên tên app.

## 23/12/2026, T9

**Chọn ghế bằng thuật toán, AI chỉ điền bộ lọc.** Người dùng bấm bộ lọc hay gõ một câu thì cũng ra cùng một bộ điều kiện, rồi cùng một thuật toán đi tìm ghế. AI không thấy sơ đồ, giá hay ghế nào, nên có hiểu sai câu thì người dùng vẫn thấy và sửa được trên bộ lọc, không bao giờ có chuyện nó bịa ra ghế đã bán. Tắt AI thì chỉ mất ô gõ câu.

**Không nhờ AI viết lại lời giải thích** (mục 5.6 của kế hoạch cho phép nhưng không bắt buộc). Lời giải thích ghép từ số liệu thật bằng mẫu câu có sẵn. Để AI viết thì tốn thêm một lượt gọi cho mỗi lần tìm, chờ lâu hơn, và có thể khen sai chỗ. Cái giá: câu chữ hơi giống nhau giữa các lần.

**Nhóm ngồi cạnh nhau thì xét mọi đoạn ghế liền nhau,** không cắt ngang lối đi, nên chắc chắn không sót nhóm nào. Test so kết quả với cách thử hết mọi nhóm trên 3.000 phòng ngẫu nhiên. Cho ngồi tách thì số cách chọn quá lớn, nên chỉ xét các ghế gần nhau quanh từng ghế, cộng thêm nhóm ghế rẻ nhất. Vì vậy khi ngồi tách, "hợp ý nhất" là nhất trong các nhóm quây gần nhau: hai ghế điểm cao nhất mà ở hai đầu phòng thì không được gợi ý. Còn rẻ nhất và có đủ tiền hay không thì vẫn chính xác.

**Mức hợp ý tính lại cho từng người, điểm ghế không đổi.** Điểm tổng của ghế nặng gấp đôi mỗi điều người dùng nêu ra. Điểm nhóm là trung bình của điểm trung bình và điểm ghế tệ nhất, để không ai trong nhóm bị đẩy vào chỗ quá dở.

**"Đáng tiền nhất" là hợp ý cộng 0,25 điểm cho mỗi phần trăm rẻ hơn** nhóm hợp ý nhất. Rẻ hơn 20% thì được phép kém 5 điểm. Con số này tự đặt sau khi xem thử trên hai phòng mẫu, chưa có khảo sát người dùng nào chống lưng.

**Gần, vừa, xa tính theo thứ hạng trong phòng,** không theo mét. Mười mét là xa ở rạp phim mà rất gần ở concert.

**Không có nhóm nào thì nói rõ bị chặn ở đâu và nới ra bao nhiêu thì có ghế,** thay vì đưa ghế vượt ngân sách. Câu không nói rõ ngân sách là cho cả nhóm hay mỗi vé thì hỏi lại, không đoán.

**Tư vấn không giữ ghế hộ.** Bấm một gợi ý chỉ là chọn ghế trên màn hình, giữ hay không vẫn là nút "Giữ ghế".

**Dùng Gemini, model `gemini-3.5-flash-lite`,** đổi được bằng `GEMINI_MODEL`. Việc này chỉ là đọc một câu ngắn nên không cần model lớn. Tra ngày 23/12/2026: Google không công bố con số giới hạn của bản miễn phí, một bên thứ ba đo được 15 lượt mỗi phút và 500 lượt mỗi ngày. Backend chỉ biết giao diện `WishParser`, nên đổi nhà cung cấp là viết thêm một lớp. Câu trả lời bị ép theo khuôn JSON, rồi backend vẫn kiểm tra lại từng số.

**Bản miễn phí của Gemini cho Google dùng nội dung để cải thiện sản phẩm, và có người đọc** ([điều khoản](https://ai.google.dev/gemini-api/terms)). Vì vậy app nhắc đừng ghi thông tin cá nhân, chỉ gửi đúng câu đó, và che email, số điện thoại trước khi gửi. Che kiểu này không bắt được tên người.

**Giới hạn số lần hỏi AI nằm trong bộ nhớ của backend:** mỗi người 6 lần mỗi phút và 100 lần mỗi ngày, cả app 400 lần mỗi ngày. Khởi động lại là đếm lại từ đầu. Khách chưa đăng nhập được đếm theo địa chỉ mạng, mà sau một proxy thì mọi khách có chung một địa chỉ. T10 đưa lên mạng phải cấu hình để backend thấy địa chỉ thật.

**60 câu tiếng Việt để đo AI do ChatGPT và Gemini viết, mỗi bên 30 câu,** không bên nào được xem lời dặn AI. Lời dặn viết xong trước khi đọc các câu này. Tự viết đề rồi tự chấm thì điểm cao mà vô nghĩa. Điểm yếu còn lại: đây là câu do máy viết, chưa phải câu của người dùng thật.

## 24/12/2026, ghế 3D mới

**Mẫu ghế khai báo theo từng khu (`seatType`), không theo cả phòng.** Một nơi diễn có thể vừa có ghế cố định vừa có ghế gấp kê thêm. Rạp phim dùng `ROCKER`, nhà hát dùng `ARENA`, `FOLDING` để dành cho sân tự dựng. Backend chỉ biết tên mẫu và khoảng cách tối thiểu, còn hình nằm ở frontend.

**Mỗi ghế có ba mức chi tiết, chọn theo khoảng cách tới mắt:** 9.000 tam giác khi cách dưới 2,5 m, 1.800 khi dưới 5,5 m, còn lại là 500. Vẽ kỹ hết 2.059 ghế là hơn 18 triệu tam giác. Số lần vẽ tăng từ 2 lên tối đa 12 cho mỗi mẫu ghế. Mức chi tiết được chọn ngay trước lúc vẽ, và chỉ chép lại danh sách ghế khi có ghế đổi mức, nên ngồi yên nhìn quanh thì không tốn thêm gì.

**Hai ghế cạnh nhau dùng chung tay vịn và chân bên.** Mỗi ghế chỉ vẽ phần bên trái, ghế cuối dãy có thêm phần bên phải. Vẽ cả hai bên cho mọi ghế thì hai tay vịn trùng khít nhau, vừa tốn gấp đôi vừa nhấp nháy khi hai ghế khác màu. Cái giá: chọn một ghế thì chỉ tay vịn bên trái đổi màu theo.

**Lưng ghế có tấm ốp vải.** Góc toàn cảnh nhìn phòng từ phía sau. Lưng đen hết thì không thấy ghế nào đang chọn, đã bán hay điểm bao nhiêu.

**Nhận cú bấm bằng một bản ghế nhẹ không vẽ ra,** không dùng hình đang hiện. Nhờ vậy ghế đổi mức chi tiết không ảnh hưởng tới việc chọn ghế.

**Khung nhiều màu nhưng chỉ một chất liệu,** màu ghi vào từng đỉnh cùng với bóng khe kẽ. Cái giá: mọi phần của khung có cùng độ bóng, thép và nhựa không khác nhau nhiều.

## 24/12/2026, sân ngoài trời và trang chỉnh sơ đồ

**Ban tổ chức điền số cho từng khu, backend sinh ra ghế,** không kéo thả từng ghế. Vẫn là bộ sinh ghế, cách chấm điểm và cảnh 3D đang dùng cho hai phòng kia, nên ghế nào cũng có góc nhìn và điểm. Cái giá: không kê được một chiếc ghế lẻ hay một khu có hình lạ.

**Xem trước do backend dựng,** không viết lại công thức ở trình duyệt. Hai nơi cùng tính thì sớm muộn cũng lệch, và người chỉnh sẽ thấy một đằng, lưu ra một nẻo. Cái giá: mỗi lần sửa phải chờ một lượt gọi máy chủ.

**File JSON của sân chỉ dùng cho lần đầu.** Sân nào có mục `prices` trong file thì ban tổ chức chỉnh được, và từ đó database mới là bản đúng. Nếu không thì mỗi lần khởi động, file sẽ đè lên sơ đồ đã chỉnh. Rạp phim và nhà hát vẫn theo file như cũ.

**Bỏ ghế đang giữ hoặc đã bán thì chặn hẳn, dời ghế đó thì hỏi.** Bỏ là người mua mất chỗ. Dời thì họ vẫn có ghế, và ngoài trời có lúc buộc phải dời, nên để người chỉnh tự quyết. Đổi tên khu tính là bỏ khu cũ, vì tên khu in trên vé. Suất đã diễn xong thì không cản.

**Lúc lưu thì khoá bảng `session_seats` trước rồi mới kiểm tra.** Không khoá thì có người giữ ghế ngay sau lúc kiểm tra và trước lúc lưu, thế là ghế của họ mất. Kiểm tra, lưu và cập nhật các suất nằm trong một giao dịch, hỏng ở đâu cũng coi như chưa làm gì. Cái giá: trong lúc lưu, mọi người đang giữ ghế ở mọi suất phải chờ. Việc này hiếm nên chấp nhận được.

**Hai người cùng chỉnh thì người lưu sau bị từ chối.** Mỗi lần đổi, `layout_revision` tăng một. Lưu kèm số cũ thì nhận 409 và phải tải bản mới. Số này cũng được gửi trong `/availability`, nên trang bán vé đang mở biết để tải lại sơ đồ.

**Ghế bị bỏ mà từng bán ở suất đã diễn thì giữ lại với `is_active = false`.** Xoá hẳn thì vé cũ không xem lại được. Thêm lại đúng ghế đó thì dùng lại dòng cũ.

**Giá mới chỉ áp dụng cho ghế còn trống.** Ghế đang giữ hoặc đã bán giữ nguyên giá lúc người mua chọn.

**Giới hạn: 12 khu, 3.000 ghế, cách sân khấu từ 2 m đến 100 m.** Phòng lớn nhất từng đo độ mượt có 2.059 ghế, nên cho nhiều hơn 3.000 là đoán mò. Các con số còn lại tự đặt.

(Đã thay, xem mục cuối.) **Nhắc khi có hơn 17 ghế liền nhau,** theo [hướng dẫn sự kiện cộng đồng của City of Wanneroo, Úc](https://www.wanneroo.wa.gov.au/info/20108/public_community_events/372/public_community_events/9). Chỉ nhắc chứ không chặn, vì chưa đối chiếu với quy định của Việt Nam.

**Ghế gấp đổi từ xanh đen sang xanh dương.** Trong cảnh 3D, xanh đen gần như trùng với màu ghế đã bán.

## 24/12/2026, giới hạn số lần đăng nhập, tìm ghế và gọi lại AI

**Nhập sai mật khẩu bị đếm theo ba cách cùng lúc.** Số lần được phép nằm trong `application.yml`, do dự án tự chọn:

| Đếm theo | Được sai | Chặn kiểu dò nào |
|---|---|---|
| Một địa chỉ mạng vào một tài khoản | 5 lần mỗi 15 phút | Một người ngồi dò một tài khoản |
| Mọi địa chỉ mạng vào một tài khoản | 50 lần mỗi giờ | Nhiều máy chia nhau dò một tài khoản |
| Một địa chỉ mạng vào mọi tài khoản | 50 lần mỗi 15 phút | Lấy một mật khẩu hay gặp thử từng tài khoản |

**Khoá có thời hạn, không khoá hẳn.** [NIST](https://pages.nist.gov/800-63-4/sp800-63b/authenticators) đòi khoá hẳn sau tối đa 100 lần sai liên tiếp. App chưa có quên mật khẩu nên khoá hẳn là mất tài khoản, và ai cũng khoá được tài khoản người khác, điều mà [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) dặn phải tránh. Cái giá: có nhiều máy và kiên nhẫn thì vẫn thử được khoảng 1.200 mật khẩu một ngày vào một tài khoản. Cũng cần ít nhất ba địa chỉ mạng mới khoá được chủ tài khoản ở ngoài.

**Tính lượt trước khi xem mật khẩu, đúng thì trả lại.** Nếu biết sai rồi mới tính thì gửi 200 lần cùng lúc sẽ lọt hết, vì lúc đó chưa lần nào được đếm. Đã hết lượt thì mật khẩu đúng cũng bị từ chối, nếu không người dò vẫn biết mình đoán trúng.

**Email không có tài khoản cũng bị đếm và chặn y như vậy,** để không lộ email nào có thật.

**Đếm trong bộ nhớ, không ghi vào database.** Mỗi lần dò mà ghi một dòng thì chính người dò làm database bận. Cái giá: khởi động lại backend là đếm lại, và chạy hai backend thì mỗi bên đếm riêng.

**Tìm ghế được 30 lần mỗi phút cho mỗi người.** Bấm tay không tới, còn chạy script thì bị chặn. Khách đếm theo địa chỉ mạng, người đã đăng nhập đếm theo tài khoản.

**Bị chặn thì trả 429 kèm `Retry-After`,** và giao diện nói rõ phải chờ bao lâu.

**AI báo bận (lỗi 5xx), quá chậm hay mất mạng thì gọi lại đúng một lần.** Lỗi 429 là hết lượt miễn phí, 400 và 403 là gửi sai, nên không gọi lại. Google khuyên thử lại cả 429 và nghỉ lâu dần ([hướng dẫn](https://ai.google.dev/gemini-api/docs/troubleshooting)), nhưng ở đây có người đang ngồi chờ, và bộ lọc luôn dùng được.

**Người dùng chờ tối đa 14 giây:** mỗi lần gọi tối đa 8 giây, nghỉ 1 giây, lần hai chỉ được phần thời gian còn lại. Không rút lần đầu xuống ngắn hơn, vì trong 60 câu đã đo có 18 câu trả lời ở giây thứ 5 tới thứ 8. Quá 4 giây thì giao diện báo AI đang chậm.

**Lần gọi lại tính vào lượt của Google, không tính vào số lần hỏi mỗi phút của người dùng,** vì họ chỉ bấm một lần. Cả app gọi AI tối đa 12 lần mỗi phút, thấp hơn mức 15 của bản miễn phí (số do bên thứ ba đo, Google không công bố). Hết lượt thì không gọi lại.

## 24/12/2026, sửa lỗi giữ ghế và mua vé

**Mỗi ghế có một lượt giữ dài 10 phút cho mỗi người, bỏ giữa chừng rồi giữ lại vẫn là lượt đó.** Lượt vừa bỏ được nhớ ngay trên dòng của ghế trong `session_seats`. Giữ một nhóm có ghế thuộc nhiều lượt thì lấy lượt hết sớm nhất, nên thêm ghế mới hay đổi vòng qua ghế khác cũng không kéo dài được.

**Muốn có lượt mới thì ghế phải được để trống ít nhất 1 phút,** kể cả khi giữ hết giờ. Chỉ chặn trò bỏ giữ thì chưa đủ: chờ hết giờ rồi bấm giữ lại ngay là vẫn ôm ghế mãi. Trang chọn ghế hỏi lại 4 giây một lần nên 1 phút là đủ để người khác thấy ghế trống. Cái giá: ai trả tiền chậm quá 10 phút thì phải chờ 1 phút hoặc chọn ghế khác. Số này do dự án tự chọn, nằm ở `seatscape.hold.rest`, đặt `0s` là bỏ luật chờ.

**Tính theo từng ghế, không theo cả suất.** Bỏ nhóm này để chọn ghế khác hẳn thì vẫn được 10 phút mới, vì ghế cũ đã trả lại cho mọi người. Có hai tài khoản thì vẫn thay nhau giữ được một ghế, muốn chặn thì phải xác minh người dùng.

**Mỗi người chỉ có một đơn hỏng trong mỗi suất, lần sau ghi đè lần trước.** Không chặn số lần thử, vì đây là thanh toán mô phỏng và người dùng được mời thử. Đơn hỏng không giữ tiền hay vé nào nên không cần lưu từng lần. Đơn đã trả tiền không bao giờ bị ghi đè. Các đơn hỏng dư có sẵn trong database thì để nguyên, không tự xoá.

**Mất câu trả lời lúc giữ hay bỏ giữ thì trang nhớ là mình đã muốn nhóm ghế nào.** Lần hỏi sau thấy đúng nhóm đó thì coi như đã xong và bỏ dòng báo lỗi, chưa đúng thì vẫn báo để người dùng bấm lại.

**Thấy không còn giữ ghế nào thì hỏi xem ai đang đăng nhập rồi mới kết luận.** `/availability` mở cho cả khách nên không báo lỗi khi đã đăng xuất ở tab khác, chỉ nói là không giữ ghế nào.

## 24/12/2026, đường quay lại và ghế đã chọn

**Đăng nhập xong thì lùi thật một bước, không mở thêm trang cũ.** Mở thêm thì trang chọn ghế nằm hai lần liền trong lịch sử và nút lùi trông như bị đơ. Chỉ lùi khi trang trước đúng là trang cần về, điều này được ghi kèm lúc chuyển trang (`isPrevious`). Bị đưa thẳng tới trang đăng nhập, ví dụ mở link trang trả tiền khi chưa đăng nhập, thì vẫn mở trang cần tới như cũ.

**Đăng xuất là quên ghế đã chọn, còn hết phiên thì vẫn nhớ.** Bấm đăng xuất nghĩa là người này đã xong, người dùng sau có thể là người khác. Hết phiên giữa chừng thì thường vẫn là người đó, bắt chọn lại từ đầu là vô lý. Ghế đang giữ không mất: đăng nhập lại là thấy.

## 24/12/2026, đo chất lượng gợi ý ghế

**Đo ngay trên thuật toán, không gọi qua API.** Phòng, giá và điểm lấy từ database như app thật, chỉ có ghế đã bán là giả lập. Gọi qua API thì vướng giới hạn số lần tìm ghế và chậm hơn nhiều.

**Có thêm cách "ngẫu nhiên, cùng giá".** Lựa chọn hợp ý nhất thường đắt hơn, nên chỉ so với ngẫu nhiên thì không biết hơn nhờ chọn khéo hay nhờ trả nhiều tiền.

**Ghế đã bán được giả lập mà không dùng điểm của ghế.** Dùng điểm thì coi như đã giả định người mua nghĩ giống công thức.

**Không sửa thuật toán theo kết quả đo.** Sửa cho hợp đúng các phòng này thì số đẹp lên mà không chứng minh được gì. Muốn sửa thì đo lại bằng seed mới và ghi rõ là đã xem kết quả cũ.

## 24/12/2026, giao diện mới

**Màu xanh ngọc chỉ dành cho ghế mình chọn và nút chính.** Nhìn vào là biết cái nào của mình và bấm vào đâu để đi tiếp. Các nút đang bật khác dùng màu trắng.

**Sơ đồ 2D mặc định tô theo giá, cảnh 3D mặc định giữ màu vải ghế.** Sơ đồ dùng để so chỗ và so tiền. Cảnh 3D dùng để thấy phòng thật ra sao. Cả hai đều bật tắt được.

**Phân biệt ghế không chỉ bằng màu:** ghế mình chọn có dấu tick, ghế đang có người giữ và ghế đã bán có ký hiệu riêng. Khu giá nào cũng có chữ trong chú thích.

**Trên điện thoại, thanh mua vé cao cố định và cảnh 3D chỉ vẽ ở phần còn lại.** Để cảnh nằm dưới thanh như bản máy tính thì khán đài bị che. Cao cố định thì chọn ghế hay hiện đồng hồ cũng không làm phòng nhảy chỗ.

**Ngồi thử thêm một mục vào lịch sử trình duyệt.** Người dùng điện thoại quen bấm lùi để thoát thứ vừa mở. Đổi qua ghế khác thì thay mục cũ, nên lùi một cái luôn là đứng dậy.

**Dòng nhắc đang giữ ghế nhớ suất trong trình duyệt, rồi hỏi lại máy chủ.** Không thêm API nào. Chỉ quên khi hết lượt giữ, vì máy chủ nói "không giữ" có thể chỉ là do người khác đang đăng nhập. Không lưu email để phân biệt, kẻo để lại dấu vết trên máy dùng chung. Cái giá: giữ ghế ở máy này thì máy kia không nhắc, và mua hay bỏ giữ xong thì vẫn hỏi thừa vài câu cho tới khi hết lượt.

**Tranh sự kiện vẽ bằng SVG ngay trong code, tìm theo tên sự kiện.** Không phải xin phép dùng ảnh và nét ở mọi cỡ màn hình. Đổi tên sự kiện mẫu thì sửa tên trong `posters/art.ts`.

**Ba ảnh ở trang chủ chụp từ chính cảnh 3D của app,** không mở cảnh 3D thật ở đó, để trang chủ nhẹ. Sửa sân khấu hay ghế ở nhà hát thì chụp lại.

**Phông Phudu cho tiêu đề, Be Vietnam Pro cho chữ thường.** Cả hai có đủ dấu tiếng Việt, giấy phép mở OFL, và nằm trong app chứ không tải từ Google.

## 24/12/2026, sửa theo tài liệu gốc và kết quả đo

Các tiêu chuẩn dưới đây mới đọc qua bản chữ đăng trên web, chưa đối chiếu bản chính thức.

**Bỏ mốc 60 mm trong điểm che khuất của concert, công thức thành `concert-2`.** Không tìm được tài liệu gốc nào coi 60 mm là mức tối thiểu. Còn lại hai mốc: 90 mm được 70 điểm, 120 mm được 100 điểm. Nguồn: EN 13200-1:2019 và [SG01 của SGSA](https://sgsa.org.uk/wp-content/uploads/2024/01/SG01-Safe-standing-in-seated-areas-July-2022.pdf) cho khán đài, [TCVN 9369:2012](https://datraco.vn/kien-thuc/tcvn-9369-2012-nha-hat-tieu-chuan-thiet-ke.html) cho nhà hát (nâng tia nhìn 12 đến 15 cm). Dưới 90 mm thì điểm giảm đều về 0. Điểm tổng của một ghế tăng nhiều nhất khoảng 1 điểm.

**Hàng A của phòng phim lùi từ 6 m ra 7,2 m.** [TCVN 5577:2012](https://tcvnmienphi.blogspot.com/2015/10/tcvn-55772012-tieu-chuan-quoc-gia-ve.html) đòi hàng đầu cách màn ảnh rộng ít nhất 0,6 lần bề rộng màn, ở đây là 12 m. Cả khu ghế lùi theo nên hàng nào cũng thoáng hơn: hàng J từ 154 lên 178 mm, và tám hàng đầu đều trên mức tốt 200 mm của UNIC. Ghế thấp nhất từ 66 lên 74 điểm. Vẫn chưa đạt mức 0,84 lần của QCVN 01:2013/BVHTTDL, quy chuẩn viết cho rạp chiếu phim 35 mm.

**Nhắc khi dãy ghế dài quá 28 ghế ra được hai đầu, hoặc quá 14 ghế ra được một đầu,** theo TCVN 9369:2012, Bảng 6, mức khe đi 40 cm. Đây là tiêu chuẩn nhà hát, vì không tìm được quy định của Việt Nam riêng cho ghế tạm ngoài trời. App không tự biết đầu hàng có bị chặn hay không, nên người chỉnh phải khai cho từng khu (`rowEnds`). Bỏ trống là ra được cả hai đầu, nên quên khai thì app không nhắc mức 14.

**Sân ngoài trời: hàng phải cách hàng ít nhất 0,95 m, lối đi rộng ít nhất 1,1 m,** backend chặn chứ không chỉ nhắc. Ghế gấp sâu khoảng 0,51 m nên còn khe khoảng 0,44 m, đủ mức 0,4 m mà số 28 và 14 ghế ở trên dựa vào. Lối đi theo [Guide to Safety at Sports Grounds](https://www.jesip.org.uk/uploads/media/incident_reports_and_inquiries/Guide%20to%20Safety%20at%20Sports%20Grounds.pdf), bản 5, mục 12.9. Sách này cũng cho 28 và 14 ghế ở mục 12.16, và áp dụng cho cả khán đài tạm. Sơ đồ đã lưu từ trước mà hẹp hơn thì vẫn bán vé bình thường, tới lần chỉnh sau mới phải sửa.

**Cho ngồi tách mà vẫn còn nhóm ngồi liền đủ tiền thì đưa nhóm liền trước.** Người dùng cho phép tách chứ không đòi tách. Nhóm tách chỉ còn được đưa ra khi nó rẻ hơn mọi nhóm liền, hoặc khi thiếu nhóm liền để gợi ý thêm. Cái giá: có lúc bỏ qua một nhóm tách nhiều điểm hơn.

**"Khỏi ngước cổ" tính bằng độ ngước, không dùng lại tiêu chí ngước hay cúi của điểm ghế.** Tiêu chí đó cho concert đủ 100 điểm tới tận 10 độ ngước, nên nêu ý này ra cũng không đổi gì. Bây giờ mỗi độ ngước trừ 4 điểm, tới 25 độ là hết, theo mức ngước tối đa của UNIC. Nhìn xuống nhẹ không bị trừ: theo ISO 11226, đầu cúi tới 25 độ là chấp nhận được còn ngửa ra sau thì không (đọc qua [một bài báo trích lại](https://occup-med.biomedcentral.com/articles/10.1186/s12995-020-00286-9/tables/2), chưa đọc bản gốc). Điểm ghế hiện cho mọi người vẫn tính như cũ.

## 24/12/2026, bảo mật và chịu tải

**Chặn yêu cầu quá 64 KB trước khi đọc, cho mọi API.** Kiểm tra số ghế hay độ dài câu chỉ chạy sau khi đã đọc hết vào bộ nhớ, lúc đó là quá muộn. Thứ lớn nhất trang web gửi là sơ đồ sân, chừng vài KB. Yêu cầu không báo trước độ dài thì nhận 411, đơn giản hơn là vừa đọc vừa đếm. Cái giá: sau này đặt backend sau một máy chủ gửi từng khúc thì phải sửa chỗ này.

**Đếm số tài khoản tạo mới theo địa chỉ mạng, trước khi băm mật khẩu.** Băm một mật khẩu tốn khoảng 0,08 giây CPU nên tạo dồn dập là cả app chậm theo. Mức 30 lần trong 15 phút là để cả lớp dùng chung một mạng vẫn đăng ký được. Cái giá: đông hơn thế thì có người phải chờ.

**Đo tải bằng một script Node không cần cài thêm gì,** không dùng k6 hay JMeter. Người mua phải biết chọn ghế khác khi mất ghế, và phải gom vé của mọi người lại để đếm vé trùng. Cái giá: một tiến trình Node đo thời gian kém chính xác hơn khi nó bận, nên bảng kết quả ghi luôn độ trễ của chính nó.

## 24/12/2026, chuyển động của giao diện

**Dùng CSS có sẵn của trình duyệt, không thêm thư viện.** Các chuyển động ở đây đều ngắn và đơn giản. Tất cả nằm trong `styles/motion.css`, nên muốn chỉnh hay bỏ thì chỉ sửa một chỗ. Ngoại lệ là lướt sơ đồ (`SeatMap.tsx`), vì phải đo cỡ trước và sau khi phóng.

**Ngắn, từ 0,14 tới 0,4 giây.** App này để mua vé, chuyển động chỉ để mắt theo kịp cái gì vừa đổi chứ không bắt người dùng chờ.

**Chỉ đổi độ mờ, dời và phóng.** Cảnh 3D phía sau không phải vẽ lại. Đổi chiều cao chỉ dùng cho phần gập.

**Chuyển trang không dùng `<ViewTransition>` của React.** [React Router](https://reactrouter.com/how-to/view-transitions) khuyên dùng, nhưng nó có thể không chạy khi bấm nút lùi. Trang nào ở đây cũng tải dữ liệu sau khi mở, nên cho nội dung tự hiện dần thì đi tới hay lùi lại đều giống nhau.

**Tô màu theo giá hay điểm thì cả phòng đổi màu ngay,** chỉ ghế đang chọn hay đang trỏ tới mới chuyển dần. Hai nghìn ghế cùng chuyển màu thì máy yếu dễ khựng.

## 24/12/2026, giá niêm yết tách khỏi giá đã chốt

**Mỗi ghế của một suất có hai giá:** `list_price` là giá đang niêm yết, `price` là giá chốt lúc bắt đầu giữ. Ban tổ chức đổi giá thì người đang giữ vẫn trả giá họ đã thấy, còn ghế nhả ra là bán theo giá mới. Trước đây chỉ có một cột nên ghế nhả ra vẫn mang giá cũ. Cái giá: đọc giá thì phải qua view `session_seat_states`, đọc thẳng cột `price` của ghế trống là sai.

## 24/12/2026, so sánh hai ghế

**Hai góc nhìn vẽ trong một khung vẽ, bằng hai camera.** Trang chừa hai khung trống, cảnh 3D nằm dưới và vẽ đúng vào hai chỗ đó. Mở hai cảnh 3D riêng thì đơn giản hơn nhưng phải nạp phòng và 2.000 ghế hai lần. Cái giá: mỗi khung hình phải vẽ phòng hai lần, nên ghế dùng hình nhẹ sớm hơn. Hình chỉ cao chừng nửa trang nên mắt không thấy khác.

**So trong số ghế đang chọn, không có chế độ chọn riêng để so.** Người mua chỉ phải học một cách bấm ghế. Cái giá: so xong phải bỏ bớt ghế không lấy, và ghế người khác đang giữ thì không so được.

**App nói ghế nào đắt hơn, hơn mấy điểm, chứ không nói "đáng" hay "không đáng".** Đáng hay không tuỳ túi tiền từng người. Câu tóm tắt chỉ đặt giá và điểm của backend cạnh nhau. Từng tiêu chí phải lệch từ 5 điểm trở lên mới ghi là hơn, vì ít hơn thì ngồi vào khó thấy khác.

**Nút ghi "So sánh góc nhìn", không ghi "hai ghế cạnh nhau".** Câu đó dễ hiểu thành hai ghế sát nhau, mà hai ghế sát nhau thì nhìn gần như nhau.

## 24/12/2026, thống kê bán vé

**Tính thẳng từ ghế và đơn mỗi lần mở trang,** không có bảng cộng sẵn. Số luôn đúng với dữ liệu lúc hỏi, và không có chỗ nào phải nhớ cập nhật khi bán thêm vé. Với 47 suất, gần 25.000 ghế thì trên máy cloud mất chưa tới 0,1 giây. Cái giá: càng nhiều suất cũ thì càng chậm, tới lúc đó mới cần cộng sẵn.

**"Khu bán chạy" xếp theo tỉ lệ ghế đã bán, không theo số vé hay số tiền.** Tầng 1 của nhà hát có 784 ghế, khu VIP ngoài sân có 120, nên Tầng 1 bán được nhiều vé hơn cũng chưa phải là chạy hơn. Số vé và số tiền vẫn nằm cùng dòng.

**Hai bộ lọc đều chọn suất diễn,** nên mọi con số trên trang nói về cùng một nhóm suất. Biểu đồ theo ngày tính theo ngày mua, gồm các vé của nhóm suất đó trong 30 ngày gần nhất.

**Suất đã huỷ không được tính.** Từ 25/12/2026 có huỷ vé và huỷ suất, cách tính nằm ở mục "huỷ vé và huỷ suất" cuối file.

**Biểu đồ vẽ bằng HTML và CSS,** không thêm thư viện, vì chỉ có một loại cột. Kèm một bảng đủ số cho người dùng bàn phím và trình đọc màn hình.

## 24/12/2026, soát vé

**Kiểm tra và ghi "đã dùng" trong cùng một câu `UPDATE`** (`CheckInRepository.markUsed`), có điều kiện `used_at IS NULL`. Hai cửa quét một vé cùng lúc thì PostgreSQL bắt câu sau chờ câu trước rồi kiểm tra lại điều kiện, nên chỉ một câu ghi được. Đọc vé trước rồi mới ghi thì cả hai cửa đều thấy là chưa dùng.

**Phải chọn suất trước khi quét.** Có vậy app mới biết vé nào là của suất khác, và không đốt nhầm vé của suất đó. Cái giá: nhân viên phải chọn lại khi đổi suất.

**Quét xong thì dừng, bấm "Quét vé tiếp" mới đọc vé sau.** Tự đọc tiếp thì nhanh hơn, nhưng màu xanh của người trước còn trên màn hình lúc người sau đưa vé, dễ cho vào nhầm. Các vé vừa quét còn nằm trước camera thì bị bỏ qua cho tới khi trong hình không còn mã nào suốt một giây, để không tự báo "đã dùng" cho chính nó. Nhớ mọi vé vừa quét chứ không chỉ vé sau cùng, vì hai vé hay nằm cạnh nhau trên một màn hình.

**Mất mạng thì báo là chưa rõ, không báo hợp lệ hay giả.** Backend có thể đã ghi rồi mà câu trả lời không về tới. Quét lại sẽ ra "đã dùng" kèm giờ tới từng giây, nhân viên so giờ là biết. Cái giá: một lần như vậy phải nhìn đồng hồ.

**Quản trị và nhân viên soát vé đều soát được.** Nhiều máy đăng nhập chung một tài khoản cùng lúc vẫn đúng. Xem mục "nhân viên soát vé".

**Đọc mã QR bằng thư viện [qr](https://github.com/paulmillr/qr) 0.7.2,** ngay trong trình duyệt, không gửi hình đi đâu. Trình duyệt có sẵn `BarcodeDetector` nhưng [không phải máy nào cũng có](https://caniuse.com/mdn-api_barcodedetector), nên dùng một cách đọc cho mọi máy. Thư viện không kéo theo thư viện nào khác, giấy phép MIT hoặc Apache 2.0.

**Có thêm nút chụp ảnh mã QR.** Trình duyệt chỉ cho trang dùng camera khi mở bằng https hoặc ngay trên máy chạy app ([MDN](https://developer.mozilla.org/docs/Web/API/MediaDevices/getUserMedia)). App chưa đưa lên mạng, nên điện thoại có mở được qua wifi thì cũng là http. Nút này mở ứng dụng camera của điện thoại rồi đọc tấm ảnh, nên không bị chặn.

**In mã thành chữ dưới mã QR trên vé.** Màn hình vỡ hay camera hỏng thì vẫn gõ được. Ai thấy dòng này thì cũng như thấy mã QR, nên không lộ thêm gì.

## 24/12/2026, nhớ sẵn sơ đồ ghế

**Backend nhớ sẵn sơ đồ đã đổi thành JSON và đã nén, nhưng lần nào cũng hỏi database một câu xem phòng có vừa được lưu lại không.** Bỏ luôn câu hỏi đó thì nhanh hơn một chút, nhưng phải tự xoá bản nhớ mỗi khi lưu, quên một chỗ hay chạy hai backend là người mua thấy sơ đồ cũ.

**Nhận ra phòng vừa được lưu bằng dấu của PostgreSQL** (`xmin` và `ctid` của dòng trong bảng `venues`), không dùng `layout_revision`. Số đó không tăng khi đổi tên phòng hay chấm lại điểm. Cái giá: sửa thẳng bảng `seats` hay `seat_views` bằng SQL thì API vẫn trả bản cũ, tới khi phòng được lưu lại hoặc backend khởi động lại.

**Trình duyệt được cất sơ đồ nhưng phải hỏi lại mỗi lần (`no-cache` và `ETag`).** Chưa đổi thì backend chỉ trả lời "vẫn vậy" (304). Cho dùng luôn trong vài phút khỏi hỏi thì ban tổ chức chỉnh xong người mua chưa thấy.

**Chỉ nén sơ đồ, vì nén được một lần dùng mãi.** Đã thử bật nén cho mọi API: câu trả lời ghế trống có 81 byte cũng bị nén, thành 98 byte, và backend tốn sức hơn. Bảng giá 63 KB lúc đó vẫn gửi nguyên, nay đã nén, xem mục 25/12/2026.

## 24/12/2026, dọn giao diện

**Nhãn chỉ dành cho cái khác thường.** Suất nào cũng ghi "còn 150 ghế", đơn nào cũng ghi "Đã thanh toán" thì mắt lướt qua luôn cả dòng cần để ý. Nên suất còn từ 20 ghế trở lên không ghi số ghế, và bảng quản trị chỉ ghi trạng thái ở đơn lỗi, suất đã diễn, suất đã huỷ. Trình đọc màn hình vẫn đọc đủ. Cái giá: người mua không biết suất nào còn thật nhiều ghế cho tới khi mở sơ đồ.

**Mỗi trang một màn chờ, đặt sẵn ở `SiteLayout`.** Trang cần đăng nhập phải chờ hai lần: hỏi xem ai đang đăng nhập, rồi tải dữ liệu. Để mỗi lần chờ tự vẽ thì màn hình chớp hai kiểu. Nay trang chỉ báo "đang tải" (`Loading`, `RoomLoading`), còn hình thì nằm một chỗ nên đứng yên. Trang chọn ghế tải luôn phần vẽ 3D trong lúc chờ dữ liệu.

**Dòng nhắc giữ ghế nằm dưới đáy màn hình, không nằm trên đầu.** Phải hỏi máy chủ mới biết có dòng này hay không, nên nằm trên đầu thì cả trang bị đẩy xuống. Cái giá: nó che một dải ở đáy, nên cuối trang chừa thêm chỗ trống.

**Bấm được cả dòng trong bảng thống kê bằng một hàm nhỏ, không phủ link lên dòng.** Cách phủ link cần `position: relative` trên `<tr>`, thứ mà Safari từng làm sai ([WebKit 240961](https://bugs.webkit.org/show_bug.cgi?id=240961)). Link ở tên sự kiện vẫn còn cho bàn phím và mở tab mới.

**Tổng tiền nằm ngay trên nút thanh toán, và chỉ ghi một lần.** Trước đó nó nằm ở cuối danh sách ghế và lặp lại trong nút. Trên điện thoại hai chỗ cách nhau gần nửa màn hình.

## 24/12/2026, nhân viên soát vé

**Thêm vai trò `STAFF`, không làm bảng phân quyền chi tiết.** App chỉ cần tách đúng một việc là soát vé. Mỗi người có một vai trò, nên nhân viên vẫn mua vé cho mình được như người mua.

**Mặc định là cấm.** Trong `SecurityConfig`, cả `/api/admin/**` chỉ dành cho quản trị, riêng hai đường soát vé mở thêm cho nhân viên. API quản trị thêm sau này tự động bị chặn, và có test đi qua mọi API quản trị để canh.

**Trang chọn suất có API riêng, `/api/admin/sessions/at-door`.** Trước đó nó dùng chung API với trang quản trị, câu trả lời có cả doanh thu. Giấu ở giao diện thì mở công cụ của trình duyệt vẫn thấy. Nhân viên vẫn biết số vé đã bán của từng suất, vì cần để biết còn bao nhiêu người chưa vào.

**Nhân viên tự tạo tài khoản, quản trị nhập email để cấp quyền.** Quản trị không phải đặt rồi gửi mật khẩu cho ai. Email chưa có tài khoản thì từ chối, không giữ quyền chờ sẵn, vì app không xác minh email: người lạ đăng ký trước bằng email đó là thành nhân viên. Cũng vì vậy, quản trị chỉ nên cấp sau khi nhân viên báo đã tạo xong.

**Cấp hay gỡ quyền đều đăng xuất người đó.** Vai trò được chép vào phiên lúc đăng nhập, giống cách đang làm với quản trị. Cái giá: vừa được cấp quyền thì phải đăng nhập lại. Người đang đăng nhập dở lúc bị gỡ thì chưa có phiên để xoá, nên mỗi lần nhân viên hay quản trị gọi, `CurrentRoleFilter` hỏi lại vai trò trong database, khác đi thì đăng xuất. Tốn thêm một câu hỏi theo khoá chính, người mua thì không tốn.

**Không cấp được quyền quản trị ở trang này.** Quản trị vẫn chỉ lấy từ `.env`.

## 24/12/2026, hàng chờ lúc mở bán

**Hàng chờ nằm trong PostgreSQL, không dùng Redis.** Mỗi người mỗi suất một dòng trong `queue_entries`. Trên máy cloud, 400 người hỏi dồn dập thì backend trả lời khoảng 1.500 lần mỗi giây, đủ cho chừng 6.000 người chờ nếu mỗi người hỏi 4 giây một lần (tính ra, chưa đo với 6.000 người).

**Không có ai gọi tên, chính lần hỏi của người đứng đầu cho người đó vào.** Có một việc chạy nền gọi người kế tiếp thì nhanh hơn vài giây, nhưng sẽ gọi cả người đã đóng trang, và chỗ đó bỏ không 10 phút. Cái giá: mỗi chỗ vừa trống phải chờ tới lần hỏi kế tiếp, nhiều nhất 4 giây.

**Đếm số người ở trong sau khi đã khoá dòng của suất, bằng một câu riêng.** Đếm cùng câu với khoá thì PostgreSQL vẫn dùng dữ liệu lúc chưa khoá, và hai người cùng thấy còn một chỗ. Người còn đứng xa thì không cần khoá, nên hàng dài không làm nghẽn.

**Tới trước vào trước,** giống [Cloudflare Waiting Room](https://developers.cloudflare.com/waiting-room/about) khi để mặc định. Bốc thăm người tới trước giờ mở bán thì công bằng hơn với người mạng chậm, nhưng lúc đó app chưa có giờ mở bán. Từ 25/12 thì đã có, xem mục "giờ mở bán" ở cuối.

**Đang giữ ghế cũng tính là ở trong.** Nhờ vậy hết 10 phút chọn mà đã giữ ghế thì vẫn trả tiền được. Lâu nhất là 20 phút: giữ ghế vào giây cuối rồi giữ hết 10 phút.

**Chỗ trong hàng gắn với tài khoản.** Mở nhiều tab hay đổi máy vẫn là một chỗ. Cái giá: khách phải đăng nhập trước khi xem ghế.

**Đi vắng quá 2 phút thì bị vượt qua, nhưng không mất chỗ.** Tab ẩn lâu thì [Chrome](https://developer.chrome.com/blog/timer-throttling-in-chrome-88/) chỉ cho hỏi mỗi phút một lần, nên mức này không được ngắn hơn.

**Hết lượt thì phải bấm mới xếp hàng lại.** Tự xếp lại thì một trang bỏ quên cứ vào rồi ra cả đêm, chiếm chỗ của người khác.

**Không đoán còn chờ bao nhiêu phút.** Người mua nhanh chậm khác nhau, đoán sai thì tệ hơn là không nói. Trang chờ chỉ ghi số người đứng trước.

## 25/12/2026, phóng to khi ngồi thử

**Lúc mới ngồi xuống vẫn 60 độ dọc, muốn gần cỡ ngoài đời thì tự phóng to** (Bảo chọn). Màn hình phẳng không vừa rộng vừa to như mắt thật được. Mở ra đã phóng to thì sân khấu to hơn, nhưng ghế hàng đầu không thấy trọn màn chiếu, kể cả trên laptop.

**Phóng hết cỡ là 27 độ dọc, bằng ống kính 50 mm.** Đúng cỡ ngoài đời trên laptop thì phải khoảng 19 độ, lúc đó gần như chỉ còn sân khấu. [Cooper, Piazza và Banks (2012)](https://pmc.ncbi.nlm.nih.gov/articles/3440305) thấy ảnh chụp ống kính ngắn, xem từ quá xa, trông sâu hơn thật, và khuyên dùng khoảng 50 mm cho ảnh in từ 35 cm trở lên.

**Thu nhỏ hết cỡ là 95 độ ngang,** vừa đủ để ghế nào của rạp phim mẫu cũng thấy trọn màn chiếu. Rộng nữa thì hai mép hình bị kéo méo.

**Đổi ghế thì giữ mức phóng, đứng dậy thì trở lại.** Hai ghế nhìn ở hai mức phóng khác nhau thì không so được ghế nào gần hơn.

## 25/12/2026, gửi link ghế cho bạn bè

**Link ghi thẳng số ghế, không lưu gì trong database.** Dạng `/sessions/12?seats=340,341&view=341`. Không cần đăng nhập, không có gì để dọn, và không lộ người gửi là ai. Cái giá: không thu hồi được link đã gửi, và ban tổ chức xoá ghế thì link trỏ vào chỗ trống, khi đó app nói rõ.

**Ghế trong link không tự vào lựa chọn của người mở.** Người gửi thường đã giữ ghế đó, tự chọn thì bạn bè chỉ thấy báo "có người khác lấy" rồi mất luôn ghế cần xem. Người mở link cũng hay muốn chọn ghế bên cạnh hơn. Cái giá: muốn lấy đúng ghế đó thì phải bấm thêm một cái.

**Bấm lùi hay đứng dậy thì bỏ phần `view` khỏi địa chỉ.** Không bỏ thì tải lại trang hay đăng nhập xong lại bị đưa vào ghế lần nữa.

## 25/12/2026, tìm và lọc sự kiện

**Lọc ngay trong trình duyệt, backend chỉ gửi đủ ngày và giá của từng suất.** Năm sự kiện mẫu với 52 suất là 4 KB. Lọc ở backend thì mỗi chữ gõ vào là một lần hỏi database, còn tìm không dấu phải cài thêm phần mở rộng `unaccent` của PostgreSQL. Cái giá: có vài nghìn suất thì trang chủ nặng dần, lúc đó nên chuyển sang lọc ở backend và chia trang.

**Ngày và giá phải khớp trong cùng một suất.** Lọc riêng từng điều kiện thì phim có suất rẻ hôm nay và suất đắt ngày mai vẫn hiện ra khi tìm "vé rẻ ngày mai".

**Bộ lọc nằm trên địa chỉ trang, nhưng không thêm bước vào lịch sử.** Thử năm kiểu lọc thì bấm lùi một cái vẫn ra khỏi trang chủ, còn từ trang sự kiện lùi về thì bộ lọc còn nguyên.

**Ô tìm tự giữ chữ đang gõ, React không ghi đè.** Địa chỉ trang đổi trễ hơn phím gõ một nhịp. Ghi ngược chữ từ địa chỉ vào ô lúc bộ gõ tiếng Việt đang ghép dấu thì dễ mất chữ.

**Dùng ô chọn có sẵn của trình duyệt, chỉ liệt kê những ngày có suất.** Trên điện thoại nó mở bảng chọn quen thuộc của máy, và không ai chọn trúng ngày trống.

## 25/12/2026, mã giảm giá

**Khoá dòng của mã trong lúc trả tiền, rồi mới xem còn lượt không.** Đếm trước rồi mới ghi thì hai người cùng thấy còn một lượt. Cái giá: những người trả tiền bằng cùng một mã phải chờ nhau từng người một, người không dùng mã thì không bị ảnh hưởng. Code có lỗi thì database vẫn chặn, vì cột `used` không được lớn hơn `max_uses`.

**Khoá mã sau người dùng và ghế.** Mỗi lần trả tiền chỉ khoá một mã, nên không có chuyện hai giao dịch chờ nhau mãi.

**Trả tiền xong mới tính lượt, lúc bấm "Áp dụng" thì chưa.** Giữ chỗ từ lúc áp dụng thì người bỏ dở sẽ chiếm lượt của người khác. Cái giá: mã có thể hết đúng lúc bấm trả tiền. Khi đó không có đơn nào, ghế vẫn giữ, trang ghi rõ lý do và tính lại theo giá gốc.

**Mỗi tài khoản dùng mỗi mã một lần.** Không có luật này thì một người mua nhiều lần là hết lượt của mọi người. Một người lập nhiều tài khoản thì vẫn lách được.

**Backend tự tính tiền giảm.** Trang web gửi mã và số tiền đang hiện, số tiền lệch với backend thì bị từ chối. Phần trăm lẻ thì làm tròn xuống. Giảm nhiều hơn giá vé thì đơn 0 đồng.

**Đơn ghi cả tiền gốc, tiền giảm, tiền thật thu, và mỗi vé ghi giá với phần giảm của nó.** Phần giảm chia theo giá vé, cộng lại đúng bằng tiền giảm của đơn, không lệch đồng nào. Nhờ vậy huỷ một vé thì biết phải hoàn đúng bao nhiêu, kể cả khi ghế đã bán lại. Doanh thu ở mọi nơi là tiền thật thu.

**Chỉ ngừng mã được, không sửa và không xoá.** Đơn cũ phải còn chỉ được tới đúng mã đã dùng. Tạo nhầm thì ngừng rồi tạo mã tên khác.

**Nhập mã không có thật quá 20 lần trong 10 phút thì phải chờ,** để không ai dò ra mã bằng cách thử hàng loạt. Mã có thật thì không tính vào số lần này.

## 25/12/2026, tải Excel và trả vé quét nhầm

**Chỉ quản trị trả được vé.** Vé trả rồi thì cho được một người nữa vào. Nhân viên mà tự trả được thì quét một vé, trả lại, rồi cho người khác vào bằng ảnh chụp của chính vé đó, và số người đã vào vẫn trông đúng. Cái giá: quét nhầm thì nhân viên phải báo số vé cho quản trị.

**Trả vé và ghi nhật ký nằm trong cùng một câu lệnh** (`TicketReturnRepository.giveBack`), nên không có lần trả nào mà không để lại dấu. App không có chỗ nào sửa hay xoá nhật ký. Lý do là bắt buộc. Muốn biết ai hay quét nhầm thì phải biết ai đã quét, nên từ nay mỗi lần quét ghi luôn tài khoản đang soát.

**Phải gửi kèm giờ của lần quét nhầm.** Lúc quản trị đang xem thì vé có thể đã được trả rồi khách thật đi vào. Chỉ gửi số vé thì lần vào thật đó bị xoá mất.

**Vé từng được trả mà quét lại thì vẫn cho vào, nhưng màn hình có ghi giờ trả.** Người ở cửa thấy vậy thì hỏi khách thêm một câu được.

**File Excel do backend làm, lấy đúng các con số của trang thống kê** (`SalesStatsRepository.find`), không có câu tính riêng. Sau này đổi cách tính doanh thu thì file tự đúng theo. Không dùng CSV vì Excel hay đọc sai dấu tiếng Việt và ngày tháng, và tên sự kiện bắt đầu bằng dấu "=" bị chạy như công thức.

**Dùng thư viện [fastexcel](https://github.com/dhatim/fastexcel) 0.20.4, không dùng Apache POI.** App chỉ cần ghi vài bảng, POI thì kéo theo nhiều thư viện. Bộ đóng gói của fastexcel làm ra file mà LibreOffice không mở được ([opczip 10](https://github.com/rzymek/opczip/issues/10)), nên file được đóng gói lại bằng bộ nén có sẵn của Java.

## 25/12/2026, nhớ sẵn bảng giá

**Nhận ra giá đổi bằng một dấu tính từ chính các giá đang lưu,** không bằng dấu của dòng `venues` hay `event_sessions`. PostgreSQL băm từng cặp ghế và giá rồi cộng lại, mất 0,25 ms cho 2.059 ghế, còn đọc cả bảng giá mất 0,65 ms chưa kể đổi thành JSON. Dấu của một dòng thì chỉ mất 0,04 ms, nhưng nơi nào đổi giá cũng phải nhớ ghi lại dòng đó, quên một chỗ là người mua thấy giá cũ. Còn một trường hợp không ai ghi gì cả: ghế đang giữ theo giá cũ mà hết giờ thì tự về giá mới.

**Chỉ nhớ giá, không nhớ ghế nào còn trống.** Tình trạng ghế nằm ở API riêng và hỏi database mỗi lần.

**Sơ đồ và bảng giá dùng chung một chỗ nhớ (`JsonCache`).** Nhiều nhất 200 bản cho mỗi loại, quá thì bỏ hết rồi nhớ lại, để suất đã diễn không nằm mãi trong bộ nhớ.

## 25/12/2026, tạo sự kiện và suất diễn trên web

**Vẫn giữ các file sự kiện mẫu, và nhớ cái gì đã sửa trên web** (`managed_on_web`). File mở suất mới mỗi lần khởi động, nên lúc nào bật app cũng có suất để demo. Bỏ hẳn file thì sau ba tuần app trống trơn. Cái giá: có hai nguồn suất diễn, nên suất mẫu bị dời hay xoá phải ghi vào `dropped_showtimes`, không thì lần sau file lại mở ra.

**Suất trong file mà vướng suất tạo trên web thì bỏ qua suất trong file.** Trước đây cứ chồng giờ là backend dừng. Lịch trong file lặp lại mỗi ngày, nên để vậy thì tạo một suất cho tuần sau là vài hôm nữa app không khởi động được.

**Đã có người giữ ghế hoặc đặt vé thì không đổi giờ, đổi phòng hay xoá.** App chưa gửi được email báo cho người mua. Đơn thanh toán lỗi cũng tính, vì đơn đó còn trỏ tới suất. Cái giá: phải chờ người ta bỏ giữ, hoặc huỷ suất khi có chức năng đó.

**Khoá bảng `event_sessions` lúc sửa lịch, để mỗi lúc chỉ một người sửa.** Database chỉ tự chặn hai suất trùng đúng giờ bắt đầu, còn 10:00 với 10:05 thì không. Thêm suất không khoá ghế nên không cản ai đang giữ ghế. Sửa hay xoá một suất thì có, chừng vài chục mili giây.

**Mỗi suất có số `revision` riêng.** Trang chọn ghế trước đây chỉ biết tải lại khi sơ đồ sân đổi. Nay đổi giá của một suất thì chỉ trang của suất đó tải lại.

**Phòng thêm khu mới mà suất đặt giá riêng chưa có giá cho khu đó thì lấy giá của sân,** không có nữa thì lấy giá cao nhất của suất. Dừng app lại để hỏi thì khách của mọi suất khác cũng không mua được, còn lấy giá thấp thì bán hớ.

**Giờ diễn gõ bằng chữ, như "10:00, 19:30".** Ô giờ có sẵn của trình duyệt chỉ nhận một giờ, và máy đặt tiếng Anh thì hiện AM, PM.

## 25/12/2026, trang đo chọn ghế 3D so với 2D

**Dùng lại đúng trang chọn ghế, chỉ khoá cách xem.** Viết một trang riêng cho thí nghiệm thì đo trang đó chứ không đo app. `Venue` nhận thêm `study`: ẩn nút đổi cách xem, nút tư vấn, và ở lượt 2D thì ẩn mọi đường sang 3D.

**Phòng trống, giá ghi thẳng trong code, không gắn với suất nào.** Suất thật có thể bị mua ghế hay đổi giá giữa chừng, khi đó người trước và người sau làm hai đề khác nhau. Cái giá: đổi giá sự kiện mẫu thì trang này vẫn giữ giá cũ, đó là chủ ý.

**Số liệu nằm trong trình duyệt, không vào database.** Mọi người đo trên một máy, nên không cần bảng mới, không có API để người lạ gửi số liệu rác, và không có gì phải bảo mật. Cái giá: xoá dữ liệu trình duyệt là mất, nên sau mỗi người phải tải file về.

**Làm xong cả bài mới lưu câu trả lời.** Ai dừng giữa chừng là rút lại đồng ý, nên app chỉ đếm là có một lần bỏ dở.

**Không hiện đồng hồ và không báo làm sai.** Thấy đồng hồ thì người ta vội, được báo sai thì rút kinh nghiệm cho việc sau, cả hai đều làm lệch kết quả.

## 25/12/2026, giờ mở bán

**Chặn theo giờ của database, trình duyệt chỉ nhận còn bao nhiêu mili giây.** Đồng hồ máy khách sai hay bị chỉnh thì cũng không giữ được ghế sớm. Đồng hồ đếm ngược chỉ để xem, đếm xong thì hỏi lại backend.

**Không có việc chạy nền nào "mở bán".** Suất mở hay chưa được tính ngay lúc hỏi, bằng cách so `sale_opens_at` với giờ hiện tại. Backend tắt đúng lúc mở bán, bật lại là đang bán.

**Được xếp hàng trước giờ mở bán, và tới giờ thì bốc thăm.** Có ba cách:

| Cách | Vì sao |
|---|---|
| Không cho xếp hàng trước | Không chọn. Đúng giờ mọi người cùng bấm, ai mạng nhanh hoặc dùng bot thì đứng đầu. Đó chính là cảnh hàng chờ sinh ra để tránh |
| Cho xếp trước, tới trước đứng trước | Không chọn. Người ta phải mở trang từ nhiều giờ, nhiều ngày trước, bot thì làm việc đó dễ nhất |
| Cho xếp trước, tới giờ bốc thăm | Chọn. Ai có mặt lúc mở bán thì cơ hội như nhau, ai tới sau giờ mở bán thì xếp tiếp ở cuối |

[Queue-it](https://queue-it.com/blog/first-in-first-out-randomization/) cũng làm vậy. Cái giá: người mở trang sớm nhất không được lợi gì, nên trang chờ nói rõ là vào sớm hay muộn đều như nhau. Một người nhiều tài khoản thì vẫn có nhiều lá thăm.

**Phải còn mở trang lúc mở bán thì lá thăm mới tính.** Ai vắng quá 2 phút tính tới giờ mở bán thì khi quay lại phải xếp ở cuối. Không có luật này thì ghé qua một lần từ tuần trước cũng được đứng trước người đang chờ. Quản trị bỏ hẹn để bán ngay thì cũng tính như vậy, lấy lúc bấm lưu làm giờ mở bán.

**Bốc thăm lúc vào hàng chứ không phải đúng giờ mở bán.** Mỗi người nhận một số âm ngẫu nhiên, và không ai biết số của mình trước giờ mở bán. Kết quả giống bốc chung một lần, mà không phải sửa hàng nghìn dòng vào đúng giây đông nhất.

**Suất không có hàng chờ thì trước giờ mở bán vẫn xem được phòng, chọn sẵn ghế và nhờ tư vấn.** Xem trước 3D là điểm mạnh của app, và người đã chọn sẵn thì tới giờ chỉ việc bấm. Suất có hàng chờ thì chưa ai được xem ghế, giống lúc đang bán.

**Chưa mở bán trả 409, đã ngừng bán trả 410.** Một bên chờ là được, một bên thì không bao giờ nữa.

**Suất chưa mở bán vẫn hiện ở trang chủ và trong bộ lọc, kèm giờ mở bán.** Giấu đi thì khách không biết mà chờ. Vì vậy tiêu đề trang chủ đổi từ "Đang mở bán" thành "Sự kiện sắp diễn".

**Đã có người giữ ghế hoặc đặt vé thì không đổi giờ mở bán.** Không thì có người đã mua xong mà suất lại thành chưa mở bán. Chưa có ai thì dời được, và hàng chờ của suất đó làm lại từ đầu.

## 25/12/2026, huỷ vé và huỷ suất

**Khách tự huỷ được tới 2 tiếng trước giờ diễn** (`seatscape.cancellation.before-start`). Muộn hơn nữa thì ghế trả lại khó bán. [Cineworld](https://help.cineworld.co.uk/support/solutions/articles/103000314202-how-do-i-cancel-my-booking-) và [Picturehouse](https://help.picturehouses.com/support/solutions/articles/103000339509-how-do-i-cancel-my-ticket-and-get-a-refund-) ở Anh cũng lấy mốc 2 tiếng, [Hoyts](https://support.hoyts.com.au/hc/en-us/articles/217685387-Swap-or-Refund-an-Online-Booking) ở Úc là 30 phút. Đã tìm chính sách của CGV nhưng không ra trang nào ghi rõ.

**Tiền hoàn của một vé là `price - discount` của chính vé đó,** tức đúng số đã trả sau khi giảm. Phần giảm đã chia sẵn cho từng vé lúc mua, nên huỷ một phần đơn cũng không phải tính lại, và cộng tiền hoàn của mọi vé thì đúng bằng tiền của đơn. Không lưu thêm cột tiền hoàn, vì hai chỗ cùng ghi một số thì có ngày lệch nhau.

**Huỷ hết vé của đơn thì lượt dùng mã giảm giá được trả lại, huỷ một phần thì chưa.** Vé còn lại vẫn đang hưởng phần giảm, nên lượt đó vẫn đang được dùng. Ban tổ chức huỷ suất thì cũng trả lượt, vì khách không có lỗi. Không ai lợi dụng được: tiền hoàn đã trừ phần giảm rồi.

**Huỷ được hết các vé đã chọn, hoặc không vé nào.** Có một vé vừa vào cửa thì cả lần bấm bị từ chối và nói rõ lý do. Huỷ một nửa rồi báo lỗi thì khách không biết mình còn vé nào.

**Bấm huỷ lại vé đã huỷ thì trả 200 kèm đơn, không báo lỗi.** Mất mạng thì cứ bấm lại, tiền chỉ hoàn một lần. Cách này không cần mã chống gửi lặp như lúc mua, vì mỗi vé chỉ chuyển từ còn hiệu lực sang đã huỷ đúng một lần.

**Khoá theo thứ tự người dùng, ghế, vé, mã giảm giá.** Cửa soát vé và nút huỷ cùng đụng một vé thì PostgreSQL bắt một bên chờ, bên sau đọc lại và thấy vé đã dùng hoặc đã huỷ. Không có cảnh vừa được hoàn tiền vừa vào được cửa. Bỏ bước khoá ghế thì test báo ngay là khách và quản trị chờ nhau mãi.

**Suất bị huỷ thì hoàn cả vé đã vào cửa.** Suất không diễn thì ai cũng phải được hoàn. Vé đã vào cửa thì chỉ chủ vé là không tự huỷ được.

**Tiền tự hoàn, khách không phải bấm gì.** [Ticketmaster](https://help.ticketmaster.com.au/hc/en-au/articles/20576151073041-What-happens-if-my-event-is-cancelled) cũng làm vậy khi sự kiện bị huỷ.

**Huỷ suất bắt buộc ghi lý do, và chỉ huỷ được trước giờ diễn.** Lý do hiện cho khách ở trang chọn ghế, trang trả tiền và trang đơn. Ai tự huỷ hết vé từ trước thì đơn không nhắc tới chuyện suất bị huỷ.

**Huỷ khác với xoá.** Xoá dành cho suất tạo nhầm mà chưa ai đụng tới, xoá là mất hẳn. Huỷ thì suất, đơn và vé vẫn còn để tra lại, và không mở bán lại được.

**Suất đã huỷ trả phòng lại.** Ràng buộc "mỗi phòng mỗi giờ một suất" giờ chỉ tính suất chưa huỷ. Suất mẫu bị huỷ thì được ghi vào `dropped_showtimes`, để lần khởi động sau file mẫu không mở lại đúng suất đó.

**Doanh thu theo ngày trừ vào ngày mua, không phải ngày huỷ.** Như vậy tổng các ngày luôn khớp với tổng các suất, và không có ngày nào doanh thu âm. Cái giá: số của một ngày cũ có thể giảm khi có người huỷ. Tổng tiền đã hoàn thì hiện riêng, tính cả suất bị huỷ.
