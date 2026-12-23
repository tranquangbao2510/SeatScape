ALTER TABLE venues DROP CONSTRAINT venues_type_check;
ALTER TABLE venues ADD CONSTRAINT venues_type_check CHECK (type IN ('CINEMA', 'CONCERT'));

-- Cấu hình cũ chưa có hai mục này: khu nào cũng thẳng, hàng đầu nằm sát sàn.
UPDATE venues
SET layout_config = jsonb_set(
    layout_config,
    '{sections}',
    (SELECT jsonb_agg('{"shape": "STRAIGHT", "firstRowY": 0}'::jsonb || section ORDER BY position)
     FROM jsonb_array_elements(layout_config -> 'sections') WITH ORDINALITY AS s (section, position)));

-- Ghế đã có đều ở rạp phim, nhìn thẳng. Ghế mới thì backend luôn phải nói rõ hướng.
ALTER TABLE seats ADD COLUMN yaw double precision NOT NULL DEFAULT 0;
ALTER TABLE seats ALTER COLUMN yaw DROP DEFAULT;

COMMENT ON COLUMN seats.yaw IS 'Độ. Ghế quay sang trái bao nhiêu so với nhìn thẳng về phía màn hình hoặc sân khấu';

-- Rạp phim chấm cỡ màn hình, concert chấm khoảng cách. Mỗi ghế chỉ có một trong hai.
ALTER TABLE seat_views ADD COLUMN distance_score integer CHECK (distance_score BETWEEN 0 AND 100);
ALTER TABLE seat_views ALTER COLUMN horizontal_angle_score DROP NOT NULL;
ALTER TABLE seat_views ADD CHECK (num_nonnulls(distance_score, horizontal_angle_score) = 1);

COMMENT ON COLUMN seat_views.c_value_mm IS 'Trống nếu không có ai ngồi phía trước';
