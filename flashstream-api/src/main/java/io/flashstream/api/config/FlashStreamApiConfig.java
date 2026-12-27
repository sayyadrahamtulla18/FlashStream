package io.flashstream.api.config;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import io.flashstream.common.dto.ProductCatalogDto;
import io.flashstream.common.security.AdmissionTokenService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.scripting.support.ResourceScriptSource;

import java.time.Duration;

@Configuration
public class FlashStreamApiConfig {

    @Bean
    public AdmissionTokenService admissionTokenService(
            @Value("${flashstream.security.admission-secret}") String secret,
            @Value("${flashstream.security.admission-ttl-seconds:120}") long ttlSeconds) {
        return new AdmissionTokenService(secret, ttlSeconds);
    }

    @Bean
    public DefaultRedisScript<String> reserveStockScript() {
        DefaultRedisScript<String> script = new DefaultRedisScript<>();
        script.setScriptSource(new ResourceScriptSource(new ClassPathResource("lua/reserve_stock.lua")));
        script.setResultType(String.class);
        return script;
    }

    @Bean
    public Cache<String, ProductCatalogDto> productL1Cache() {
        return Caffeine.newBuilder()
                .maximumSize(10_000)
                .expireAfterWrite(Duration.ofSeconds(30))
                .recordStats()
                .build();
    }
}
