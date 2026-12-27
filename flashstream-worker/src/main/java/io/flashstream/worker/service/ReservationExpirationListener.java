package io.flashstream.worker.service;

import org.springframework.data.redis.connection.Message;
import org.springframework.data.redis.connection.MessageListener;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;

/**
 * Listens for Redis Keyspace expiration events on {@code flashstream:reservation:{id}}.
 */
@Component
public class ReservationExpirationListener implements MessageListener {

    private static final String RESERVATION_PREFIX = "flashstream:reservation:";

    private final CompensationService compensationService;

    public ReservationExpirationListener(CompensationService compensationService) {
        this.compensationService = compensationService;
    }

    @Override
    public void onMessage(Message message, byte[] pattern) {
        String expiredKey = new String(message.getBody(), StandardCharsets.UTF_8);
        if (expiredKey.startsWith(RESERVATION_PREFIX)) {
            String reservationId = expiredKey.substring(RESERVATION_PREFIX.length());
            compensationService.compensateExpiredReservation(reservationId);
        }
    }
}
