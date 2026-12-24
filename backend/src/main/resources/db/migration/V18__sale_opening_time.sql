-- Hẹn giờ mở bán, đặt riêng cho từng suất.
ALTER TABLE event_sessions
    ADD COLUMN sale_opens_at timestamptz,
    ADD CONSTRAINT event_sessions_sale_opens_before_start CHECK (sale_opens_at < starts_at);

COMMENT ON COLUMN event_sessions.sale_opens_at IS
    'Từ lúc này mới giữ ghế được. Trống là bán ngay khi có suất';
COMMENT ON COLUMN queue_entries.place IS
    'Số nhỏ đứng trước. Chỉ để so với nhau, không phải số thứ tự hiện cho người xem. Số âm là số bốc thăm của người tới trước giờ mở bán';
