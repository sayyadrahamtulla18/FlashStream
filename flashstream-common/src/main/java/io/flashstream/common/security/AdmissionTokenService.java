package io.flashstream.common.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.Optional;

/**
 * Issues and validates short-lived HMAC-SHA256 Admission Tokens for the Virtual Waiting Room.
 */
public class AdmissionTokenService {

    public static final String CLAIM_SALE_ID = "saleId";
    private final SecretKey signingKey;
    private final long defaultTtlSeconds;

    public AdmissionTokenService(String secret, long defaultTtlSeconds) {
        byte[] keyBytes = secret.getBytes(StandardCharsets.UTF_8);
        if (keyBytes.length < 32) {
            throw new IllegalArgumentException("Admission token secret must be at least 32 bytes");
        }
        this.signingKey = Keys.hmacShaKeyFor(keyBytes);
        this.defaultTtlSeconds = defaultTtlSeconds;
    }

    public String issueToken(String userId, String flashSaleId) {
        return issueToken(userId, flashSaleId, defaultTtlSeconds);
    }

    public String issueToken(String userId, String flashSaleId, long ttlSeconds) {
        Instant now = Instant.now();
        return Jwts.builder()
                .subject(userId)
                .claim(CLAIM_SALE_ID, flashSaleId)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(ttlSeconds)))
                .signWith(signingKey)
                .compact();
    }

    public Optional<TokenClaims> verify(String token, String expectedSaleId) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        try {
            Claims claims = Jwts.parser()
                    .verifyWith(signingKey)
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();
            String saleId = claims.get(CLAIM_SALE_ID, String.class);
            if (expectedSaleId != null && !expectedSaleId.equals(saleId)) {
                return Optional.empty();
            }
            return Optional.of(new TokenClaims(claims.getSubject(), saleId, claims.getExpiration().toInstant()));
        } catch (JwtException | IllegalArgumentException ex) {
            return Optional.empty();
        }
    }

    public record TokenClaims(String userId, String flashSaleId, Instant expiresAt) {
    }
}
