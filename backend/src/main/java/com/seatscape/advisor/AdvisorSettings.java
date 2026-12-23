package com.seatscape.advisor;

import com.seatscape.limit.CallLimiter.Limit;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param searches mỗi người được tìm ghế mấy lần trong bao lâu
 */
@ConfigurationProperties("seatscape.advisor")
record AdvisorSettings(Limit searches) {}
