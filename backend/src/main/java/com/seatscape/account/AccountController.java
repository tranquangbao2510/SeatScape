package com.seatscape.account;

import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.nio.charset.StandardCharsets;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Đăng nhập và đăng xuất do Spring Security xử lý, xem {@link SecurityConfig}. */
@RestController
@RequestMapping("/api/auth")
class AccountController {

  private final AccountRepository accounts;
  private final PasswordEncoder passwordEncoder;

  AccountController(AccountRepository accounts, PasswordEncoder passwordEncoder) {
    this.accounts = accounts;
    this.passwordEncoder = passwordEncoder;
  }

  record Registration(
      @NotBlank @Email @Size(max = 254) String email, @NotNull @Size(min = 8) String password) {

    /** bcrypt chỉ băm 72 byte đầu. Dài hơn thì từ chối, không lặng lẽ bỏ phần đuôi. */
    private static final int BCRYPT_MAX_BYTES = 72;

    @AssertTrue
    boolean isPasswordWithinBcryptLimit() {
      return password == null
          || password.getBytes(StandardCharsets.UTF_8).length <= BCRYPT_MAX_BYTES;
    }
  }

  record AccountResponse(String email, Role role) {

    static AccountResponse of(LoggedInUser user) {
      return new AccountResponse(user.getEmail(), user.getRole());
    }
  }

  /**
   * @param user {@code null} nếu chưa đăng nhập
   */
  record CurrentAccount(AccountResponse user) {}

  @PostMapping("/register")
  @ResponseStatus(HttpStatus.CREATED)
  void register(@Valid @RequestBody Registration registration) {
    String hash = passwordEncoder.encode(registration.password());
    if (!accounts.create(registration.email(), hash)) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Email này đã có tài khoản");
    }
  }

  @GetMapping("/me")
  CurrentAccount me(@AuthenticationPrincipal LoggedInUser user) {
    return new CurrentAccount(user == null ? null : AccountResponse.of(user));
  }
}
