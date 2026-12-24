package com.seatscape.cache;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.zip.GZIPOutputStream;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.util.DigestUtils;
import tools.jackson.databind.json.JsonMapper;

/**
 * Nhớ sẵn các câu trả lời nặng mà ít đổi: đọc database, đổi thành JSON và nén một lần rồi dùng lại.
 *
 * <p>Không tự biết lúc nào thì bản đang nhớ đã cũ. Lần nào hỏi cũng phải đưa dấu của bản mới nhất
 * trong database, nên dữ liệu vừa sửa là thấy ngay, kể cả khi một backend khác sửa.
 *
 * @param <K> mỗi khoá một câu trả lời, ví dụ mã phòng
 */
public class JsonCache<K> {

  /**
   * Có chữ gzip, và không kèm {@code q=0}, tức là "đừng gửi gzip". Chỗ nào khớp được theo nhiều
   * cách thì chuỗi dài sẽ làm máy thử lại rất nhiều lần, mà chuỗi này ai cũng gửi được.
   */
  private static final Pattern ACCEPTS_GZIP =
      Pattern.compile("(^|,)\\s*gzip\\s*(;\\s*q=(?!0(\\.0*)?\\s*(,|$))[\\d.]++\\s*)?(,|$)");

  /** Nhiều hơn thì bỏ hết rồi nhớ lại từ đầu, để suất đã diễn xong không nằm mãi trong bộ nhớ. */
  private static final int MAX_ENTRIES = 200;

  private final JsonMapper json;
  private final Map<K, Entry> entries = new ConcurrentHashMap<>();

  public JsonCache(JsonMapper json) {
    this.json = json;
  }

  /**
   * @param version dấu của {@code content}. Hai thứ phải được đọc trong cùng một câu truy vấn,
   *     không thì có thể nhớ bản cũ mà mang dấu của bản mới.
   */
  public record Versioned(String version, Object content) {}

  private record Entry(String version, String etag, byte[] plain, byte[] gzipped) {}

  /**
   * @param version dấu của bản mới nhất, rỗng nếu không có gì để trả lời
   * @param read đọc bản mới nhất, chỉ gọi khi bản đang nhớ đã cũ
   * @param acceptEncoding đầu mục {@code Accept-Encoding} của yêu cầu, có thể {@code null}
   * @return 404 nếu không có. Trình duyệt đang có đúng bản này thì Spring tự đổi thành 304
   */
  public ResponseEntity<byte[]> respond(
      K key,
      Optional<String> version,
      Function<K, Optional<Versioned>> read,
      String acceptEncoding) {
    Optional<Entry> found = version.map(latest -> find(key, latest, read));
    if (found.isEmpty()) return ResponseEntity.notFound().build();
    Entry entry = found.get();
    var response =
        ResponseEntity.ok()
            .contentType(MediaType.APPLICATION_JSON)
            .eTag(entry.etag())
            // Trình duyệt được cất lại, nhưng lần nào cũng phải hỏi xem còn mới không.
            .cacheControl(CacheControl.noCache().cachePrivate())
            .varyBy(HttpHeaders.ACCEPT_ENCODING);
    return acceptEncoding != null && ACCEPTS_GZIP.matcher(acceptEncoding).find()
        ? response.header(HttpHeaders.CONTENT_ENCODING, "gzip").body(entry.gzipped())
        : response.body(entry.plain());
  }

  private Entry find(K key, String version, Function<K, Optional<Versioned>> read) {
    Entry known = entries.get(key);
    if (known != null && known.version().equals(version)) return known;
    if (entries.size() >= MAX_ENTRIES) entries.clear();
    // Nhiều người cùng vào lúc chưa có sẵn thì một người làm, những người khác chờ lấy chung.
    return entries.compute(
        key,
        (same, latest) ->
            latest != null && latest.version().equals(version)
                ? latest
                : read.apply(same).map(this::toEntry).orElse(null));
  }

  private Entry toEntry(Versioned latest) {
    byte[] plain = json.writeValueAsBytes(latest.content());
    // Dấu yếu (W/), vì bản nén và bản thường dùng chung một dấu.
    String etag = "W/\"" + DigestUtils.md5DigestAsHex(plain) + "\"";
    return new Entry(latest.version(), etag, plain, gzip(plain));
  }

  private static byte[] gzip(byte[] content) {
    var compressed = new ByteArrayOutputStream();
    try (var gzip = new GZIPOutputStream(compressed)) {
      gzip.write(content);
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
    return compressed.toByteArray();
  }
}
