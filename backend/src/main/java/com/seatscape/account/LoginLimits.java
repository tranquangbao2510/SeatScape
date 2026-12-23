package com.seatscape.account;

import com.seatscape.limit.CallLimiter.Limit;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Được nhập sai mật khẩu mấy lần trong bao lâu.
 *
 * @param person một địa chỉ mạng thử vào một tài khoản
 * @param account mọi địa chỉ mạng thử vào một tài khoản
 * @param address một địa chỉ mạng thử vào mọi tài khoản
 */
@ConfigurationProperties("seatscape.login")
record LoginLimits(Limit person, Limit account, Limit address) {}
