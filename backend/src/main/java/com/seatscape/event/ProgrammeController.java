package com.seatscape.event;

import com.seatscape.event.EventFile.Price;
import com.seatscape.event.ProgrammeRepository.EventRow;
import com.seatscape.event.ProgrammeRepository.ManagedEvent;
import com.seatscape.event.ProgrammeRepository.Room;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Quản trị tạo và sửa sự kiện, suất diễn và giá vé. */
@RestController
@RequestMapping("/api/admin")
class ProgrammeController {

  private final ProgrammeRepository programme;

  ProgrammeController(ProgrammeRepository programme) {
    this.programme = programme;
  }

  record EventInfo(
      @NotBlank @Size(max = 120) String title,
      @NotNull EventType type,
      @NotBlank @Size(max = 1000) String description,
      @Min(1) @Max(600) int durationMinutes) {}

  /**
   * @param startsAt giờ Việt Nam, ví dụ {@code 2027-01-02T19:30}
   * @param saleOpensAt giờ mở bán, cũng là giờ Việt Nam. {@code null} là bán ngay
   * @param prices {@code null} là theo giá trong sơ đồ sân, chỉ dùng được cho sân tự chỉnh
   */
  record NewSessions(
      @NotBlank String venueCode,
      @NotEmpty @Size(max = 60) List<@NotNull LocalDateTime> startsAt,
      LocalDateTime saleOpensAt,
      List<@NotNull Price> prices) {}

  /** Xem {@link NewSessions}. */
  record SessionInfo(
      @NotBlank String venueCode,
      @NotNull LocalDateTime startsAt,
      LocalDateTime saleOpensAt,
      List<@NotNull Price> prices) {}

  @GetMapping("/events")
  List<EventRow> events() {
    return programme.findEvents();
  }

  @PostMapping("/events")
  @ResponseStatus(HttpStatus.CREATED)
  ManagedEvent create(@Valid @RequestBody EventInfo info) {
    return programme.findEvent(programme.createEvent(info)).orElseThrow();
  }

  @GetMapping("/events/{id}")
  ResponseEntity<ManagedEvent> event(@PathVariable long id) {
    return ResponseEntity.of(programme.findEvent(id));
  }

  @PutMapping("/events/{id}")
  ResponseEntity<ManagedEvent> change(@PathVariable long id, @Valid @RequestBody EventInfo info) {
    if (!programme.changeEvent(id, info)) return ResponseEntity.notFound().build();
    return ResponseEntity.of(programme.findEvent(id));
  }

  /** Thêm được hết các suất, hoặc không suất nào. */
  @PostMapping("/events/{id}/sessions")
  ResponseEntity<ManagedEvent> addSessions(
      @PathVariable long id, @Valid @RequestBody NewSessions sessions) {
    if (!programme.addSessions(id, sessions)) return ResponseEntity.notFound().build();
    return ResponseEntity.of(programme.findEvent(id));
  }

  @PutMapping("/sessions/{id}")
  ResponseEntity<Void> changeSession(
      @PathVariable long id, @Valid @RequestBody SessionInfo session) {
    return done(programme.changeSession(id, session));
  }

  /** Chỉ dành cho suất chưa ai đụng tới, ví dụ vừa tạo nhầm. */
  @DeleteMapping("/sessions/{id}")
  ResponseEntity<Void> deleteSession(@PathVariable long id) {
    return done(programme.deleteSession(id));
  }

  /** Các phòng có sẵn, kèm tên khu và hàng để đặt giá. */
  @GetMapping("/rooms")
  List<Room> rooms() {
    return programme.findRooms();
  }

  private static ResponseEntity<Void> done(boolean isFound) {
    return (isFound ? ResponseEntity.noContent() : ResponseEntity.notFound()).build();
  }

  @ExceptionHandler
  ProblemDetail conflict(ProgrammeConflictException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, e.getMessage());
  }

  @ExceptionHandler
  ProblemDetail badRequest(IllegalArgumentException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, e.getMessage());
  }
}
