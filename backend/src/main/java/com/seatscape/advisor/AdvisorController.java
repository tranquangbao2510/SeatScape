package com.seatscape.advisor;

import com.seatscape.account.LoggedInUser;
import com.seatscape.advisor.SentenceReader.TooManyCallsException;
import com.seatscape.advisor.WishParser.AiUnavailableException;
import com.seatscape.event.HoldRepository.NotOnSaleException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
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
class AdvisorController {

  private static final Logger log = LoggerFactory.getLogger(AdvisorController.class);

  private final AdvisorService advisor;
  private final SentenceReader reader;

  AdvisorController(AdvisorService advisor, SentenceReader reader) {
    this.advisor = advisor;
    this.reader = reader;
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
    String caller = user == null ? request.getRemoteAddr() : "user " + user.getId();
    return reader.read(sentence.text(), caller);
  }

  @PostMapping("/api/sessions/{id}/recommendations")
  ResponseEntity<SeatAdvice> recommend(
      @PathVariable long id,
      @Valid @RequestBody SeatWishes wishes,
      @AuthenticationPrincipal LoggedInUser user) {
    return ResponseEntity.of(advisor.advise(id, user == null ? null : user.getId(), wishes));
  }

  @ExceptionHandler
  ProblemDetail aiUnavailable(AiUnavailableException e) {
    if (reader.isEnabled()) log.warn("Không đọc được câu bằng AI: {}", e.getMessage());
    return ProblemDetail.forStatusAndDetail(
        HttpStatus.SERVICE_UNAVAILABLE, "AI không trả lời được");
  }

  @ExceptionHandler
  ProblemDetail tooManyCalls(TooManyCallsException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.TOO_MANY_REQUESTS, e.getMessage());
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
