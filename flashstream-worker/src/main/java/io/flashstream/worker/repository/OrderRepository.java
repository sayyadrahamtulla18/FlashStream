package io.flashstream.worker.repository;

import io.flashstream.common.domain.OrderStatus;
import io.flashstream.worker.entity.OrderEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;

public interface OrderRepository extends JpaRepository<OrderEntity, String> {

    List<OrderEntity> findByStatusAndExpiresAtBefore(OrderStatus status, Instant cutoff);
}
