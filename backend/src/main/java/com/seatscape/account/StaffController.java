package com.seatscape.account;

import com.seatscape.account.AccountRepository.StaffMember;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Quản trị cấp và gỡ quyền soát vé. Không cấp được quyền quản trị ở đây. */
@RestController
@RequestMapping("/api/admin/staff")
class StaffController {

  private final AccountRepository accounts;

  StaffController(AccountRepository accounts) {
    this.accounts = accounts;
  }

  /**
   * @param email của một tài khoản đã có. App không xác minh email, nên không tạo sẵn quyền cho
   *     email chưa có ai dùng, kẻo người lạ đăng ký trước là có quyền.
   */
  record NewStaff(@NotBlank @Email @Size(max = 254) String email) {}

  @GetMapping
  List<StaffMember> staff() {
    return accounts.findStaff();
  }

  /** Trả về danh sách mới, để trang khỏi phải hỏi thêm lần nữa. */
  @PostMapping
  List<StaffMember> grant(@Valid @RequestBody NewStaff staff) {
    Role role =
        accounts
            .grantStaff(staff.email())
            .orElseThrow(
                () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không có tài khoản này"));
    if (role == Role.ADMIN) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Đây là tài khoản quản trị");
    }
    return accounts.findStaff();
  }

  /** Người này không phải nhân viên thì không có gì đổi. */
  @DeleteMapping("/{id}")
  List<StaffMember> revoke(@PathVariable long id) {
    accounts.revokeStaff(id);
    return accounts.findStaff();
  }
}
