CREATE TABLE users (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email         text        NOT NULL UNIQUE CHECK (email = lower(email)),
    password_hash text        NOT NULL,
    role          text        NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'ADMIN')),
    created_at    timestamptz NOT NULL DEFAULT now()
);

COMMENT ON COLUMN users.password_hash IS 'Kết quả băm bcrypt, không đổi ngược lại thành mật khẩu được';

-- Hai bảng của Spring Session, giữ các phiên đăng nhập. Chép từ schema-postgresql.sql của
-- Spring Session 4.2.0, chỉ nới principal_name cho vừa email dài nhất (254 ký tự).
CREATE TABLE spring_session (
    primary_id            char(36) NOT NULL PRIMARY KEY,
    session_id            char(36) NOT NULL,
    creation_time         bigint   NOT NULL,
    last_access_time      bigint   NOT NULL,
    max_inactive_interval integer  NOT NULL,
    expiry_time           bigint   NOT NULL,
    principal_name        varchar(254)
);

CREATE UNIQUE INDEX spring_session_ix1 ON spring_session (session_id);
CREATE INDEX spring_session_ix2 ON spring_session (expiry_time);
CREATE INDEX spring_session_ix3 ON spring_session (principal_name);

CREATE TABLE spring_session_attributes (
    session_primary_id char(36)     NOT NULL REFERENCES spring_session (primary_id) ON DELETE CASCADE,
    attribute_name     varchar(200) NOT NULL,
    attribute_bytes    bytea        NOT NULL,
    PRIMARY KEY (session_primary_id, attribute_name)
);

CREATE TABLE events (
    id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code             text    NOT NULL UNIQUE,
    title            text    NOT NULL,
    type             text    NOT NULL CHECK (type IN ('MOVIE', 'CONCERT')),
    description      text    NOT NULL,
    duration_minutes integer NOT NULL CHECK (duration_minutes > 0)
);

COMMENT ON COLUMN events.code IS 'Tên file resources/events/<code>.json đã sinh ra sự kiện';

CREATE TABLE event_sessions (
    id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    event_id  bigint      NOT NULL REFERENCES events (id),
    venue_id  bigint      NOT NULL REFERENCES venues (id),
    starts_at timestamptz NOT NULL,
    status    text        NOT NULL DEFAULT 'ON_SALE' CHECK (status IN ('ON_SALE', 'CANCELLED')),
    UNIQUE (venue_id, starts_at)
);

CREATE INDEX event_sessions_event_id_idx ON event_sessions (event_id, starts_at);

CREATE TABLE orders (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id         bigint      NOT NULL REFERENCES users (id),
    session_id      bigint      NOT NULL REFERENCES event_sessions (id),
    status          text        NOT NULL CHECK (status IN ('PENDING', 'PAID', 'FAILED', 'EXPIRED')),
    total           bigint      NOT NULL CHECK (total >= 0),
    idempotency_key text        NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, idempotency_key),
    -- Để session_seats trỏ được tới đúng cặp đơn và suất.
    UNIQUE (id, session_id)
);

COMMENT ON COLUMN orders.total IS 'Đồng Việt Nam, số nguyên';

-- Giá và trạng thái của từng ghế trong từng suất. Không ON DELETE CASCADE ở khoá ngoại nào: xoá ghế
-- hay suất đã bán vé thì database phải chặn lại.
CREATE TABLE session_seats (
    session_id      bigint NOT NULL REFERENCES event_sessions (id),
    seat_id         bigint NOT NULL REFERENCES seats (id),
    price           bigint NOT NULL CHECK (price >= 0),
    status          text   NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE', 'HELD', 'SOLD')),
    held_by         bigint REFERENCES users (id),
    hold_expires_at timestamptz,
    order_id        bigint,
    PRIMARY KEY (session_id, seat_id),
    -- Ghế của suất này không gắn nhầm vào đơn của suất khác được.
    FOREIGN KEY (order_id, session_id) REFERENCES orders (id, session_id),
    -- Không để có ghế "đang giữ" mà không biết ai giữ tới bao giờ, hay "đã bán" mà không có đơn.
    CHECK ((status = 'HELD') = (held_by IS NOT NULL)),
    CHECK ((status = 'HELD') = (hold_expires_at IS NOT NULL)),
    CHECK ((status = 'SOLD') = (order_id IS NOT NULL))
);

CREATE INDEX session_seats_order_id_idx ON session_seats (order_id) WHERE order_id IS NOT NULL;
CREATE INDEX session_seats_seat_id_idx ON session_seats (seat_id);

COMMENT ON COLUMN session_seats.price IS 'Đồng Việt Nam, số nguyên';

-- Trạng thái thật ngay lúc hỏi: giữ quá hạn là còn trống, dù chưa ai dọn dòng đó.
CREATE VIEW session_seat_states AS
SELECT session_id,
       seat_id,
       price,
       CASE WHEN status = 'HELD' AND hold_expires_at <= now() THEN 'AVAILABLE' ELSE status END AS status
FROM session_seats;
