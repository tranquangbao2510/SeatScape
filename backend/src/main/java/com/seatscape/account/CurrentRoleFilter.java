package com.seatscape.account;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Nhân viên hay quản trị đã mất quyền thì bị đăng xuất, và lần gọi này tính như của khách.
 *
 * <p>Xoá phiên lúc gỡ quyền thì chưa đủ. Người đang đăng nhập dở được đọc vai trò cũ, nhưng phiên
 * chưa được ghi nên chưa có gì để xoá, rồi phiên ghi sau đó vẫn mang quyền cũ.
 */
class CurrentRoleFilter extends OncePerRequestFilter {

  private final AccountRepository accounts;
  private final SecurityContextLogoutHandler logout = new SecurityContextLogoutHandler();

  CurrentRoleFilter(AccountRepository accounts) {
    this.accounts = accounts;
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
    // Người mua không có quyền gì để mất, nên không tốn thêm câu hỏi nào.
    if (authentication != null
        && authentication.getPrincipal() instanceof LoggedInUser user
        && user.getRole() != Role.USER
        && !accounts.hasRole(user.getId(), user.getRole())) {
      logout.logout(request, response, authentication);
    }
    chain.doFilter(request, response);
  }
}
