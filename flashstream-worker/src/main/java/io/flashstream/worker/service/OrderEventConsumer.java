package io.flashstream.worker.service;

import io.flashstream.common.domain.OrderStatus;
import io.flashstream.common.event.OrderReservedEvent;
import io.flashstream.worker.entity.OrderEntity;
import io.flashstream.worker.repository.OrderRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OrderEventConsumer {

    private static final Logger log = LoggerFactory.getLogger(OrderEventConsumer.class);

    private final OrderRepository orderRepository;

    public OrderEventConsumer(OrderRepository orderRepository) {
        this.orderRepository = orderRepository;
    }

    @KafkaListener(
            topics = "${flashstream.kafka.topic-order-reserved:order.reserved}",
            groupId = "flashstream-order-workers",
            concurrency = "4"
    )
    @Transactional
    public void onOrderReserved(OrderReservedEvent event) {
        if (orderRepository.existsById(event.reservationId())) {
            log.debug("Order already persisted for reservationId={}", event.reservationId());
            return;
        }
        OrderEntity entity = new OrderEntity(
                event.reservationId(),
                event.flashSaleId(),
                event.productId(),
                event.userId(),
                event.quantity(),
                event.totalAmount(),
                OrderStatus.PENDING_PAYMENT,
                event.idempotencyKey(),
                event.reservedAt(),
                event.expiresAt()
        );
        orderRepository.save(entity);
        log.info("Persisted PENDING_PAYMENT order reservationId={} saleId={} userId={}",
                event.reservationId(), event.flashSaleId(), event.userId());
    }
}
