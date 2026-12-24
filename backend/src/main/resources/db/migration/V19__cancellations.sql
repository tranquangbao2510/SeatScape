-- Khách tự huỷ vé, và quản trị huỷ cả suất. Chưa có tiền thật nào, nên hoàn tiền chỉ là ghi lại.

ALTER TABLE event_sessions
    ADD COLUMN cancel_reason text CHECK (length(cancel_reason) BETWEEN 1 AND 200),
    ADD COLUMN cancelled_at  timestamptz,
    ADD COLUMN cancelled_by  bigint REFERENCES users (id),
    ADD CONSTRAINT event_sessions_cancelled_with_reason CHECK (
      num_nonnulls(cancel_reason, cancelled_at, cancelled_by)
        = CASE status WHEN 'CANCELLED' THEN 3 ELSE 0 END),
    DROP CONSTRAINT event_sessions_venue_id_starts_at_key;

COMMENT ON COLUMN event_sessions.cancel_reason IS 'Vì sao huỷ suất. Khách đọc được';

-- Suất đã huỷ thì trả phòng lại, xếp được suất khác vào đúng giờ đó.
CREATE UNIQUE INDEX event_sessions_one_per_room_and_time_idx
    ON event_sessions (venue_id, starts_at) WHERE status = 'ON_SALE';

ALTER TABLE orders
    DROP CONSTRAINT orders_status_check,
    ADD CONSTRAINT orders_status_check
      CHECK (status IN ('PENDING', 'PAID', 'FAILED', 'EXPIRED', 'CANCELLED'));

COMMENT ON COLUMN orders.status IS
    'PAID: đã trả tiền và còn ít nhất một vé. CANCELLED: đã trả tiền, rồi mọi vé đều bị huỷ và hoàn tiền';
COMMENT ON COLUMN orders.total IS
    'Số tiền đã thu lúc mua, đã trừ phần giảm. Không đổi khi huỷ vé. Đồng Việt Nam, số nguyên';

-- Tiền hoàn của một vé luôn là price - discount, nên không cần ghi thêm số nào có thể lệch.
ALTER TABLE tickets
    ADD COLUMN cancelled_at timestamptz,
    ADD COLUMN cancelled_by bigint REFERENCES users (id),
    ADD CONSTRAINT tickets_cancelled_by_someone CHECK (
      num_nonnulls(cancelled_at, cancelled_by) = CASE status WHEN 'CANCELLED' THEN 2 ELSE 0 END);

COMMENT ON COLUMN tickets.cancelled_by IS 'Người mua tự huỷ, hoặc quản trị đã huỷ cả suất';

-- Ghế của vé đã huỷ là ghế trống, nên ban tổ chức bỏ được ghế đó khỏi sơ đồ. Vé còn hiệu lực thì
-- database vẫn không cho bỏ.
ALTER TABLE tickets
    DROP CONSTRAINT tickets_session_id_seat_id_fkey,
    ADD COLUMN valid_seat_id bigint
      GENERATED ALWAYS AS (CASE WHEN status = 'VALID' THEN seat_id END) STORED,
    ADD FOREIGN KEY (session_id, valid_seat_id) REFERENCES session_seats (session_id, seat_id),
    ADD FOREIGN KEY (seat_id) REFERENCES seats (id);
CREATE INDEX tickets_seat_id_idx ON tickets (seat_id);

COMMENT ON COLUMN tickets.valid_seat_id IS 'Bằng seat_id khi vé còn hiệu lực. Chỉ để làm khoá ngoại';
