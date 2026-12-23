package com.seatscape.advisor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.seatscape.advisor.AiSettings.Gemini;
import com.seatscape.advisor.AiSettings.Provider;
import com.seatscape.advisor.WishParser.AiUnavailableException;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Gọi tới một Gemini giả chạy ngay trên máy, không tốn lượt nào. */
class GeminiWishParserTest {

  private final JsonMapper json = JsonMapper.builder().build();
  private final CountDownLatch finished = new CountDownLatch(1);
  private HttpServer server;

  private int status = 200;
  private String answer;
  private boolean isSlow;

  private String path;
  private String key;
  private JsonNode question;

  @BeforeEach
  void start() throws IOException {
    server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
    server.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
    server.createContext(
        "/",
        exchange -> {
          path = exchange.getRequestURI().getPath();
          key = exchange.getRequestHeaders().getFirst("x-goog-api-key");
          question = json.readTree(exchange.getRequestBody().readAllBytes());
          if (isSlow) {
            try {
              finished.await();
            } catch (InterruptedException e) {
              Thread.currentThread().interrupt();
            }
          }
          byte[] body = answer.getBytes(StandardCharsets.UTF_8);
          exchange.getResponseHeaders().set("Content-Type", "application/json");
          exchange.sendResponseHeaders(status, body.length);
          try (var out = exchange.getResponseBody()) {
            out.write(body);
          }
        });
    server.start();
  }

  @AfterEach
  void stop() {
    finished.countDown();
    server.stop(0);
  }

  private ParsedWishes parse(String sentence) {
    URI url = URI.create("http://127.0.0.1:" + server.getAddress().getPort());
    var gemini = new Gemini(url, "model-thu", "key-thu");
    return new GeminiWishParser(gemini, Duration.ofMillis(500), json).parse(sentence);
  }

  /** Cùng khuôn với câu trả lời thật của Gemini. */
  private void answerWith(String text) {
    var parts = List.of(Map.of("text", text));
    answer =
        json.writeValueAsString(
            Map.of(
                "candidates",
                List.of(Map.of("content", Map.of("parts", parts), "finishReason", "STOP"))));
  }

  @Test
  void turnsASentenceIntoWishes() {
    answerWith(
        """
        {"partySize": 4, "budget": 2000000, "budgetScope": "TOTAL", "mustSitTogether": true,
         "distancePreference": "MEDIUM", "priorities": ["CENTER", "CLEAR_VIEW"]}
        """);

    assertThat(parse("4 người, tổng 2 triệu"))
        .isEqualTo(
            new ParsedWishes(
                4,
                2_000_000L,
                BudgetScope.TOTAL,
                true,
                DistancePreference.MEDIUM,
                Set.of(Priority.CENTER, Priority.CLEAR_VIEW)));
    assertThat(path).isEqualTo("/v1beta/models/model-thu:generateContent");
    assertThat(key).isEqualTo("key-thu");
  }

  /** Chỉ gửi đúng câu người dùng gõ, cộng với hướng dẫn cố định. */
  @Test
  void sendsNothingButTheSentence() {
    answerWith(
        """
        {"partySize": null, "budget": null, "budgetScope": "UNKNOWN", "mustSitTogether": true,
         "distancePreference": "ANY", "priorities": []}
        """);

    parse("hàng giữa nha");

    assertThat(question.propertyNames())
        .containsExactlyInAnyOrder("systemInstruction", "contents", "generationConfig");
    assertThat(question.path("contents"))
        .isEqualTo(
            json.readTree("[{\"role\": \"user\", \"parts\": [{\"text\": \"hàng giữa nha\"}]}]"));
  }

  @Test
  void dropsValuesThatMakeNoSense() {
    answerWith(
        """
        {"partySize": -3, "budget": 0, "budgetScope": "TOTAL", "mustSitTogether": true,
         "distancePreference": "ANY", "priorities": []}
        """);

    ParsedWishes parsed = parse("?");

    assertThat(parsed.partySize()).isNull();
    assertThat(parsed.budget()).isNull();
    assertThat(parsed.budgetScope()).isNull();
  }

  @Test
  void neverAsksWhoTheMoneyIsForWhenGoingAlone() {
    answerWith(
        """
        {"partySize": 1, "budget": 300000, "budgetScope": "UNKNOWN", "mustSitTogether": true,
         "distancePreference": "ANY", "priorities": []}
        """);

    assertThat(parse("một mình, 300k").budgetScope()).isEqualTo(BudgetScope.TOTAL);
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "không phải JSON",
        "{\"partySize\": \"bốn\"}",
        // Bỏ trống ngân sách này đi là thành không giới hạn.
        "{\"partySize\": 2, \"budget\": 500, \"budgetScope\": \"TOTAL\", \"mustSitTogether\": true}",
        "{\"mustSitTogether\": true, \"distancePreference\": \"GẦN\"}",
        "null",
        "",
      })
  void anAnswerInTheWrongShapeMeansUnavailable(String text) {
    answerWith(text);

    assertThatThrownBy(() -> parse("a")).isInstanceOf(AiUnavailableException.class);
  }

  @Test
  void theErrorDoesNotRepeatTheAnswer() {
    answerWith("{\"distancePreference\": \"Lan, 0912345678\", \"mustSitTogether\": true}");

    assertThatThrownBy(() -> parse("a"))
        .isInstanceOf(AiUnavailableException.class)
        .hasNoCause()
        .hasMessageNotContaining("Lan");
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "{}",
        "{\"promptFeedback\": {\"blockReason\": \"SAFETY\"}}",
        "{\"candidates\": [{\"finishReason\": \"MAX_TOKENS\", \"content\": {\"parts\": []}}]}",
        "<html>",
      })
  void noAnswerMeansUnavailable(String body) {
    answer = body;

    assertThatThrownBy(() -> parse("a")).isInstanceOf(AiUnavailableException.class);
  }

  @ParameterizedTest
  @ValueSource(ints = {400, 403, 429, 503})
  void anErrorFromGeminiMeansUnavailable(int error) {
    status = error;
    answer = "{\"error\": {\"message\": \"câu của người dùng\"}}";

    assertThatThrownBy(() -> parse("a"))
        .isInstanceOf(AiUnavailableException.class)
        .hasMessageContaining(String.valueOf(error))
        .hasMessageNotContaining("câu của người dùng");
  }

  @Test
  void doesNotWaitForever() {
    isSlow = true;
    answerWith("{}");

    assertThatThrownBy(() -> parse("a")).isInstanceOf(AiUnavailableException.class);
  }

  @Test
  void aMissingKeyStopsTheAppInsteadOfFailingLater() {
    var gemini = new Gemini(URI.create("http://127.0.0.1"), "model-thu", " ");
    var settings = new AiSettings(Provider.GEMINI, Duration.ofSeconds(1), 1, 1, 1, gemini);

    assertThatThrownBy(() -> AiConfig.parser(settings, json))
        .hasMessageContaining("GEMINI_API_KEY");
    assertThat(new Gemini(URI.create("http://127.0.0.1"), "m", "bi-mat").toString())
        .doesNotContain("bi-mat");
  }
}
