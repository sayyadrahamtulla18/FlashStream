package io.flashstream.worker.service;

import io.flashstream.common.domain.OrderStatus;
import io.flashstream.common.redis.RedisKeys;
import io.flashstream.worker.entity.OrderEntity;
import io.flashstream.worker.repository.OrderRepository;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.Deque;
import java.util.concurrent.ConcurrentLinkedDeque;

/**
 * Handles payment confirmation with a 10-second sliding-window circuit breaker (>50% error threshold).
 */
@Service
public class PaymentService {

    private final OrderRepository orderRepository;
    private final StringRedisTemplate redisTemplate;
    private final Deque<PaymentAttempt> recentAttempts = new ConcurrentLinkedDeque<>();
    private volatile long circuitOpenUntilMs = 0L;

    public PaymentService(OrderRepository orderRepository, StringRedisTemplate redisTemplate) {
        this.orderRepository = orderRepository;
        this.redisTemplate = redisTemplate;
    }

    @Transactional
    public OrderEntity confirmPayment(String reservationId) {
        long now = System.currentTimeMillis();
        if (now < circuitOpenUntilMs) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Payment processor circuit breaker OPEN; authorization queued");
        }

        OrderEntity order = orderRepository.findById(reservationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found"));

        if (order.getStatus() == OrderStatus.EXPIRED) {
            throw new ResponseStatusException(HttpStatus.GONE, "Reservation already expired");
        }
        if (order.getStatus() == OrderStatus.CONFIRMED) {
            return order;
        }

        order.setStatus(OrderStatus.CONFIRMED);
        OrderEntity saved = orderRepository.save(order);
        redisTemplate.delete(RedisKeys.reservation(reservationId));
        recordAttempt(true);
        return saved;
    }

    public void recordDownstreamFailure() {
        recordAttempt(false);
    }

    public boolean isCircuitOpen() {
        return System.currentTimeMillis() < circuitOpenUntilMs;
    }

    private void recordAttempt(boolean success) {
        long now = System.currentTimeMillis();
        recentAttempts.addLast(new PaymentAttempt(now, success));
        while (!recentAttempts.isEmpty() && now - recentAttempts.peekFirst().timestampMs() > 10_000L) {
            recentAttempts.pollFirst();
        }
        int total = recentAttempts.size();
        if (total >= 4) {
            long failures = recentAttempts.stream().filter(a -> !a.success()).count();
            if ((double) failures / total > 0.5) {
                circuitOpenUntilMs = now + 10_000L;
            }
        }
    }

    private record PaymentAttempt(long timestampMs, boolean success) {
    }
}
