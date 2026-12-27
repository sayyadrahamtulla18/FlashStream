package io.flashstream.gateway.filter;

import io.flashstream.common.security.AdmissionTokenService;
import io.flashstream.gateway.ratelimit.TokenBucketRateLimiter;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.assertj.core.api.Assertions.assertThat;

class EdgeAdmissionFilterTest {

    private static final String SECRET = "flashstream-super-secret-signing-key-2026";

    @Test
    void shouldEnforceTokenBucketRateLimit() throws Exception {
        TokenBucketRateLimiter limiter = new TokenBucketRateLimiter(2, 0);
        LoadSheddingMonitor monitor = new LoadSheddingMonitor(1.0, 1.0);
        AdmissionTokenService tokens = new AdmissionTokenService(SECRET, 60);
        EdgeAdmissionFilter filter = new EdgeAdmissionFilter(limiter, monitor, tokens);

        for (int i = 0; i < 2; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/v1/products/PRD-9902-X1");
            req.setRemoteAddr("10.0.0.1");
            MockHttpServletResponse res = new MockHttpServletResponse();
            filter.doFilter(req, res, new MockFilterChain());
            assertThat(res.getStatus()).isEqualTo(200);
        }

        MockHttpServletRequest blockedReq = new MockHttpServletRequest("GET", "/api/v1/products/PRD-9902-X1");
        blockedReq.setRemoteAddr("10.0.0.1");
        MockHttpServletResponse blockedRes = new MockHttpServletResponse();
        filter.doFilter(blockedReq, blockedRes, new MockFilterChain());
        assertThat(blockedRes.getStatus()).isEqualTo(429);
    }

    @Test
    void shouldRejectReserveWithoutValidAdmissionToken() throws Exception {
        TokenBucketRateLimiter limiter = new TokenBucketRateLimiter(10, 10);
        LoadSheddingMonitor monitor = new LoadSheddingMonitor(1.0, 1.0);
        AdmissionTokenService tokens = new AdmissionTokenService(SECRET, 60);
        EdgeAdmissionFilter filter = new EdgeAdmissionFilter(limiter, monitor, tokens);

        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/v1/flash-sales/FS-2026-L5/reserve");
        req.setRemoteAddr("10.0.0.2");
        MockHttpServletResponse res = new MockHttpServletResponse();
        filter.doFilter(req, res, new MockFilterChain());

        assertThat(res.getStatus()).isEqualTo(401);
    }

    @Test
    void shouldAllowCorsPreflightOptionsWithoutRateLimitOrToken() throws Exception {
        TokenBucketRateLimiter limiter = new TokenBucketRateLimiter(0, 0);
        LoadSheddingMonitor monitor = new LoadSheddingMonitor(1.0, 1.0);
        AdmissionTokenService tokens = new AdmissionTokenService(SECRET, 60);
        EdgeAdmissionFilter filter = new EdgeAdmissionFilter(limiter, monitor, tokens);

        MockHttpServletRequest req = new MockHttpServletRequest("OPTIONS", "/api/v1/flash-sales/FS-2026-L5/reserve");
        MockHttpServletResponse res = new MockHttpServletResponse();
        filter.doFilter(req, res, new MockFilterChain());

        assertThat(res.getStatus()).isEqualTo(200);
    }
}
