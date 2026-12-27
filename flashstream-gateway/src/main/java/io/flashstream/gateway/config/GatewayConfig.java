package io.flashstream.gateway.config;

import io.flashstream.common.security.AdmissionTokenService;
import io.flashstream.gateway.filter.EdgeAdmissionFilter;
import io.flashstream.gateway.filter.LoadSheddingMonitor;
import io.flashstream.gateway.ratelimit.TokenBucketRateLimiter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestClient;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class GatewayConfig implements WebMvcConfigurer {

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOrigins(
                        "http://localhost:5173",
                        "http://localhost:5174",
                        "http://127.0.0.1:5173",
                        "http://127.0.0.1:5174"
                )
                .allowedMethods("GET", "POST", "PUT", "DELETE", "OPTIONS")
                .allowedHeaders("Content-Type", "X-Idempotency-Key", "X-Admission-Token", "X-User-Id")
                .exposedHeaders("Retry-After", "X-RateLimit-Remaining")
                .maxAge(3600);
    }

    @Bean
    public TokenBucketRateLimiter tokenBucketRateLimiter(
            @Value("${flashstream.gateway.rate-limit.capacity:100}") long capacity,
            @Value("${flashstream.gateway.rate-limit.refill-per-second:50}") long refillPerSecond) {
        return new TokenBucketRateLimiter(capacity, refillPerSecond);
    }

    @Bean
    public LoadSheddingMonitor loadSheddingMonitor(
            @Value("${flashstream.gateway.load-shedding.max-cpu-load:0.85}") double maxCpuLoad,
            @Value("${flashstream.gateway.load-shedding.max-heap-usage:0.85}") double maxHeapUsage) {
        return new LoadSheddingMonitor(maxCpuLoad, maxHeapUsage);
    }

    @Bean
    public AdmissionTokenService admissionTokenService(
            @Value("${flashstream.security.admission-secret}") String secret) {
        return new AdmissionTokenService(secret, 120);
    }

    @Bean
    public EdgeAdmissionFilter edgeAdmissionFilter(
            TokenBucketRateLimiter rateLimiter,
            LoadSheddingMonitor loadSheddingMonitor,
            AdmissionTokenService admissionTokenService) {
        return new EdgeAdmissionFilter(rateLimiter, loadSheddingMonitor, admissionTokenService);
    }

    @Bean
    public RestClient apiRestClient(
            @Value("${flashstream.gateway.api-base-url:http://localhost:8081}") String apiBaseUrl) {
        return RestClient.builder().baseUrl(apiBaseUrl).build();
    }

    @Bean
    public RestClient workerRestClient(
            @Value("${flashstream.gateway.worker-base-url:http://localhost:8082}") String workerBaseUrl) {
        return RestClient.builder().baseUrl(workerBaseUrl).build();
    }
}
