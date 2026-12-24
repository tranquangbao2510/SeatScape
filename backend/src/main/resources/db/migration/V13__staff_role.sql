-- STAFF là nhân viên soát vé: làm được mọi thứ như người mua, thêm quyền soát vé ở cửa.
ALTER TABLE users DROP CONSTRAINT users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('USER', 'STAFF', 'ADMIN'));
