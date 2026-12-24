package com.seatscape.venue;

import com.seatscape.venue.VenueRepository.Venue;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;
import java.util.zip.GZIPOutputStream;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.util.DigestUtils;
import tools.jackson.databind.json.JsonMapper;

/**
 * Sơ đồ khán phòng để trả qua API, dùng chung cho phòng và cho suất diễn. Sơ đồ nhà hát nặng gần
 * 700 KB mà hầu như không đổi, nên được đọc, đổi thành JSON và nén một lần rồi nhớ sẵn.
 *
 * <p>Lần nào cũng hỏi database xem phòng có vừa được lưu lại không, nên sơ đồ vừa sửa là thấy ngay,
 * kể cả khi một backend khác sửa. Câu hỏi đó chỉ đọc một dòng.
 */
@Service
public class VenueLayoutCache {

  /**
   * Có chữ gzip, và không kèm {@code q=0}, tức là "đừng gửi gzip". Chỗ nào khớp được theo nhiều
   * cách thì chuỗi dài sẽ làm máy thử lại rất nhiều lần, mà chuỗi này ai cũng gửi được.
   */
  private static final Pattern ACCEPTS_GZIP =
      Pattern.compile("(^|,)\\s*gzip\\s*(;\\s*q=(?!0(\\.0*)?\\s*(,|$))[\\d.]++\\s*)?(,|$)");

  private final VenueRepository venues;
  private final JsonMapper json;
  private final Map<String, Entry> entries = new ConcurrentHashMap<>();

  VenueLayoutCache(VenueRepository venues, JsonMapper json) {
    this.venues = venues;
    this.json = json;
  }

  private record Entry(String rowVersion, String etag, byte[] plain, byte[] gzipped) {}

  /**
   * @param acceptEncoding đầu mục {@code Accept-Encoding} của yêu cầu, có thể {@code null}
   * @return 404 nếu không có phòng này. Trình duyệt đang có đúng bản này thì Spring tự đổi thành
   *     304
   */
  public ResponseEntity<byte[]> respond(String code, String acceptEncoding) {
    Optional<Entry> found = find(code);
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

  private Optional<Entry> find(String code) {
    return venues
        .findRowVersion(code)
        .map(version -> {
          Entry known = entries.get(code);
          if (known != null && known.rowVersion().equals(version)) return known;
          // Nhiều người cùng vào lúc chưa có sẵn thì một người làm, những người khác chờ lấy chung.
          return entries.compute(
              code,
              (key, latest) ->
                  latest != null && latest.rowVersion().equals(version) ? latest : read(key));
        });
  }

  private Entry read(String code) {
    return venues.findByCode(code).map(this::toEntry).orElse(null);
  }

  private Entry toEntry(Venue venue) {
    byte[] plain = json.writeValueAsBytes(VenueLayouts.toResponse(venue));
    // Dấu yếu (W/), vì bản nén và bản thường dùng chung một dấu.
    String etag = "W/\"" + DigestUtils.md5DigestAsHex(plain) + "\"";
    return new Entry(venue.rowVersion(), etag, plain, gzip(plain));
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
