package com.seatscape.advisor;

import com.seatscape.advisor.AiSettings.Gemini;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Hỏi Gemini qua REST. Bắt nó trả lời đúng một khuôn JSON, rồi {@link ParsedWishes} kiểm tra lại
 * từng giá trị.
 */
class GeminiWishParser implements WishParser {

  private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(3);

  /** Bộ lọc chỉ dài vài chục token. Chừa dư cho phần model tự suy nghĩ. */
  private static final int MAX_OUTPUT_TOKENS = 1024;

  private static final Map<String, Object> ANSWER_SCHEMA =
      Map.of(
          "type",
          "object",
          "properties",
          Map.of(
              "partySize", Map.of("type", List.of("integer", "null")),
              "budget", Map.of("type", List.of("integer", "null")),
              "budgetScope", Map.of("type", "string", "enum", names(BudgetScope.values())),
              "mustSitTogether", Map.of("type", "boolean"),
              "distancePreference",
                  Map.of("type", "string", "enum", names(DistancePreference.values())),
              "priorities",
                  Map.of(
                      "type",
                      "array",
                      "items",
                      Map.of("type", "string", "enum", names(Priority.values())))),
          "required",
          List.of(
              "partySize",
              "budget",
              "budgetScope",
              "mustSitTogether",
              "distancePreference",
              "priorities"));

  private final HttpClient connections =
      HttpClient.newBuilder().connectTimeout(CONNECT_TIMEOUT).build();
  private final RestClient http;
  private final String model;
  private final JsonMapper json;
  private final String instructions;

  GeminiWishParser(Gemini settings, JsonMapper json) {
    this.http =
        RestClient.builder()
            .baseUrl(settings.url())
            .defaultHeader("x-goog-api-key", settings.apiKey())
            .build();
    this.model = settings.model();
    this.json = json;
    this.instructions = readInstructions();
  }

  @Override
  public ParsedWishes parse(String sentence, Duration timeout) {
    var requests = new JdkClientHttpRequestFactory(connections);
    requests.setReadTimeout(timeout);
    try {
      String answer =
          http.mutate()
              .requestFactory(requests)
              .build()
              .post()
              .uri("/v1beta/models/{model}:generateContent", model)
              .contentType(MediaType.APPLICATION_JSON)
              .body(json.writeValueAsString(question(sentence)))
              .retrieve()
              .body(String.class);
      ParsedWishes parsed = json.readValue(answerText(json.readTree(answer)), ParsedWishes.class);
      if (parsed == null) throw new AiUnavailableException("Gemini trả lời null");
      return parsed;
    } catch (RestClientResponseException e) {
      // Không kèm nội dung trả về, vì trong đó có thể có câu của người dùng.
      String message = "Gemini trả về lỗi HTTP " + e.getStatusCode().value();
      // 429 là hết lượt miễn phí, gọi lại chỉ tốn thêm lượt.
      throw e.getStatusCode().is5xxServerError()
          ? new AiBusyException(message)
          : new AiUnavailableException(message);
    } catch (RestClientException | JacksonException | IllegalArgumentException e) {
      if (e.getCause() instanceof IOException) {
        throw new AiBusyException("Gemini quá chậm hoặc mất mạng");
      }
      // Chỉ ghi loại lỗi: nội dung lỗi có thể chép lại câu của người dùng hoặc API key.
      throw new AiUnavailableException("Gọi Gemini hỏng: " + e.getClass().getSimpleName());
    }
  }

  private Map<String, Object> question(String sentence) {
    return Map.of(
        "systemInstruction",
        Map.of("parts", List.of(Map.of("text", instructions))),
        "contents",
        List.of(Map.of("role", "user", "parts", List.of(Map.of("text", sentence)))),
        "generationConfig",
        Map.of(
            "maxOutputTokens",
            MAX_OUTPUT_TOKENS,
            // Việc này đơn giản, nghĩ lâu chỉ làm người dùng phải chờ.
            "thinkingConfig",
            Map.of("thinkingLevel", "MINIMAL"),
            "responseFormat",
            Map.of("text", Map.of("mimeType", "APPLICATION_JSON", "schema", ANSWER_SCHEMA))));
  }

  private static String answerText(JsonNode answer) {
    JsonNode candidate = answer.path("candidates").path(0);
    String reason = candidate.path("finishReason").asString("");
    if (!reason.equals("STOP")) {
      throw new AiUnavailableException("Gemini dừng giữa chừng: " + reason);
    }
    return candidate
        .path("content")
        .path("parts")
        .valueStream()
        .filter(part -> !part.path("thought").asBoolean(false))
        .map(part -> part.path("text").asString(""))
        .collect(Collectors.joining());
  }

  private static List<String> names(Enum<?>[] values) {
    return Arrays.stream(values).map(Enum::name).toList();
  }

  private static String readInstructions() {
    try (InputStream file =
        GeminiWishParser.class.getResourceAsStream("/advisor/huong-dan-ai.txt")) {
      return new String(file.readAllBytes(), StandardCharsets.UTF_8);
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }
}
