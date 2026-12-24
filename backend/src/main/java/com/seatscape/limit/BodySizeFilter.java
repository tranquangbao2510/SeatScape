package com.seatscape.limit;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.util.unit.DataSize;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Từ chối yêu cầu quá lớn trước khi đọc. Không có lớp này thì cả danh sách hàng triệu ghế được đọc
 * vào bộ nhớ rồi mới bị chê là quá nhiều ghế, vài yêu cầu như vậy là backend hết bộ nhớ. Giới hạn
 * có sẵn của Tomcat không áp dụng cho JSON.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
class BodySizeFilter extends OncePerRequestFilter {

  private final long maxBytes;

  BodySizeFilter(@Value("${seatscape.max-request-size}") DataSize maxSize) {
    this.maxBytes = maxSize.toBytes();
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    if (request.getContentLengthLong() > maxBytes) {
      response.sendError(HttpStatus.CONTENT_TOO_LARGE.value());
    } else if (request.getHeader(HttpHeaders.TRANSFER_ENCODING) != null) {
      // Gửi từng khúc mà không báo trước tổng độ dài. Trình duyệt luôn báo.
      response.sendError(HttpStatus.LENGTH_REQUIRED.value());
    } else {
      chain.doFilter(request, response);
    }
  }
}
