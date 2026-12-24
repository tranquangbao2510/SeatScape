-- Quản trị tạo và sửa sự kiện, suất diễn trên web. Các file resources/events vẫn được nạp lại mỗi lần
-- khởi động, nên phải nhớ cái gì đã sửa tay để file không ghi đè.
ALTER TABLE events
    ALTER COLUMN code DROP NOT NULL,
    ADD COLUMN managed_on_web boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN events.code IS
    'Tên file resources/events/<code>.json đã sinh ra sự kiện. Trống nếu tạo trên web';
COMMENT ON COLUMN events.managed_on_web IS
    'true: tạo hoặc đã sửa trên web, file không còn quyết định tên, loại, mô tả và thời lượng';

ALTER TABLE event_sessions
    ADD COLUMN managed_on_web boolean NOT NULL DEFAULT false,
    ADD COLUMN prices         jsonb,
    ADD COLUMN revision       integer NOT NULL DEFAULT 0;

COMMENT ON COLUMN event_sessions.managed_on_web IS
    'true: tạo hoặc đã sửa trên web, lịch trong file không bỏ hay đổi giá suất này nữa';
COMMENT ON COLUMN event_sessions.prices IS
    'Giá đặt riêng cho suất này trên web, cùng dạng với prices trong file. Trống thì theo file hoặc theo sơ đồ sân';
COMMENT ON COLUMN event_sessions.revision IS
    'Tăng lên mỗi lần sửa trên web, để trang chọn ghế đang mở biết là phải tải lại';

-- Suất do file sinh ra mà quản trị đã dời hoặc xoá. Không nhớ thì lần khởi động sau file lại mở suất đó.
CREATE TABLE dropped_showtimes (
    event_id  bigint      NOT NULL REFERENCES events (id) ON DELETE CASCADE,
    venue_id  bigint      NOT NULL REFERENCES venues (id) ON DELETE CASCADE,
    starts_at timestamptz NOT NULL,
    PRIMARY KEY (event_id, venue_id, starts_at)
);
