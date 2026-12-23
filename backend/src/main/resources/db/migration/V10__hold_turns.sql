-- Nhớ lượt giữ vừa bỏ của mỗi ghế, để bỏ giữ rồi giữ lại thì dùng tiếp lượt cũ chứ không được thời gian mới.
-- Người khác giữ ghế đó thì xoá đi. Lượt hết giờ thì không cần chép vào đây: held_by và hold_expires_at vẫn
-- còn nguyên cho tới lần giữ sau.
ALTER TABLE session_seats
    ADD COLUMN released_by           bigint REFERENCES users (id),
    ADD COLUMN released_at           timestamptz,
    ADD COLUMN released_turn_ends_at timestamptz,
    ADD CHECK (num_nulls(released_by, released_at, released_turn_ends_at) IN (0, 3)),
    ADD CHECK (released_by IS NULL OR status = 'AVAILABLE');

COMMENT ON COLUMN session_seats.released_by IS 'Người giữ ghế này gần nhất, nếu họ đã bỏ giữ và chưa ai giữ lại';
COMMENT ON COLUMN session_seats.released_turn_ends_at IS 'Lượt giữ đó đáng ra kéo dài tới lúc nào';
