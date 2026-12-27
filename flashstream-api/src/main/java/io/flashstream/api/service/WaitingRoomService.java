package io.flashstream.api.service;

import io.flashstream.common.dto.QueueStatusResponse;
import io.flashstream.common.redis.RedisKeys;
import io.flashstream.common.security.AdmissionTokenService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.util.Set;

/**
 * Redis ZSET-backed Virtual Waiting Room issuing signed JWT Admission Tokens.
 */
@Service
public class WaitingRoomService {

    private final StringRedisTemplate redisTemplate;
    private final AdmissionTokenService admissionTokenService;
    private final int admitBatchSize;

    public WaitingRoomService(
            StringRedisTemplate redisTemplate,
            AdmissionTokenService admissionTokenService,
            @Value("${flashstream.waiting-room.admit-batch-size:500}") int admitBatchSize) {
        this.redisTemplate = redisTemplate;
        this.admissionTokenService = admissionTokenService;
        this.admitBatchSize = admitBatchSize;
    }

    public QueueStatusResponse join(String flashSaleId, String userId) {
        if (Boolean.TRUE.equals(redisTemplate.opsForSet().isMember(RedisKeys.waitingRoomAdmitted(flashSaleId), userId))) {
            String token = admissionTokenService.issueToken(userId, flashSaleId);
            return new QueueStatusResponse(flashSaleId, userId, "ADMITTED", 0L, token);
        }
        String queueKey = RedisKeys.waitingRoomQueue(flashSaleId);
        redisTemplate.opsForZSet().addIfAbsent(queueKey, userId, System.nanoTime());
        Long rank = redisTemplate.opsForZSet().rank(queueKey, userId);
        long position = rank != null ? rank + 1 : 1L;
        return new QueueStatusResponse(flashSaleId, userId, "QUEUED", position, null);
    }

    public QueueStatusResponse getStatus(String flashSaleId, String userId) {
        if (Boolean.TRUE.equals(redisTemplate.opsForSet().isMember(RedisKeys.waitingRoomAdmitted(flashSaleId), userId))) {
            String token = admissionTokenService.issueToken(userId, flashSaleId);
            return new QueueStatusResponse(flashSaleId, userId, "ADMITTED", 0L, token);
        }
        Long rank = redisTemplate.opsForZSet().rank(RedisKeys.waitingRoomQueue(flashSaleId), userId);
        if (rank == null) {
            return new QueueStatusResponse(flashSaleId, userId, "NOT_IN_QUEUE", -1L, null);
        }
        return new QueueStatusResponse(flashSaleId, userId, "QUEUED", rank + 1, null);
    }

    /**
     * Periodically admits head-of-line users from active waiting room queues.
     */
    @Scheduled(fixedDelayString = "${flashstream.waiting-room.admit-interval-ms:1000}")
    public void admitNextBatch() {
        Set<String> keys = redisTemplate.keys("flashstream:queue:*:fifo");
        if (keys == null || keys.isEmpty()) {
            return;
        }
        for (String queueKey : keys) {
            String saleId = extractSaleId(queueKey);
            Set<String> admittedUsers = redisTemplate.opsForZSet().range(queueKey, 0, admitBatchSize - 1L);
            if (admittedUsers != null && !admittedUsers.isEmpty()) {
                String[] users = admittedUsers.toArray(String[]::new);
                redisTemplate.opsForSet().add(RedisKeys.waitingRoomAdmitted(saleId), users);
                redisTemplate.opsForZSet().remove(queueKey, (Object[]) users);
            }
        }
    }

    private String extractSaleId(String queueKey) {
        // format: flashstream:queue:{saleId}:fifo
        String[] parts = queueKey.split(":");
        return parts.length >= 4 ? parts[2] : "default";
    }
}
