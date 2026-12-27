package io.flashstream.gateway.filter;

import io.flashstream.common.security.AdmissionTokenService;
import io.flashstream.gateway.ratelimit.TokenBucketRateLimiter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Edge filter enforcing load shedding (503), token-bucket rate limiting (429),
 * and preliminary JWT admission token verification on /reserve endpoints (401).
 */
public class EdgeAdmissionFilter extends OncePerRequestFilter {

    private final TokenBucketRateLimiter rateLimiter;
    private final LoadSheddingMonitor loadSheddingMonitor;
    private final AdmissionTokenService admissionTokenService;

    public EdgeAdmissionFilter(
            TokenBucketRateLimiter rateLimiter,
            LoadSheddingMonitor loadSheddingMonitor,
            AdmissionTokenService admissionTokenService) {
        this.rateLimiter = rateLimiter;
        this.loadSheddingMonitor = loadSheddingMonitor;
        this.admissionTokenService = admissionTokenService;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        String path = request.getRequestURI();
        if ("OPTIONS".equalsIgnoreCase(request.getMethod()) || !path.startsWith("/api/")) {
            filterChain.doFilter(request, response);
            return;
        }

        if (loadSheddingMonitor.shouldShedLoad()) {
            response.setStatus(HttpServletResponse.SC_SERVICE_UNAVAILABLE);
            response.setHeader("Retry-After", "5");
            response.setContentType("application/json");
            response.getWriter().write("{\"code\":\"LOAD_SHEDDING\",\"message\":\"System under peak load, retry shortly.\"}");
            return;
        }

        String clientKey = resolveClientKey(request);
        TokenBucketRateLimiter.ConsumeResult limit = rateLimiter.tryConsume(clientKey);
        response.setHeader("X-RateLimit-Remaining", String.valueOf(limit.remainingTokens()));
        if (!limit.allowed()) {
            response.setStatus(429);
            response.setHeader("Retry-After", "1");
            response.setContentType("application/json");
            response.getWriter().write("{\"code\":\"RATE_LIMITED\",\"message\":\"Too many requests.\"}");
            return;
        }

        if (path.endsWith("/reserve") && "POST".equalsIgnoreCase(request.getMethod())) {
            String token = request.getHeader("X-Admission-Token");
            String saleId = extractSaleId(path);
            if (admissionTokenService.verify(token, saleId).isEmpty()) {
                response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                response.setContentType("application/json");
                response.getWriter().write("{\"code\":\"ADMISSION_REQUIRED\",\"message\":\"Valid X-Admission-Token required.\"}");
                return;
            }
        }

        filterChain.doFilter(request, response);
    }

    private String resolveClientKey(HttpServletRequest request) {
        String userId = request.getHeader("X-User-Id");
        if (userId != null && !userId.isBlank()) {
            return "user:" + userId;
        }
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return "ip:" + forwarded.split(",")[0].trim();
        }
        return "ip:" + request.getRemoteAddr();
    }

    private String extractSaleId(String path) {
        // /api/v1/flash-sales/{saleId}/reserve
        String[] parts = path.split("/");
        return parts.length >= 5 ? parts[4] : null;
    }
}
