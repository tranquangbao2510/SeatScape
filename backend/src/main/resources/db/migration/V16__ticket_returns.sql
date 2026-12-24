-- Trả vé quét nhầm về chưa dùng. Trả rồi thì vé cho được một người nữa vào, nên lần nào cũng phải ghi
-- lại ai đã quét, ai đã trả và vì sao.
ALTER TABLE tickets
    ADD COLUMN used_by bigint REFERENCES users (id),
    ADD CHECK (used_by IS NULL OR used_at IS NOT NULL);

COMMENT ON COLUMN tickets.used_by IS 'Tài khoản đã quét vé cho vào. Vé quét trước khi có cột này thì trống';

CREATE TABLE ticket_returns (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ticket_id   bigint      NOT NULL REFERENCES tickets (id),
    used_at     timestamptz NOT NULL,
    used_by     bigint      REFERENCES users (id),
    returned_at timestamptz NOT NULL DEFAULT now(),
    returned_by bigint      NOT NULL REFERENCES users (id),
    reason      text        NOT NULL CHECK (length(reason) BETWEEN 1 AND 200),
    -- Mỗi lần vào cửa chỉ trả được một lần.
    UNIQUE (ticket_id, used_at)
);

COMMENT ON TABLE ticket_returns IS 'Nhật ký trả vé quét nhầm. Chỉ thêm, app không sửa hay xoá dòng nào';
COMMENT ON COLUMN ticket_returns.used_at IS 'Lần quét bị coi là nhầm, chép từ tickets.used_at trước khi xoá';
