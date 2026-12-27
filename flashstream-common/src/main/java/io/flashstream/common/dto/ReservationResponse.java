package io.flashstream.common.dto;

import java.time.Instant;

public record ReservationResponse(
        String code,
        String message,
        ReservationData data
) {
    public record ReservationData(
            String reservationId,
            String flashSaleId,
            Instant expiresAt,
            String paymentUrl,
            String orderTrackingUrl
    ) {
    }
}
