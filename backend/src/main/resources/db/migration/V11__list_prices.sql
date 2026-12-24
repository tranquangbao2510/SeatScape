-- Tách giá niêm yết khỏi giá đã chốt. Trước đây đổi giá thì ghế đang có người giữ được giữ nguyên giá cũ,
-- nhưng họ bỏ giữ rồi ghế đó vẫn bán theo giá cũ cho người sau.
ALTER TABLE session_seats ADD COLUMN list_price bigint CHECK (list_price >= 0);
UPDATE session_seats SET list_price = price;
ALTER TABLE session_seats ALTER COLUMN list_price SET NOT NULL;

COMMENT ON COLUMN session_seats.list_price IS 'Giá niêm yết hiện tại, đồng Việt Nam. Ghế còn trống bán theo giá này';
COMMENT ON COLUMN session_seats.price IS 'Giá chốt lúc bắt đầu giữ, đồng Việt Nam. Chỉ có nghĩa khi ghế đang giữ hoặc đã bán';

-- Cột price giờ là giá phải trả nếu lấy ghế này ngay lúc hỏi, hoặc giá đã chốt.
CREATE OR REPLACE VIEW session_seat_states AS
SELECT session_id,
       seat_id,
       CASE WHEN status = 'AVAILABLE' OR (status = 'HELD' AND hold_expires_at <= statement_timestamp())
            THEN list_price ELSE price END AS price,
       CASE WHEN status = 'HELD' AND hold_expires_at <= statement_timestamp()
            THEN 'AVAILABLE' ELSE status END AS status,
       CASE WHEN hold_expires_at > statement_timestamp() THEN held_by END AS held_by,
       CASE WHEN hold_expires_at > statement_timestamp() THEN hold_expires_at END AS hold_expires_at
FROM session_seats;
