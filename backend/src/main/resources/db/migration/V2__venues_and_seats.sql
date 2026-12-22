CREATE TABLE venues (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code          text  NOT NULL UNIQUE,
    name          text  NOT NULL,
    type          text  NOT NULL CHECK (type IN ('CINEMA')),
    layout_config jsonb NOT NULL
);

COMMENT ON COLUMN venues.layout_config IS 'Cấu hình sinh ra ghế, lấy từ file resources/venues/<code>.json';

-- Do backend sinh ra từ layout_config, không sửa tay.
CREATE TABLE seats (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    venue_id    bigint           NOT NULL REFERENCES venues (id),
    section     text             NOT NULL,
    row_label   text             NOT NULL,
    seat_number integer          NOT NULL CHECK (seat_number > 0),
    x           double precision NOT NULL,
    y           double precision NOT NULL,
    z           double precision NOT NULL,
    segment_no  integer          NOT NULL CHECK (segment_no > 0),
    UNIQUE (venue_id, section, row_label, seat_number)
);

COMMENT ON COLUMN seats.y IS 'Độ cao sàn tại hàng ghế, tính bằng mét. Mắt người ngồi cao hơn mức này';
COMMENT ON COLUMN seats.segment_no IS 'Đoạn ghế giữa các lối đi, tính từ trái, bắt đầu từ 1';
