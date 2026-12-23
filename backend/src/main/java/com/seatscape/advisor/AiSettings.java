package com.seatscape.advisor;

import java.net.URI;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param provider bỏ trống là không dùng AI
 * @param timeout một lần gọi chờ tối đa bao lâu
 * @param totalTimeout người dùng chờ tối đa bao lâu, tính cả lần gọi lại
 * @param retryPause AI báo bận thì nghỉ bao lâu rồi gọi lại
 * @param totalCallsPerMinute cả app được gọi AI mấy lần một phút
 * @param callsPerMinute mỗi người được hỏi AI mấy lần một phút
 * @param callsPerPersonPerDay mỗi người được hỏi AI mấy lần một ngày
 * @param callsPerDay cả app được hỏi AI mấy lần một ngày
 */
@ConfigurationProperties("seatscape.ai")
record AiSettings(
    Provider provider,
    Duration timeout,
    Duration totalTimeout,
    Duration retryPause,
    int totalCallsPerMinute,
    int callsPerMinute,
    int callsPerPersonPerDay,
    int callsPerDay,
    Gemini gemini) {

  enum Provider {
    NONE,
    GEMINI
  }

  record Gemini(URI url, String model, String apiKey) {

    /** Không để key lọt vào log. */
    @Override
    public String toString() {
      return "Gemini[url=%s, model=%s]".formatted(url, model);
    }
  }
}
