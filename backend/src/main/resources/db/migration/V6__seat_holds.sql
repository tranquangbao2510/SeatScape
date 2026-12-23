-- Thêm ai đang giữ và giữ tới bao giờ, để biết ghế nào là của mình. Giữ quá hạn thì cả hai là NULL.
-- Đổi now() thành statement_timestamp(): now() đứng yên ở lúc giao dịch bắt đầu, nên giao dịch nào phải
-- chờ khoá thì sẽ tưởng lượt giữ đã hết hạn vẫn còn.
CREATE OR REPLACE VIEW session_seat_states AS
SELECT session_id,
       seat_id,
       price,
       CASE WHEN status = 'HELD' AND hold_expires_at <= statement_timestamp()
            THEN 'AVAILABLE' ELSE status END AS status,
       CASE WHEN hold_expires_at > statement_timestamp() THEN held_by END AS held_by,
       CASE WHEN hold_expires_at > statement_timestamp() THEN hold_expires_at END AS hold_expires_at
FROM session_seats;
