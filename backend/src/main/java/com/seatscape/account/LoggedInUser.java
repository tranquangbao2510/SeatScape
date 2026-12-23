package com.seatscape.account;

import java.util.List;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.User;

/**
 * Người đang đăng nhập, được lưu trong phiên. Lấy trong controller bằng
 * {@code @AuthenticationPrincipal}. Mã băm mật khẩu bị Spring Security xoá trước khi lưu phiên.
 */
public class LoggedInUser extends User {

  private static final long serialVersionUID = 1L;

  private final long id;
  private final Role role;

  LoggedInUser(long id, String email, String passwordHash, Role role) {
    super(email, passwordHash, List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    this.id = id;
    this.role = role;
  }

  public long getId() {
    return id;
  }

  public String getEmail() {
    return getUsername();
  }

  public Role getRole() {
    return role;
  }
}
