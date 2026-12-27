package io.flashstream.common.event;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Kafka event published to topic {@code order.reserved} partitioned by {@code flashSaleId}.
 */
public record OrderReservedEvent(
        String reservationId,
        String flashSaleId,
        String productId,
        String userId,
        int quantity,
        BigDecimal totalAmount,
        String idempotencyKey,
        Instant reservedAt,
        Instant expiresAt
) {
}
