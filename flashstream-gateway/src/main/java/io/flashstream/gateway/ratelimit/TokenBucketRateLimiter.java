package io.flashstream.gateway.ratelimit;

import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Lock-free CAS Token Bucket rate limiter keyed by client IP or User ID.
 */
public class TokenBucketRateLimiter {

    private final long capacity;
    private final long refillPerSecond;
    private final ConcurrentHashMap<String, AtomicReference<BucketState>> buckets = new ConcurrentHashMap<>();

    public TokenBucketRateLimiter(long capacity, long refillPerSecond) {
        this.capacity = capacity;
        this.refillPerSecond = refillPerSecond;
    }

    public ConsumeResult tryConsume(String key) {
        AtomicReference<BucketState> ref = buckets.computeIfAbsent(
                key, k -> new AtomicReference<>(new BucketState(capacity, System.nanoTime()))
        );

        while (true) {
            BucketState current = ref.get();
            long now = System.nanoTime();
            long elapsedNanos = Math.max(0L, now - current.lastRefillNanos());
            long tokensToAdd = (elapsedNanos * refillPerSecond) / 1_000_000_000L;
            long refilled = Math.min(capacity, current.tokens() + tokensToAdd);
            long newLastRefill = tokensToAdd > 0 ? now : current.lastRefillNanos();

            if (refilled <= 0) {
                BucketState updated = new BucketState(0, newLastRefill);
                if (ref.compareAndSet(current, updated)) {
                    return new ConsumeResult(false, 0);
                }
            } else {
                BucketState updated = new BucketState(refilled - 1, newLastRefill);
                if (ref.compareAndSet(current, updated)) {
                    return new ConsumeResult(true, refilled - 1);
                }
            }
        }
    }

    private record BucketState(long tokens, long lastRefillNanos) {
    }

    public record ConsumeResult(boolean allowed, long remainingTokens) {
    }
}
