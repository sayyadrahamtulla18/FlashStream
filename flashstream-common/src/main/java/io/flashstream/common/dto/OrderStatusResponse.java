package io.flashstream.common.dto;

import io.flashstream.common.domain.OrderStatus;

import java.math.BigDecimal;

public record OrderStatusResponse(
        String reservationId,
        OrderStatus status,
        String userId,
        BigDecimal totalAmount,
        long timeRemainingSeconds
) {
}
