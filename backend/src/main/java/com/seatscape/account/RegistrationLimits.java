package com.seatscape.account;

import com.seatscape.limit.CallLimiter.Limit;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param address một địa chỉ mạng được tạo mấy tài khoản trong bao lâu, tính cả lần trùng email
 */
@ConfigurationProperties("seatscape.registration")
record RegistrationLimits(Limit address) {}
