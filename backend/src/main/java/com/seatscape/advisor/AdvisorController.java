package com.seatscape.advisor;

import com.seatscape.account.LoggedInUser;
import com.seatscape.advisor.WishParser.AiUnavailableException;
import com.seatscape.event.HoldRepository.NotOnSaleException;
import com.seatscape.limit.CallLimiter;
import com.seatscape.limit.TooManyCallsException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.InstantSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Tư vấn chọn ghế. Phần gợi ý không cần AI, AI chỉ giúp điền bộ lọc từ câu nói. */
@RestController
@EnableConfigurationProperties(AdvisorSettings.class)
class AdvisorController {

  private static final Logger log = LoggerFactory.getLogger(AdvisorController.class);

  private final AdvisorService advisor;
  private final SentenceReader reader;
  private final CallLimiter searches;

  AdvisorController(AdvisorService advisor, SentenceReader reader, AdvisorSettings settings) {
    this.advisor = advisor;
    this.reader = reader;
    this.searches = new CallLimiter(settings.searches(), InstantSource.system());
  }

  /**
   * @param understandsText có gõ câu nói được không, hay chỉ có bộ lọc
   */
  record AdvisorInfo(boolean understandsText) {}

  record Sentence(@NotBlank @Size(max = 500) String text) {}

  @GetMapping("/api/advisor")
  AdvisorInfo info() {
    return new AdvisorInfo(reader.isEnabled());
  }

  @PostMapping("/api/advisor/parse")
  ParsedWishes parse(
      @Valid @RequestBody Sentence sentence,
      @AuthenticationPrincipal LoggedInUser user,
      HttpServletRequest request) {
    return reader.read(sentence.text(), caller(user, request));
  }

  @PostMapping("/api/sessions/{id}/recommendations")
  ResponseEntity<SeatAdvice> recommend(
      @PathVariable long id,
      @Valid @RequestBody SeatWishes wishes,
      @AuthenticationPrincipal LoggedInUser user,
      HttpServletRequest request) {
    searches
        .tryCall(caller(user, request))
        .ifPresent(wait -> {
          throw new TooManyCallsException(wait);
        });
    return ResponseEntity.of(advisor.advise(id, user == null ? null : user.getId(), wishes));
  }

  /** Ai đang gọi, để đếm số lần. Khách chưa đăng nhập thì chỉ biết địa chỉ mạng. */
  private static String caller(LoggedInUser user, HttpServletRequest request) {
    return user == null ? request.getRemoteAddr() : "user " + user.getId();
  }

  @ExceptionHandler
  ProblemDetail aiUnavailable(AiUnavailableException e) {
    if (reader.isEnabled()) log.warn("Không đọc được câu bằng AI: {}", e.getMessage());
    return ProblemDetail.forStatusAndDetail(
        HttpStatus.SERVICE_UNAVAILABLE, "AI không trả lời được");
  }

  @ExceptionHandler
  ResponseEntity<ProblemDetail> tooManyCalls(TooManyCallsException e) {
    return e.toResponse();
  }

  @ExceptionHandler
  ProblemDetail notOnSale(NotOnSaleException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.GONE, e.getMessage());
  }

  @ExceptionHandler
  ProblemDetail badRequest(IllegalArgumentException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, e.getMessage());
  }
}
