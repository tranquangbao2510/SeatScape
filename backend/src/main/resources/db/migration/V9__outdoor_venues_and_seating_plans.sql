-- Cấu hình cũ chưa có hai mục này: phòng nào cũng trong nhà, khu thẳng nào cũng nằm giữa phòng.
UPDATE venues
SET layout_config = jsonb_set(
    '{"outdoor": false}'::jsonb || layout_config,
    '{sections}',
    (SELECT jsonb_agg(
         CASE section ->> 'shape'
             WHEN 'STRAIGHT' THEN '{"centerX": 0}'::jsonb || section
             ELSE section
         END
         ORDER BY position)
     FROM jsonb_array_elements(layout_config -> 'sections') WITH ORDINALITY AS s (section, position)));

ALTER TABLE venues
    ADD COLUMN section_prices  jsonb,
    ADD COLUMN layout_revision integer NOT NULL DEFAULT 1;

COMMENT ON COLUMN venues.layout_config IS
    'Cấu hình sinh ra ghế, lấy từ file resources/venues/<code>.json. Sân có section_prices thì file chỉ dùng cho lần đầu, sau đó do ban tổ chức sửa';
COMMENT ON COLUMN venues.section_prices IS
    'Giá vé của từng khu, đồng Việt Nam. NULL nếu ban tổ chức không được tự chỉnh sơ đồ phòng này';
COMMENT ON COLUMN venues.layout_revision IS
    'Tăng lên mỗi lần sơ đồ hay giá theo khu thay đổi, để trang đang mở biết là phải tải lại';

-- Ghế đã bán ở một suất diễn xong rồi mà bị bỏ khỏi sơ đồ thì vẫn phải còn dòng, để xem lại được vé cũ.
ALTER TABLE seats ADD COLUMN is_active boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN seats.is_active IS 'false: ghế không còn trong sơ đồ, chỉ giữ lại cho các suất đã diễn';
