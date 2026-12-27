package io.flashstream.api.service;

import io.flashstream.common.domain.OrderStatus;
import io.flashstream.common.dto.OrderStatusResponse;
import io.flashstream.common.dto.ReservationRequest;
import io.flashstream.common.dto.ReservationResponse;
import io.flashstream.common.event.OrderReservedEvent;
import io.flashstream.common.redis.RedisKeys;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.http.HttpStatus;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

@Service
public class ReservationService {

    private static final Logger log = LoggerFactory.getLogger(ReservationService.class);

    private final StringRedisTemplate redisTemplate;
    private final DefaultRedisScript<String> reserveStockScript;
    private final KafkaTemplate<String, OrderReservedEvent> kafkaTemplate;
    private final ObjectMapper objectMapper;
    private final long reservationTtlSeconds;
    private final String checkoutBaseUrl;
    private final String orderReservedTopic;

    public ReservationService(
            StringRedisTemplate redisTemplate,
            DefaultRedisScript<String> reserveStockScript,
            KafkaTemplate<String, OrderReservedEvent> kafkaTemplate,
            ObjectMapper objectMapper,
            @Value("${flashstream.reservation.ttl-seconds:300}") long reservationTtlSeconds,
            @Value("${flashstream.reservation.checkout-base-url:https://checkout.flashstream.io/pay}") String checkoutBaseUrl,
            @Value("${flashstream.kafka.topic-order-reserved:order.reserved}") String orderReservedTopic) {
        this.redisTemplate = redisTemplate;
        this.reserveStockScript = reserveStockScript;
        this.kafkaTemplate = kafkaTemplate;
        this.objectMapper = objectMapper;
        this.reservationTtlSeconds = reservationTtlSeconds;
        this.checkoutBaseUrl = checkoutBaseUrl;
        this.orderReservedTopic = orderReservedTopic;
    }

    public ReservationResponse reserve(String flashSaleId, String idempotencyKey, ReservationRequest request) {
        Instant now = Instant.now();
        Instant expiresAt = now.plusSeconds(reservationTtlSeconds);
        String reservationId = "RSV-" + UUID.randomUUID().toString().substring(0, 12).toUpperCase();

        BigDecimal unitPrice = resolveUnitPrice(flashSaleId);
        BigDecimal totalAmount = unitPrice.multiply(BigDecimal.valueOf(request.quantity()));

        OrderReservedEvent event = new OrderReservedEvent(
                reservationId,
                flashSaleId,
                request.productId(),
                request.userId(),
                request.quantity(),
                totalAmount,
                idempotencyKey,
                now,
                expiresAt
        );

        String reservationJson = serializeEvent(event);

        List<String> keys = List.of(
                RedisKeys.saleMeta(flashSaleId),
                RedisKeys.saleStock(flashSaleId),
                RedisKeys.saleClaimedUsers(flashSaleId),
                RedisKeys.reservation(reservationId),
                RedisKeys.idempotency(idempotencyKey)
        );

        String result = redisTemplate.execute(
                reserveStockScript,
                keys,
                request.userId(),
                String.valueOf(request.quantity()),
                String.valueOf(now.toEpochMilli()),
                reservationId,
                reservationJson,
                String.valueOf(reservationTtlSeconds)
        );

        if (result == null) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Redis Lua script returned null");
        }

        if (result.startsWith("DUPLICATE:")) {
            String existingId = result.substring("DUPLICATE:".length());
            return buildAcceptedResponse(existingId, flashSaleId, expiresAt, "Idempotent duplicate request; returning existing reservation.");
        }

        return switch (result) {
            case "OK" -> {
                publishOrderReservedAsync(event);
                yield buildAcceptedResponse(
                        reservationId,
                        flashSaleId,
                        expiresAt,
                        "Inventory provisionally reserved. Complete payment within " + reservationTtlSeconds + " seconds."
                );
            }
            case "STOCK_EXHAUSTED" -> throw new ResponseStatusException(HttpStatus.GONE, "Flash sale inventory exhausted");
            case "ALREADY_CLAIMED" -> throw new ResponseStatusException(HttpStatus.CONFLICT, "User has already claimed maximum allocation");
            case "CAMPAIGN_INACTIVE", "CAMPAIGN_OUT_OF_WINDOW" ->
                    throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Flash sale is not active");
            default -> throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Unexpected reservation result: " + result);
        };
    }

    public Optional<OrderStatusResponse> getOrderStatus(String reservationId) {
        String key = RedisKeys.reservation(reservationId);
        String json = redisTemplate.opsForValue().get(key);
        if (json == null) {
            return Optional.empty();
        }
        Long ttl = redisTemplate.getExpire(key, TimeUnit.SECONDS);
        long remaining = ttl != null && ttl > 0 ? ttl : 0L;
        OrderReservedEvent event = objectMapper.readValue(json, OrderReservedEvent.class);
        return Optional.of(new OrderStatusResponse(
                reservationId,
                OrderStatus.PENDING_PAYMENT,
                event.userId(),
                event.totalAmount(),
                remaining
        ));
    }

    private void publishOrderReservedAsync(OrderReservedEvent event) {
        kafkaTemplate.send(orderReservedTopic, event.flashSaleId(), event)
                .whenComplete((sendResult, ex) -> {
                    if (ex != null) {
                        log.error("Failed to publish order.reserved event for reservationId={}", event.reservationId(), ex);
                    }
                });
    }

    private BigDecimal resolveUnitPrice(String flashSaleId) {
        Object priceObj = redisTemplate.opsForHash().get(RedisKeys.saleMeta(flashSaleId), "price");
        if (priceObj == null) {
            return new BigDecimal("299.99");
        }
        return new BigDecimal(priceObj.toString());
    }

    private String serializeEvent(OrderReservedEvent event) {
        return objectMapper.writeValueAsString(event);
    }

    private ReservationResponse buildAcceptedResponse(String reservationId, String flashSaleId, Instant expiresAt, String message) {
        return new ReservationResponse(
                "RESERVATION_ACCEPTED",
                message,
                new ReservationResponse.ReservationData(
                        reservationId,
                        flashSaleId,
                        expiresAt,
                        checkoutBaseUrl + "/" + reservationId,
                        "/api/v1/orders/" + reservationId
                )
        );
    }
}
