package io.flashstream.worker.entity;

import io.flashstream.common.domain.OrderStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(
        name = "orders",
        indexes = {
                @Index(name = "idx_orders_sale_status", columnList = "flash_sale_id,status"),
                @Index(name = "idx_orders_status_expires", columnList = "status,expires_at")
        }
)
public class OrderEntity {

    @Id
    @Column(name = "reservation_id", length = 64, nullable = false)
    private String reservationId;

    @Column(name = "flash_sale_id", length = 64, nullable = false)
    private String flashSaleId;

    @Column(name = "product_id", length = 64, nullable = false)
    private String productId;

    @Column(name = "user_id", length = 64, nullable = false)
    private String userId;

    @Column(name = "quantity", nullable = false)
    private int quantity;

    @Column(name = "total_amount", precision = 12, scale = 2, nullable = false)
    private BigDecimal totalAmount;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 32, nullable = false)
    private OrderStatus status;

    @Column(name = "idempotency_key", length = 128, nullable = false, unique = true)
    private String idempotencyKey;

    @Column(name = "reserved_at", nullable = false)
    private Instant reservedAt;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected OrderEntity() {
    }

    public OrderEntity(
            String reservationId,
            String flashSaleId,
            String productId,
            String userId,
            int quantity,
            BigDecimal totalAmount,
            OrderStatus status,
            String idempotencyKey,
            Instant reservedAt,
            Instant expiresAt) {
        this.reservationId = reservationId;
        this.flashSaleId = flashSaleId;
        this.productId = productId;
        this.userId = userId;
        this.quantity = quantity;
        this.totalAmount = totalAmount;
        this.status = status;
        this.idempotencyKey = idempotencyKey;
        this.reservedAt = reservedAt;
        this.expiresAt = expiresAt;
        this.updatedAt = reservedAt;
    }

    public String getReservationId() {
        return reservationId;
    }

    public String getFlashSaleId() {
        return flashSaleId;
    }

    public String getProductId() {
        return productId;
    }

    public String getUserId() {
        return userId;
    }

    public int getQuantity() {
        return quantity;
    }

    public BigDecimal getTotalAmount() {
        return totalAmount;
    }

    public OrderStatus getStatus() {
        return status;
    }

    public void setStatus(OrderStatus status) {
        this.status = status;
        this.updatedAt = Instant.now();
    }

    public String getIdempotencyKey() {
        return idempotencyKey;
    }

    public Instant getReservedAt() {
        return reservedAt;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
