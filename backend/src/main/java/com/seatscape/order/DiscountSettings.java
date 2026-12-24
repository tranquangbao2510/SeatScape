package com.seatscape.order;

import com.seatscape.limit.CallLimiter.Limit;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param wrongCodes mỗi người được nhập mã không có thật mấy lần trong bao lâu
 */
@ConfigurationProperties("seatscape.discount")
record DiscountSettings(Limit wrongCodes) {}
