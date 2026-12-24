CREATE TABLE discount_codes (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code       text        NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9]{3,20}$'),
    kind       text        NOT NULL CHECK (kind IN ('PERCENT', 'AMOUNT')),
    value      bigint      NOT NULL CHECK (value > 0),
    last_day   date        NOT NULL,
    max_uses   integer     NOT NULL CHECK (max_uses > 0),
    used       integer     NOT NULL DEFAULT 0,
    is_stopped boolean     NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (kind = 'AMOUNT' OR value <= 100),
    -- Lớp chặn cuối cùng: code có lỗi thì database vẫn không cho dùng quá số lượt.
    CHECK (used BETWEEN 0 AND max_uses)
);

COMMENT ON COLUMN discount_codes.value IS 'Số phần trăm nếu kind là PERCENT, số đồng Việt Nam nếu là AMOUNT';
COMMENT ON COLUMN discount_codes.last_day IS 'Dùng được tới hết ngày này, theo giờ Việt Nam';
COMMENT ON COLUMN discount_codes.used IS 'Số đơn đã trả tiền có dùng mã này';

ALTER TABLE orders
    ADD COLUMN discount bigint NOT NULL DEFAULT 0 CHECK (discount >= 0),
    ADD COLUMN discount_code_id bigint REFERENCES discount_codes (id),
    -- Tính từ hai cột kia, để ba con số không bao giờ lệch nhau.
    ADD COLUMN original_total bigint NOT NULL GENERATED ALWAYS AS (total + discount) STORED,
    ADD CHECK (discount = 0 OR discount_code_id IS NOT NULL);

COMMENT ON COLUMN orders.total IS 'Số tiền thật thu, đã trừ phần giảm. Đồng Việt Nam, số nguyên';
COMMENT ON COLUMN orders.discount IS 'Số tiền được giảm, đồng Việt Nam';
COMMENT ON COLUMN orders.original_total IS 'Tiền vé khi chưa giảm, đồng Việt Nam';

-- Mỗi người dùng mỗi mã một lần. Đơn không trả được tiền thì không tính.
CREATE UNIQUE INDEX orders_one_use_per_person_idx
    ON orders (discount_code_id, user_id) WHERE status = 'PAID';

-- Giá và phần giảm của từng vé nằm luôn ở vé, để huỷ một vé thì biết phải hoàn bao nhiêu, kể cả khi ghế
-- đã bán lại cho người khác.
ALTER TABLE tickets
    ADD COLUMN price bigint CHECK (price >= 0),
    ADD COLUMN discount bigint NOT NULL DEFAULT 0,
    ADD CHECK (discount BETWEEN 0 AND price);
UPDATE tickets t SET price = s.price
FROM session_seats s WHERE s.session_id = t.session_id AND s.seat_id = t.seat_id;
ALTER TABLE tickets ALTER COLUMN price SET NOT NULL;

COMMENT ON COLUMN tickets.price IS 'Giá vé khi chưa giảm, đồng Việt Nam';
COMMENT ON COLUMN tickets.discount IS 'Phần được giảm của vé này. Cộng các vé trong đơn thì đúng bằng orders.discount';
