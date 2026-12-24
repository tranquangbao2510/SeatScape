# Sơ đồ hệ thống

Vẽ theo code ngày 25/12/2026, database ở bản V19. Lý do của từng lựa chọn nằm trong [DECISIONS.md](DECISIONS.md).

## Kiến trúc

```mermaid
flowchart TB
  subgraph browser["Trình duyệt"]
    ui["React, TypeScript<br/>sự kiện, thanh toán, vé, quản trị"]
    scene["Phòng 3D<br/>Three.js, React Three Fiber"]
    map["Sơ đồ 2D<br/>SVG"]
    ui --> scene
    ui --> map
  end

  subgraph backend["Backend Spring Boot"]
    account["account<br/>đăng nhập, phân quyền"]
    venue["venue<br/>sinh ghế, chấm điểm ghế"]
    event["event<br/>sự kiện, suất, giờ mở bán, hàng chờ, giữ ghế, chỉnh sơ đồ"]
    order["order<br/>đơn, vé, mã QR, mã giảm giá, huỷ vé, soát vé"]
    advisor["advisor<br/>tìm nhóm ghế theo bộ lọc"]
    order --> event
    event --> venue
    advisor --> event
  end

  files["File JSON trong repo<br/>phòng, sự kiện, công thức điểm"]
  db[("PostgreSQL 17<br/>nguồn đúng duy nhất về ghế")]
  gemini["Gemini<br/>đổi câu nói thành bộ lọc"]

  browser -->|"/api, cookie phiên"| backend
  files -->|"đọc lúc khởi động"| backend
  backend -->|"SQL"| db
  advisor -.->|"tắt được"| gemini
```

- **3D, 2D, chấm điểm và đặt vé dùng chung một danh sách ghế.** Backend sinh ghế từ cấu hình rồi lưu vào database, giao diện chỉ vẽ lại.
- **Gemini chỉ nhận một câu và trả về bộ lọc.** Nó không thấy ghế, giá hay tài khoản. Chọn ghế là việc của thuật toán trong `advisor`. Tắt Gemini thì mất ô gõ câu, bộ lọc vẫn chạy.
- Lúc phát triển, Vite chuyển các lời gọi `/api` sang backend nên trình duyệt chỉ thấy một địa chỉ. Chưa triển khai lên mạng.

## Dữ liệu

```mermaid
erDiagram
  venues ||--o{ seats : "có"
  seats ||--o| seat_views : "được chấm điểm"
  events ||--o{ event_sessions : "có suất"
  venues ||--o{ event_sessions : "diễn ở"
  event_sessions ||--o{ session_seats : "mở bán"
  event_sessions ||--o{ queue_entries : "có hàng chờ"
  users ||--o{ queue_entries : "xếp hàng"
  seats ||--o{ session_seats : "theo từng suất"
  users |o--o{ session_seats : "đang giữ"
  users ||--o{ orders : "đặt"
  event_sessions ||--o{ orders : "thuộc suất"
  orders |o--o{ session_seats : "đã mua"
  orders ||--o{ tickets : "gồm"
  discount_codes |o--o{ orders : "giảm cho"
  session_seats ||--o{ tickets : "xuất vé"
  tickets ||--o{ ticket_returns : "quét nhầm, trả lại"

  venues {
    text code UK
    text type
    jsonb layout_config "cấu hình sinh ra ghế"
    jsonb section_prices "chỉ có ở sân chỉnh được"
    int layout_revision
  }
  seats {
    text section "khu"
    text row_label
    int seat_number
    float x "mét"
    float y "độ cao sàn"
    float z
    float yaw "hướng ghế"
    int segment_no "đoạn giữa hai lối đi"
    bool is_active
  }
  seat_views {
    float distance
    float off_axis_angle
    float elevation_angle
    int c_value_mm "độ thoáng tầm nhìn"
    int score "0 đến 100"
    text formula_version
  }
  events {
    text code UK
    text title
    text type
    boolean managed_on_web "file không ghi đè"
  }
  event_sessions {
    timestamptz starts_at
    timestamptz sale_opens_at "trống là bán ngay"
    text status "ON_SALE, CANCELLED"
    text cancel_reason "khách đọc được"
    timestamptz cancelled_at
    bigint cancelled_by FK
    boolean managed_on_web "file không ghi đè"
    jsonb prices "giá đặt trên web"
    int max_inside "trống là không có hàng chờ"
  }
  queue_entries {
    bigint place "nhỏ đứng trước"
    timestamptz seen_at "hỏi lần cuối"
    timestamptz admitted_until "được chọn ghế tới lúc nào"
  }
  session_seats {
    bigint price "đồng"
    text status "AVAILABLE, HELD, SOLD"
    bigint held_by FK
    timestamptz hold_expires_at
    bigint order_id FK
  }
  users {
    text email UK
    text password_hash "bcrypt"
    text role
  }
  orders {
    text status "PAID, CANCELLED..."
    bigint original_total "đồng, khi chưa giảm"
    bigint discount "được giảm"
    bigint total "thu lúc mua"
    text idempotency_key "duy nhất theo người"
    bigint_array seat_ids
  }
  tickets {
    uuid qr_token UK
    text status "VALID, CANCELLED"
    timestamptz cancelled_at
    bigint cancelled_by FK "khách hoặc quản trị"
    bigint price "khi chưa giảm"
    bigint discount "phần được giảm"
    timestamptz used_at "lúc vào cửa"
    bigint used_by FK "ai soát"
  }
  ticket_returns {
    timestamptz used_at "lần quét nhầm"
    bigint used_by FK "ai quét"
    bigint returned_by FK "quản trị nào trả"
    text reason
  }
  discount_codes {
    text code UK
    text kind "PERCENT, AMOUNT"
    bigint value
    date last_day "dùng tới hết ngày"
    int max_uses
    int used "không quá max_uses"
    bool is_stopped
  }
```

Sơ đồ chỉ ghi các cột chính, và bỏ hai bảng `spring_session` giữ phiên đăng nhập, bảng `dropped_showtimes` nhớ các suất mẫu đã dời, xoá hoặc huỷ. Mỗi suất có sẵn một dòng `session_seats` cho từng ghế, nên lúc giành ghế luôn có dòng để khoá.

Hai ràng buộc chặn bán trùng ngay trong database:

- Mỗi cặp suất và ghế chỉ có một dòng `session_seats`.
- Mỗi cặp suất và ghế chỉ có một vé còn hiệu lực trong `tickets`.

## Giữ ghế

### Trạng thái của một ghế trong một suất

```mermaid
stateDiagram-v2
  state "Còn trống (AVAILABLE)" as free
  state "Đang giữ (HELD)" as held
  state "Đã bán (SOLD)" as sold
  [*] --> free
  free --> held: giữ ghế, tối đa 10 phút
  held --> free: bỏ giữ, hoặc hết giờ
  held --> held: thanh toán bị từ chối
  held --> sold: thanh toán thành công
  sold --> free: huỷ vé, hoặc huỷ suất
  sold --> [*]
```

Hết giờ thì không cần ai dọn: mọi câu SQL đều so `hold_expires_at` với giờ của database, quá hạn là tính như còn trống. Chính người vừa giữ hết giờ phải chờ 1 phút mới giữ lại được ghế đó.

### Hai người giành cùng một ghế

```mermaid
sequenceDiagram
  actor A as Người A
  actor B as Người B
  participant API as Backend
  participant DB as PostgreSQL

  A->>API: giữ ghế C7, C8
  B->>API: giữ ghế C8, C9
  API->>DB: A: khoá dòng người dùng, rồi khoá C7, C8 theo seat_id
  API->>DB: B: khoá dòng người dùng, rồi xin khoá C8, C9
  Note over DB: C8 đang bị khoá, giao dịch của B phải chờ
  API->>DB: A: cả hai ghế còn trống, đổi thành HELD, COMMIT
  API-->>A: 200, đã giữ, còn 10 phút
  Note over DB: Khoá được thả, B đọc thấy C8 đã HELD
  API->>DB: B: ROLLBACK, không giữ ghế nào, kể cả C9
  API-->>B: 409, kèm danh sách ghế đã mất (C8)
```

- **Được hết hoặc không được ghế nào,** vì cả nhóm nằm trong một giao dịch.
- **Ai cũng khoá theo cùng một thứ tự** (người dùng, rồi ghế theo `seat_id` tăng dần) nên không có cảnh hai bên chờ nhau mãi.
- Lúc trả tiền cũng khoá theo thứ tự đó, kiểm tra lại ghế còn được giữ, rồi tạo đơn, đổi ghế sang `SOLD` và xuất vé trong một giao dịch. Gửi lại cùng `idempotency_key` thì nhận lại đơn cũ.

- Huỷ vé cũng khoá người dùng, rồi ghế, rồi mới tới vé. Huỷ cả suất thì khoá hết bảng ghế trước. Cùng một thứ tự nên khách và quản trị bấm huỷ cùng lúc cũng không kẹt.

Code: `backend/src/main/java/com/seatscape/event/HoldRepository.java`, `order/OrderService.java` và `order/CancellationService.java`.

## Hàng chờ lúc mở bán

Chỉ có ở suất mà quản trị bật. Hình vẽ khi chỉ cho một người vào cùng lúc.

```mermaid
sequenceDiagram
  actor A as Người A
  actor B as Người B
  participant API as Backend
  participant DB as PostgreSQL

  A->>API: xếp hàng
  API->>DB: ghi chỗ của A, khoá dòng của suất, đếm người ở trong: 0
  API-->>A: được vào, có 10 phút
  B->>API: xếp hàng
  API->>DB: ghi chỗ của B, khoá dòng của suất, đếm người ở trong: 1
  API-->>B: chưa, còn 0 người đứng trước
  B->>API: giữ ghế luôn
  API-->>B: 403, chưa tới lượt
  A->>API: giữ ghế, trả tiền
  API->>DB: bán ghế và kết thúc lượt của A, cùng một giao dịch
  Note over B: 4 giây hỏi lại một lần
  B->>API: tới lượt chưa
  API-->>B: được vào, trang tự chuyển sang chọn ghế
```

Suất có hẹn giờ mở bán thì trước giờ đó vẫn xếp hàng được, nhưng API chỉ trả lời còn bao lâu nữa mở bán. Mỗi người chờ sẵn được bốc thăm một chỗ là số âm, nên đứng trước mọi người tới sau giờ mở bán, chỗ của người tới sau là số dương tăng dần.

Code: `backend/src/main/java/com/seatscape/event/QueueRepository.java`. Chỗ chặn nằm ở `HoldRepository.java`.
