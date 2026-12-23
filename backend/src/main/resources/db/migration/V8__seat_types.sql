-- Cấu hình cũ chưa nói khu nào dùng mẫu ghế nào.
UPDATE venues
SET layout_config = jsonb_set(
    layout_config,
    '{sections}',
    (SELECT jsonb_agg(
         jsonb_build_object('seatType', CASE venues.type WHEN 'CINEMA' THEN 'ROCKER' ELSE 'ARENA' END)
             || section
         ORDER BY position)
     FROM jsonb_array_elements(layout_config -> 'sections') WITH ORDINALITY AS s (section, position)));
