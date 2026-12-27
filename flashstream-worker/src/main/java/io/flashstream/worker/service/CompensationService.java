package io.flashstream.worker.service;

import io.flashstream.common.domain.OrderStatus;
import io.flashstream.common.redis.RedisKeys;
import io.flashstream.worker.entity.OrderEntity;
import io.flashstream.worker.repository.OrderRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

/**
 * Compensates expired unpaid reservations by marking the order EXPIRED in PostgreSQL
 * and atomically restoring stock + removing the user from claimed_users in Redis.
 */
@Service
public class CompensationService {

    private static final Logger log = LoggerFactory.getLogger(CompensationService.class);

    private final OrderRepository orderRepository;
    private final StringRedisTemplate redisTemplate;
    private final DefaultRedisScript<String> restoreStockScript;

    public CompensationService(
            OrderRepository orderRepository,
            StringRedisTemplate redisTemplate,
            DefaultRedisScript<String> restoreStockScript) {
        this.orderRepository = orderRepository;
        this.redisTemplate = redisTemplate;
        this.restoreStockScript = restoreStockScript;
    }

    @Transactional
    public boolean compensateExpiredReservation(String reservationId) {
        return orderRepository.findById(reservationId)
                .filter(order -> order.getStatus() == OrderStatus.PENDING_PAYMENT)
                .map(order -> {
                    order.setStatus(OrderStatus.EXPIRED);
                    orderRepository.save(order);
                    restoreRedisStock(order);
                    log.info("Compensated expired reservationId={} saleId={} qty={}",
                            reservationId, order.getFlashSaleId(), order.getQuantity());
                    return true;
                })
                .orElse(false);
    }

    @Scheduled(fixedDelay = 30_000)
    @Transactional
    public void sweepExpiredOrders() {
        List<OrderEntity> expired = orderRepository.findByStatusAndExpiresAtBefore(
                OrderStatus.PENDING_PAYMENT, Instant.now());
        for (OrderEntity order : expired) {
            order.setStatus(OrderStatus.EXPIRED);
            orderRepository.save(order);
            restoreRedisStock(order);
            log.info("Sweep reclaimed expired reservationId={}", order.getReservationId());
        }
    }

    private void restoreRedisStock(OrderEntity order) {
        redisTemplate.execute(
                restoreStockScript,
                List.of(
                        RedisKeys.saleStock(order.getFlashSaleId()),
                        RedisKeys.saleClaimedUsers(order.getFlashSaleId())
                ),
                String.valueOf(order.getQuantity()),
                order.getUserId()
        );
    }
}
