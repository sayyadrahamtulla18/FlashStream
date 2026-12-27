package io.flashstream.api.service;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import io.flashstream.common.dto.ProductCatalogDto;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import tools.jackson.databind.ObjectMapper;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ProductCatalogServiceTest {

    private StringRedisTemplate redisTemplate;
    private ValueOperations<String, String> valueOps;
    private ProductCatalogService catalogService;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        redisTemplate = mock(StringRedisTemplate.class);
        valueOps = mock(ValueOperations.class);
        when(redisTemplate.opsForValue()).thenReturn(valueOps);

        Cache<String, ProductCatalogDto> l1Cache = Caffeine.newBuilder()
                .maximumSize(100)
                .expireAfterWrite(Duration.ofSeconds(30))
                .build();

        catalogService = new ProductCatalogService(l1Cache, redisTemplate, new ObjectMapper());
    }

    @Test
    void shouldBlockNonExistentProductWithBloomFilterWithoutHittingRedis() {
        var result = catalogService.getProduct("PRD-NON-EXISTENT-9999");

        assertThat(result).isEmpty();
        verify(valueOps, never()).get(anyString());
    }

    @Test
    void shouldServeRegisteredProductFromL1CacheOnSubsequentReads() {
        var first = catalogService.getProduct("PRD-9902-X1");
        assertThat(first).isPresent();
        assertThat(first.get().name()).isEqualTo("FlashStream Limited Edition Console");

        var second = catalogService.getProduct("PRD-9902-X1");
        assertThat(second).isPresent();
    }
}
