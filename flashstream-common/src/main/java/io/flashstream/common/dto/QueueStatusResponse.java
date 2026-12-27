package io.flashstream.common.dto;

public record QueueStatusResponse(
        String flashSaleId,
        String userId,
        String status,
        long position,
        String admissionToken
) {
}
