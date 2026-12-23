package com.seatscape.account;

import com.seatscape.limit.CallLimiter;
import java.time.Duration;
import java.time.InstantSource;
import java.util.Optional;

/**
 * Đếm số lần nhập sai mật khẩu. Lượt được tính trước khi xem mật khẩu, đúng thì mới trả lại. Nếu
 * chờ biết là sai rồi mới tính thì gửi thật nhiều lần cùng một lúc sẽ lọt hết.
 *
 * <p>Email không có tài khoản cũng được đếm y như vậy, để không lộ ra email nào có thật.
 */
class LoginAttempts {

  /** Không email nào dài hơn, xem {@link AccountController.Registration}. */
  private static final int MAX_EMAIL_LENGTH = 254;

  private final CallLimiter byPerson;
  private final CallLimiter byAccount;
  private final CallLimiter byAddress;

  LoginAttempts(LoginLimits limits, InstantSource clock) {
    byPerson = new CallLimiter(limits.person(), clock);
    byAccount = new CallLimiter(limits.account(), clock);
    byAddress = new CallLimiter(limits.address(), clock);
  }

  /**
   * @return rỗng nếu được thử, còn không thì là thời gian phải chờ
   */
  synchronized Optional<Duration> tryLogin(String email, String address) {
    String account = accountKey(email);
    String person = personKey(email, address);

    Optional<Duration> wait = byAddress.tryCall(address);
    if (wait.isPresent()) return wait;
    wait = byPerson.tryCall(person);
    if (wait.isEmpty()) {
      wait = byAccount.tryCall(account);
      if (wait.isEmpty()) return wait;
      byPerson.giveBack(person);
    }
    // Lần bị chặn không được thử mật khẩu nào, nên không tính.
    byAddress.giveBack(address);
    return wait;
  }

  /**
   * Đúng mật khẩu thì tài khoản này được đếm lại từ đầu. Địa chỉ mạng thì chỉ được trả lại đúng
   * lượt này, nếu không thì cứ xen vào một lần đăng nhập tài khoản của chính mình là dò tiếp được
   * mãi.
   */
  synchronized void succeeded(String email, String address) {
    byPerson.reset(personKey(email, address));
    byAccount.reset(accountKey(email));
    byAddress.giveBack(address);
  }

  private static String accountKey(String email) {
    String normal = AccountRepository.normalize(email);
    return normal.substring(0, Math.min(normal.length(), MAX_EMAIL_LENGTH));
  }

  private static String personKey(String email, String address) {
    return address + " " + accountKey(email);
  }
}
