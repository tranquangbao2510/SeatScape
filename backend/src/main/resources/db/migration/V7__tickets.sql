-- Nhớ các ghế của đơn, kể cả đơn không trả được tiền. Không có khoá ngoại tới seats: đơn hỏng không
-- được phép cản việc bỏ ghế khỏi phòng. Ghế đã bán thì tickets và session_seats giữ lại.
ALTER TABLE orders
    ADD COLUMN seat_ids bigint[] NOT NULL CHECK (cardinality(seat_ids) > 0);

CREATE TABLE tickets (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id   bigint NOT NULL,
    session_id bigint NOT NULL,
    seat_id    bigint NOT NULL,
    qr_token   uuid   NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    status     text   NOT NULL DEFAULT 'VALID' CHECK (status IN ('VALID', 'CANCELLED')),
    -- Vé của suất này không gắn nhầm vào đơn của suất khác được.
    FOREIGN KEY (order_id, session_id) REFERENCES orders (id, session_id),
    FOREIGN KEY (session_id, seat_id) REFERENCES session_seats (session_id, seat_id)
);

-- Lớp chặn cuối cùng: code có lỗi thì database vẫn không cho hai vé còn dùng được trên cùng một ghế.
CREATE UNIQUE INDEX tickets_one_valid_per_seat_idx
    ON tickets (session_id, seat_id) WHERE status = 'VALID';
CREATE INDEX tickets_order_id_idx ON tickets (order_id);

COMMENT ON COLUMN tickets.qr_token IS
    'Nội dung mã QR. Số ngẫu nhiên, không chứa hay suy ra được tên, email, ghế';
