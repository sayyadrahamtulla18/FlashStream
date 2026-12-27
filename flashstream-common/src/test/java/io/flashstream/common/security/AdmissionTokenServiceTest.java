package io.flashstream.common.security;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class AdmissionTokenServiceTest {

    private static final String SECRET = "flashstream-super-secret-signing-key-2026";

    @Test
    void shouldIssueAndVerifyValidToken() {
        AdmissionTokenService service = new AdmissionTokenService(SECRET, 60);
        String token = service.issueToken("USR-101", "FS-2026-L5");

        var claims = service.verify(token, "FS-2026-L5");
        assertThat(claims).isPresent();
        assertThat(claims.get().userId()).isEqualTo("USR-101");
        assertThat(claims.get().flashSaleId()).isEqualTo("FS-2026-L5");
    }

    @Test
    void shouldRejectTokenForDifferentSale() {
        AdmissionTokenService service = new AdmissionTokenService(SECRET, 60);
        String token = service.issueToken("USR-101", "FS-2026-L5");

        assertThat(service.verify(token, "FS-OTHER")).isEmpty();
    }

    @Test
    void shouldRejectTamperedOrBlankToken() {
        AdmissionTokenService service = new AdmissionTokenService(SECRET, 60);
        assertThat(service.verify("invalid.jwt.token", "FS-2026-L5")).isEmpty();
        assertThat(service.verify(" ", "FS-2026-L5")).isEmpty();
    }
}
