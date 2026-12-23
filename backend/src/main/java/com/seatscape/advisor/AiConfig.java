package com.seatscape.advisor;

import com.seatscape.advisor.AiSettings.Provider;
import java.time.Clock;
import java.util.Optional;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.json.JsonMapper;

/** Chọn nhà cung cấp AI theo cấu hình. */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(AiSettings.class)
class AiConfig {

  @Bean
  SentenceReader sentenceReader(AiSettings settings, JsonMapper json) {
    var limiter =
        new AiCallLimiter(
            settings.totalCallsPerMinute(),
            settings.callsPerMinute(),
            settings.callsPerPersonPerDay(),
            settings.callsPerDay(),
            Clock.systemUTC());
    return new SentenceReader(
        parser(settings, json),
        limiter,
        settings.timeout(),
        settings.totalTimeout(),
        settings.retryPause());
  }

  static Optional<WishParser> parser(AiSettings settings, JsonMapper json) {
    if (settings.provider() == null || settings.provider() == Provider.NONE) {
      return Optional.empty();
    }
    if (settings.gemini().apiKey().isBlank()) {
      throw new IllegalStateException(
          "AI_PROVIDER là gemini thì phải có GEMINI_API_KEY trong .env. Chưa có key thì đặt"
              + " AI_PROVIDER=none");
    }
    return Optional.of(new GeminiWishParser(settings.gemini(), json));
  }
}
