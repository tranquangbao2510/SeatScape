-- Số đo và điểm nhìn của từng ghế. Do backend tính từ vị trí ghế, không sửa tay.
CREATE TABLE seat_views (
    seat_id                bigint PRIMARY KEY REFERENCES seats (id) ON DELETE CASCADE,
    distance               double precision NOT NULL,
    horizontal_angle       double precision NOT NULL,
    off_axis_angle         double precision NOT NULL,
    elevation_angle        double precision NOT NULL,
    c_value_mm             integer,
    horizontal_angle_score integer NOT NULL CHECK (horizontal_angle_score BETWEEN 0 AND 100),
    off_axis_score         integer NOT NULL CHECK (off_axis_score BETWEEN 0 AND 100),
    elevation_score        integer NOT NULL CHECK (elevation_score BETWEEN 0 AND 100),
    c_value_score          integer NOT NULL CHECK (c_value_score BETWEEN 0 AND 100),
    score                  integer NOT NULL CHECK (score BETWEEN 0 AND 100),
    formula_version        text    NOT NULL
);

COMMENT ON COLUMN seat_views.off_axis_angle IS 'Độ. Âm là ghế lệch trái, dương là lệch phải, theo hướng ngồi nhìn màn hình';
COMMENT ON COLUMN seat_views.elevation_angle IS 'Độ. Dương là phải ngước lên, âm là nhìn xuống';
COMMENT ON COLUMN seat_views.c_value_mm IS 'Trống nếu ghế ở hàng đầu, vì không có ai ngồi phía trước';
