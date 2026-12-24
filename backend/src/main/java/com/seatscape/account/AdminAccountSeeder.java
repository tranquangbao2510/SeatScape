package com.seatscape.account;

import com.seatscape.account.AccountRepository.NewAdmin;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Tạo tài khoản quản trị từ {@code ADMIN_EMAIL} và {@code ADMIN_PASSWORD} trong {@code .env}. Đây
 * là cách duy nhất để có quyền quản trị, không có API nào nâng ai lên quản trị.
 *
 * <p>Mỗi lần khởi động đều đặt lại mật khẩu. Nhờ vậy ai đó có đăng ký trước bằng email này thì cũng
 * không vào được tài khoản quản trị.
 */
@Component
class AdminAccountSeeder implements ApplicationRunner {

  private static final int MIN_PASSWORD_LENGTH = 8;

  private final AccountRepository accounts;
  private final PasswordEncoder passwordEncoder;
  private final String email;
  private final String password;

  AdminAccountSeeder(
      AccountRepository accounts,
      PasswordEncoder passwordEncoder,
      @Value("${seatscape.admin.email}") String email,
      @Value("${seatscape.admin.password}") String password) {
    this.accounts = accounts;
    this.passwordEncoder = passwordEncoder;
    this.email = email;
    this.password = password;
  }

  @Override
  public void run(ApplicationArguments args) {
    if (email.isBlank() && password.isBlank()) {
      accounts.replaceAdmin(null);
      return;
    }
    if (email.isBlank() || password.length() < MIN_PASSWORD_LENGTH) {
      throw new IllegalStateException(
          "Cần đủ ADMIN_EMAIL và ADMIN_PASSWORD (ít nhất %d ký tự), hoặc bỏ trống cả hai"
              .formatted(MIN_PASSWORD_LENGTH));
    }
    // Không có gì đổi thì để yên, kẻo mỗi lần khởi động là quản trị phải đăng nhập lại.
    if (accounts.isOnlyAdmin(email, hash -> passwordEncoder.matches(password, hash))) return;
    accounts.replaceAdmin(new NewAdmin(email, passwordEncoder.encode(password)));
  }
}
