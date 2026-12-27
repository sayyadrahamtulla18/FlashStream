package io.flashstream.api.service;

import com.github.benmanes.caffeine.cache.Cache;
import com.google.common.hash.BloomFilter;
import com.google.common.hash.Funnels;
import io.flashstream.common.dto.ProductCatalogDto;
import io.flashstream.common.redis.RedisKeys;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Multi-tier L1 (Caffeine) + L2 (Redis) catalog cache with:
 * - Cache Penetration protection: Bloom Filter + 60s null-object caching
 * - Cache Stampede protection: Single-flight Redis mutex (SET NX PX 5000)
 * - Cache Avalanche protection: Jittered TTL (+5s to +60s)
 */
@Service
public class ProductCatalogService {

    private static final long BASE_TTL_SECONDS = 300L;
    private static final long NULL_TTL_SECONDS = 60L;

    private final Cache<String, ProductCatalogDto> l1Cache;
    private final StringRedisTemplate redisTemplate;
    private final ObjectMapper objectMapper;
    private final BloomFilter<String> productBloomFilter;
    private final Map<String, ProductCatalogDto> originStore = new ConcurrentHashMap<>();

    public ProductCatalogService(
            Cache<String, ProductCatalogDto> l1Cache,
            StringRedisTemplate redisTemplate,
            ObjectMapper objectMapper) {
        this.l1Cache = l1Cache;
        this.redisTemplate = redisTemplate;
        this.objectMapper = objectMapper;
        this.productBloomFilter = BloomFilter.create(
                Funnels.stringFunnel(StandardCharsets.UTF_8),
                100_000,
                0.001
        );
        seedDefaultCatalog();
    }

    public void registerProduct(ProductCatalogDto product) {
        originStore.put(product.productId(), product);
        productBloomFilter.put(product.productId());
        l1Cache.invalidate(product.productId());
        redisTemplate.delete(RedisKeys.catalogProduct(product.productId()));
    }

    public Optional<ProductCatalogDto> getProduct(String productId) {
        // 1. L1 Caffeine lookup
        ProductCatalogDto l1Hit = l1Cache.getIfPresent(productId);
        if (l1Hit != null) {
            return l1Hit.exists() ? Optional.of(l1Hit) : Optional.empty();
        }

        // 2. Bloom Filter check (Cache Penetration defense)
        if (!productBloomFilter.mightContain(productId)) {
            return Optional.empty();
        }

        // 3. L2 Redis lookup
        String redisKey = RedisKeys.catalogProduct(productId);
        String cachedJson = redisTemplate.opsForValue().get(redisKey);
        if (cachedJson != null) {
            ProductCatalogDto dto = objectMapper.readValue(cachedJson, ProductCatalogDto.class);
            l1Cache.put(productId, dto);
            return dto.exists() ? Optional.of(dto) : Optional.empty();
        }

        // 4. Single-flight mutex lock (Cache Stampede defense)
        String lockKey = RedisKeys.catalogLock(productId);
        String lockToken = UUID.randomUUID().toString();
        Boolean acquired = redisTemplate.opsForValue().setIfAbsent(lockKey, lockToken, Duration.ofMillis(5000));
        if (Boolean.TRUE.equals(acquired)) {
            try {
                ProductCatalogDto loaded = originStore.get(productId);
                if (loaded == null) {
                    ProductCatalogDto nullMarker = ProductCatalogDto.notFound(productId);
                    redisTemplate.opsForValue().set(redisKey, objectMapper.writeValueAsString(nullMarker), Duration.ofSeconds(NULL_TTL_SECONDS));
                    l1Cache.put(productId, nullMarker);
                    return Optional.empty();
                }
                long jitteredTtl = BASE_TTL_SECONDS + ThreadLocalRandom.current().nextLong(5, 61);
                redisTemplate.opsForValue().set(redisKey, objectMapper.writeValueAsString(loaded), Duration.ofSeconds(jitteredTtl));
                l1Cache.put(productId, loaded);
                return Optional.of(loaded);
            } finally {
                if (lockToken.equals(redisTemplate.opsForValue().get(lockKey))) {
                    redisTemplate.delete(lockKey);
                }
            }
        }

        // 5. Fallback for concurrent waiters if lock not acquired
        ProductCatalogDto fallback = originStore.get(productId);
        return Optional.ofNullable(fallback);
    }

    private void seedDefaultCatalog() {
        registerProduct(new ProductCatalogDto(
                "PRD-9902-X1",
                "FlashStream Limited Edition Console",
                "Flagship 2026 Limited Drop",
                new BigDecimal("299.99"),
                "FS-2026-L5",
                true
        ));
    }
}
