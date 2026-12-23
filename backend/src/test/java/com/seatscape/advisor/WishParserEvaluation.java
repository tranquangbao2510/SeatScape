package com.seatscape.advisor;

import com.seatscape.advisor.WishParser.AiUnavailableException;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.function.Predicate;
import org.junit.jupiter.api.Test;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import tools.jackson.databind.SerializationFeature;
import tools.jackson.databind.json.JsonMapper;

/**
 * Đo xem AI thật hiểu đúng bao nhiêu câu tiếng Việt, rồi ghi kết quả vào docs. Tốn lượt gọi thật
 * nên không chạy cùng các test khác. Cách chạy nằm trong README.
 */
class WishParserEvaluation {

  /** Hạn mức miễn phí khoảng 15 lần một phút. */
  private static final long PAUSE_MS = 4_500;

  private static final int ATTEMPTS = 3;
  private static final Path DOCS = Path.of("..", "docs");

  private static final Map<String, Function<ParsedWishes, Object>> FIELDS = new LinkedHashMap<>();

  static {
    FIELDS.put("Số người", ParsedWishes::partySize);
    FIELDS.put("Ngân sách", ParsedWishes::budget);
    FIELDS.put("Cho cả nhóm hay mỗi vé", ParsedWishes::budgetScope);
    FIELDS.put("Ngồi liền nhau", ParsedWishes::mustSitTogether);
    FIELDS.put("Khoảng cách", ParsedWishes::distancePreference);
    FIELDS.put("Ưu tiên", ParsedWishes::priorities);
  }

  record Example(String writer, String text, ParsedWishes expected) {}

  /**
   * @param actual {@code null} nếu gọi AI mấy lần đều hỏng
   * @param failedCalls số lần gọi hỏng trước khi được
   */
  record Result(
      String writer,
      String text,
      ParsedWishes expected,
      ParsedWishes actual,
      int failedCalls,
      long ms) {

    boolean isRight(Function<ParsedWishes, Object> field) {
      return actual != null && Objects.equals(field.apply(actual), field.apply(expected));
    }

    boolean isAllRight() {
      return expected.equals(actual);
    }
  }

  @Configuration(proxyBeanMethods = false)
  @Import(AiConfig.class)
  static class OnlyAi {
    @Bean
    JsonMapper json() {
      return JsonMapper.builder().build();
    }
  }

  @Test
  void measure() throws Exception {
    try (var app =
        new SpringApplicationBuilder(OnlyAi.class)
            .web(WebApplicationType.NONE)
            .run("--seatscape.ai.provider=gemini")) {
      JsonMapper json = app.getBean(JsonMapper.class);
      AiSettings settings = app.getBean(AiSettings.class);
      WishParser parser = AiConfig.parser(settings, json).orElseThrow();

      List<Result> results = new ArrayList<>();
      for (Example example : readExamples(json)) {
        results.add(ask(parser, settings, example));
        System.out.printf("%d. %s%n", results.size(), results.getLast().isAllRight());
      }
      Files.writeString(
          DOCS.resolve("danh-gia-ai.json"),
          json.rebuild()
              .enable(SerializationFeature.INDENT_OUTPUT)
              .build()
              .writeValueAsString(results));
      Files.writeString(DOCS.resolve("danh-gia-ai.md"), report(settings.gemini().model(), results));
    }
  }

  private static List<Example> readExamples(JsonMapper json) throws IOException {
    try (InputStream file =
        WishParserEvaluation.class.getResourceAsStream("/advisor/cau-tieng-viet.json")) {
      return List.of(json.readValue(file, Example[].class));
    }
  }

  private static Result ask(WishParser parser, AiSettings settings, Example example)
      throws InterruptedException {
    ParsedWishes actual = null;
    int failedCalls = 0;
    long ms = 0;
    for (int attempt = 0; attempt < ATTEMPTS && actual == null; attempt++) {
      Thread.sleep(PAUSE_MS * (attempt + 1));
      long start = System.nanoTime();
      try {
        actual = parser.parse(SentenceReader.withoutContacts(example.text()), settings.timeout());
      } catch (AiUnavailableException e) {
        System.out.println(e.getMessage());
        failedCalls++;
      }
      ms = (System.nanoTime() - start) / 1_000_000;
    }
    return new Result(
        example.writer(), example.text(), example.expected(), actual, failedCalls, ms);
  }

  private static String report(String model, List<Result> results) {
    List<String> writers = results.stream().map(Result::writer).distinct().toList();
    var text = new StringBuilder();
    text.append("# AI hiểu câu tiếng Việt tới đâu\n\n");
    text.append(
        "Model `%s`, đo ngày %s, %d câu. File này do `WishParserEvaluation` ghi ra, đừng sửa tay. Dữ liệu thô: [danh-gia-ai.json](danh-gia-ai.json).\n\n"
            .formatted(model, LocalDate.now(), results.size()));
    text.append("| Trường | Tất cả |");
    writers.forEach(writer -> text.append(" Câu do %s viết |".formatted(writer)));
    text.append("\n|---|---|").append("---|".repeat(writers.size())).append('\n');
    FIELDS.forEach((name, field) -> addRow(text, name, results, writers, r -> r.isRight(field)));
    addRow(text, "**Đúng hết cả câu**", results, writers, Result::isAllRight);

    long failedFirst = results.stream().filter(result -> result.failedCalls() > 0).count();
    long failed = results.stream().filter(result -> result.actual() == null).count();
    long[] times = results.stream().mapToLong(Result::ms).sorted().toArray();
    text.append(
        "\nLần gọi đầu bị lỗi hoặc quá chậm: %d câu. App chỉ gọi lại một lần, còn ở đây thì gọi tối đa %d lần để đo được khả năng hiểu. Gọi mãi không được: %d câu. Thời gian trả lời: một nửa số câu dưới %d ms, chậm nhất %d ms.\n"
            .formatted(
                failedFirst, ATTEMPTS, failed, times[times.length / 2], times[times.length - 1]));

    text.append(
        "\n## Các câu hiểu sai\n\n| Câu | Trường | Đúng ra là | AI hiểu là |\n|---|---|---|---|\n");
    for (Result result : results) {
      FIELDS.forEach((name, field) -> {
        if (result.isRight(field)) return;
        Object actual = result.actual() == null ? "không trả lời" : field.apply(result.actual());
        text.append(
            "| %s | %s | %s | %s |\n"
                .formatted(
                    result.text().replace("|", "/"),
                    name,
                    words(field.apply(result.expected())),
                    words(actual)));
      });
    }
    return text.toString();
  }

  private static void addRow(
      StringBuilder text,
      String name,
      List<Result> results,
      List<String> writers,
      Predicate<Result> isRight) {
    text.append("| %s | %s |".formatted(name, share(results, isRight)));
    for (String writer : writers) {
      List<Result> own = results.stream().filter(r -> r.writer().equals(writer)).toList();
      text.append(" %s |".formatted(share(own, isRight)));
    }
    text.append('\n');
  }

  private static String share(List<Result> results, Predicate<Result> isRight) {
    long right = results.stream().filter(isRight).count();
    return "%d/%d (%d%%)"
        .formatted(right, results.size(), Math.round(100.0 * right / results.size()));
  }

  private static String words(Object value) {
    if (value == null) return "không có";
    if (value instanceof Collection<?> many) {
      return many.isEmpty()
          ? "không có"
          : String.join(", ", many.stream().map(Object::toString).sorted().toList());
    }
    return value.toString();
  }
}
