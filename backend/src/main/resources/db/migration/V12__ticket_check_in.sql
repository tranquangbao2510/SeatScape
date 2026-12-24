-- Lúc vé được quét ở cửa. Để trống là chưa vào. Mỗi vé chỉ vào được một lần.
ALTER TABLE tickets ADD COLUMN used_at timestamptz;

COMMENT ON COLUMN tickets.used_at IS 'Lúc vé được quét cho vào, trống là chưa dùng';
