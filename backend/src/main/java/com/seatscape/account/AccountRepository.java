package com.seatscape.account;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.function.Predicate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/** Email luôn được lưu và tìm bằng chữ thường, để "Bao@..." và "bao@..." là một tài khoản. */
@Repository
class AccountRepository implements UserDetailsService {

  private final JdbcClient jdbc;

  AccountRepository(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  @Override
  public LoggedInUser loadUserByUsername(String email) {
    return jdbc.sql("SELECT id, email, password_hash, role FROM users WHERE email = :email")
        .param("email", normalize(email))
        .query(AccountRepository::read)
        .optional()
        .orElseThrow(() -> new UsernameNotFoundException("Không có tài khoản này"));
  }

  /** Trả về {@code false} nếu email đã có người dùng. */
  boolean create(String email, String passwordHash) {
    return jdbc.sql(
                """
                INSERT INTO users (email, password_hash) VALUES (:email, :passwordHash)
                ON CONFLICT (email) DO NOTHING
                """)
            .param("email", normalize(email))
            .param("passwordHash", passwordHash)
            .update()
        == 1;
  }

  /**
   * Làm cho {@code admin} là người quản trị duy nhất, hoặc không còn ai nếu là {@code null}. Vai
   * trò được chép vào phiên lúc đăng nhập, nên ai vừa bị đổi vai trò hay mật khẩu thì phải đăng
   * xuất.
   */
  @Transactional
  void replaceAdmin(NewAdmin admin) {
    String email = admin == null ? null : normalize(admin.email());
    List<String> changed =
        new ArrayList<>(
            jdbc.sql(
                    """
                    UPDATE users SET role = 'USER'
                    WHERE role = 'ADMIN' AND email IS DISTINCT FROM :email::text
                    RETURNING email
                    """)
                .param("email", email)
                .query(String.class)
                .list());
    if (admin != null) {
      jdbc.sql(
              """
              INSERT INTO users (email, password_hash, role) VALUES (:email, :passwordHash, 'ADMIN')
              ON CONFLICT (email) DO UPDATE
              SET password_hash = excluded.password_hash, role = 'ADMIN'
              """)
          .param("email", email)
          .param("passwordHash", admin.passwordHash())
          .update();
      changed.add(email);
    }
    logOut(changed);
  }

  /**
   * Cho người mua này soát vé, và bắt đăng nhập lại để phiên có vai trò mới. Quản trị hay nhân viên
   * sẵn rồi thì để yên.
   *
   * @return vai trò sau khi làm, rỗng nếu không có tài khoản này
   */
  @Transactional
  Optional<Role> grantStaff(String email) {
    logOut(
        jdbc.sql(
                """
                UPDATE users SET role = 'STAFF' WHERE email = :email AND role = 'USER'
                RETURNING email
                """)
            .param("email", normalize(email))
            .query(String.class)
            .list());
    return jdbc.sql("SELECT role FROM users WHERE email = :email")
        .param("email", normalize(email))
        .query(Role.class)
        .optional();
  }

  /** Nhân viên thành người mua thường và bị đăng xuất ngay. Không phải nhân viên thì để yên. */
  @Transactional
  void revokeStaff(long id) {
    logOut(
        jdbc.sql(
                """
                UPDATE users SET role = 'USER' WHERE id = :id AND role = 'STAFF'
                RETURNING email
                """)
            .param("id", id)
            .query(String.class)
            .list());
  }

  record StaffMember(long id, String email) {}

  List<StaffMember> findStaff() {
    return jdbc.sql("SELECT id, email FROM users WHERE role = 'STAFF' ORDER BY email")
        .query(StaffMember.class)
        .list();
  }

  /** Vai trò ngay lúc này, không phải vai trò đã chép vào phiên. */
  boolean hasRole(long id, Role role) {
    return jdbc.sql("SELECT EXISTS (SELECT 1 FROM users WHERE id = :id AND role = :role)")
        .param("id", id)
        .param("role", role.name())
        .query(Boolean.class)
        .single();
  }

  private void logOut(List<String> emails) {
    jdbc.sql("DELETE FROM spring_session WHERE principal_name = ANY(:emails)")
        .param("emails", emails.toArray(String[]::new))
        .update();
  }

  record NewAdmin(String email, String passwordHash) {}

  /** Có đúng một quản trị, và là người này với mật khẩu này. */
  boolean isOnlyAdmin(String email, Predicate<String> hashMatches) {
    List<LoggedInUser> admins =
        jdbc.sql("SELECT id, email, password_hash, role FROM users WHERE role = 'ADMIN'")
            .query(AccountRepository::read)
            .list();
    return admins.size() == 1
        && admins.getFirst().getEmail().equals(normalize(email))
        && hashMatches.test(admins.getFirst().getPassword());
  }

  private static LoggedInUser read(ResultSet rs, int rowNum) throws SQLException {
    return new LoggedInUser(
        rs.getLong("id"),
        rs.getString("email"),
        rs.getString("password_hash"),
        Role.valueOf(rs.getString("role")));
  }

  static String normalize(String email) {
    return email.strip().toLowerCase(Locale.ROOT);
  }
}
