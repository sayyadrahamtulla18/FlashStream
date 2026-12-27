package io.flashstream.worker.service;

import io.flashstream.common.domain.OrderStatus;
import io.flashstream.common.event.OrderReservedEvent;
import io.flashstream.worker.entity.OrderEntity;
import io.flashstream.worker.repository.OrderRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.math.BigDecimal;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verify;

@SpringBootTest(properties = {
        "spring.kafka.listener.auto-startup=false",
        "management.health.redis.enabled=false"
})
class OrderWorkerFlowTest {

    @Autowired
    private OrderRepository orderRepository;

    @Autowired
    private OrderEventConsumer orderEventConsumer;

    @Autowired
    private CompensationService compensationService;

    @Autowired
    private PaymentService paymentService;

    @MockitoBean
    private RedisMessageListenerContainer redisKeyExpirationListenerContainer;

    @MockitoBean
    private StringRedisTemplate redisTemplate;

    @Test
    @SuppressWarnings("unchecked")
    void shouldPersistOrderIdempotentlyAndCompensateOnExpiration() {
        Instant now = Instant.now();
        OrderReservedEvent event = new OrderReservedEvent(
                "RSV-TEST-001",
                "FS-2026-L5",
                "PRD-9902-X1",
                "USR-88301",
                1,
                new BigDecimal("299.99"),
                "idem-001",
                now,
                now.plusSeconds(300)
        );

        orderEventConsumer.onOrderReserved(event);
        orderEventConsumer.onOrderReserved(event);

        OrderEntity saved = orderRepository.findById("RSV-TEST-001").orElseThrow();
        assertThat(saved.getStatus()).isEqualTo(OrderStatus.PENDING_PAYMENT);

        boolean compensated = compensationService.compensateExpiredReservation("RSV-TEST-001");
        assertThat(compensated).isTrue();

        OrderEntity expired = orderRepository.findById("RSV-TEST-001").orElseThrow();
        assertThat(expired.getStatus()).isEqualTo(OrderStatus.EXPIRED);
        verify(redisTemplate).execute(any(DefaultRedisScript.class), anyList(), anyString(), anyString());
    }

    @Test
    void shouldConfirmPaymentAndDeleteRedisReservationKey() {
        Instant now = Instant.now();
        orderEventConsumer.onOrderReserved(new OrderReservedEvent(
                "RSV-TEST-002",
                "FS-2026-L5",
                "PRD-9902-X1",
                "USR-88302",
                1,
                new BigDecimal("299.99"),
                "idem-002",
                now,
                now.plusSeconds(300)
        ));

        OrderEntity confirmed = paymentService.confirmPayment("RSV-TEST-002");
        assertThat(confirmed.getStatus()).isEqualTo(OrderStatus.CONFIRMED);
        verify(redisTemplate).delete("flashstream:reservation:RSV-TEST-002");
    }
}
