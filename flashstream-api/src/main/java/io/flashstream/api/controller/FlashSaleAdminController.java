package io.flashstream.api.controller;

import io.flashstream.common.redis.RedisKeys;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.Map;

/**
 * Admin endpoints for seeding flash sale inventory and inspecting live Redis metrics from the UI.
 */
@RestController
@RequestMapping("/api/v1/admin/flash-sales")
public class FlashSaleAdminController {

    private final StringRedisTemplate redisTemplate;

    public FlashSaleAdminController(StringRedisTemplate redisTemplate) {
        this.redisTemplate = redisTemplate;
    }

    @PostMapping("/{flashSaleId}/init")
    public ResponseEntity<Map<String, Object>> initSale(
            @PathVariable String flashSaleId,
            @RequestParam(defaultValue = "100") int stock,
            @RequestParam(defaultValue = "299.99") String price,
            @RequestParam(defaultValue = "3600") long durationSeconds) {

        long nowMs = Instant.now().toEpochMilli();
        long endMs = nowMs + (durationSeconds * 1000L);

        redisTemplate.opsForHash().putAll(RedisKeys.saleMeta(flashSaleId), Map.of(
                "status", "ACTIVE",
                "startEpochMs", String.valueOf(nowMs - 1000L),
                "endEpochMs", String.valueOf(endMs),
                "price", price,
                "initialStock", String.valueOf(stock)
        ));
        redisTemplate.opsForValue().set(RedisKeys.saleStock(flashSaleId), String.valueOf(stock));
        redisTemplate.delete(RedisKeys.saleClaimedUsers(flashSaleId));
        redisTemplate.delete(RedisKeys.waitingRoomQueue(flashSaleId));
        redisTemplate.delete(RedisKeys.waitingRoomAdmitted(flashSaleId));

        return ResponseEntity.ok(Map.of(
                "flashSaleId", flashSaleId,
                "status", "ACTIVE",
                "initialStock", stock,
                "availableStock", stock,
                "price", price
        ));
    }

    @GetMapping("/{flashSaleId}/metrics")
    public ResponseEntity<Map<String, Object>> getSaleMetrics(@PathVariable String flashSaleId) {
        String stockStr = redisTemplate.opsForValue().get(RedisKeys.saleStock(flashSaleId));
        long availableStock = stockStr != null ? Long.parseLong(stockStr) : 0L;
        Long claimedCount = redisTemplate.opsForSet().size(RedisKeys.saleClaimedUsers(flashSaleId));
        Long queueSize = redisTemplate.opsForZSet().zCard(RedisKeys.waitingRoomQueue(flashSaleId));
        Long admittedSize = redisTemplate.opsForSet().size(RedisKeys.waitingRoomAdmitted(flashSaleId));
        Object statusObj = redisTemplate.opsForHash().get(RedisKeys.saleMeta(flashSaleId), "status");
        Object initialObj = redisTemplate.opsForHash().get(RedisKeys.saleMeta(flashSaleId), "initialStock");

        return ResponseEntity.ok(Map.of(
                "flashSaleId", flashSaleId,
                "status", statusObj != null ? statusObj.toString() : "UNINITIALIZED",
                "initialStock", initialObj != null ? Long.parseLong(initialObj.toString()) : 0L,
                "availableStock", availableStock,
                "claimedUsers", claimedCount != null ? claimedCount : 0L,
                "queuedUsers", queueSize != null ? queueSize : 0L,
                "admittedUsers", admittedSize != null ? admittedSize : 0L
        ));
    }
}
