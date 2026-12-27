package io.flashstream.api.controller;

import io.flashstream.api.service.ReservationService;
import io.flashstream.common.dto.ReservationResponse;
import io.flashstream.common.security.AdmissionTokenService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(ReservationController.class)
@Import(ApiExceptionHandler.class)
class ReservationControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ReservationService reservationService;

    @MockitoBean
    private AdmissionTokenService admissionTokenService;

    @Test
    void shouldReturn202AcceptedWhenAdmissionTokenIsValid() throws Exception {
        String token = "valid-jwt";
        when(admissionTokenService.verify(token, "FS-2026-L5"))
                .thenReturn(java.util.Optional.of(new AdmissionTokenService.TokenClaims("USR-88301", "FS-2026-L5", Instant.now().plusSeconds(60))));

        ReservationResponse response = new ReservationResponse(
                "RESERVATION_ACCEPTED",
                "Inventory provisionally reserved.",
                new ReservationResponse.ReservationData(
                        "RSV-1234",
                        "FS-2026-L5",
                        Instant.now().plusSeconds(300),
                        "https://checkout.flashstream.io/pay/RSV-1234",
                        "/api/v1/orders/RSV-1234"
                )
        );
        when(reservationService.reserve(eq("FS-2026-L5"), eq("req-1"), any())).thenReturn(response);

        mockMvc.perform(post("/api/v1/flash-sales/FS-2026-L5/reserve")
                        .header("X-Idempotency-Key", "req-1")
                        .header("X-Admission-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"productId":"PRD-9902-X1","quantity":1,"userId":"USR-88301"}
                                """))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.code").value("RESERVATION_ACCEPTED"))
                .andExpect(jsonPath("$.data.reservationId").value("RSV-1234"));
    }

    @Test
    void shouldReturn401WhenAdmissionTokenInvalid() throws Exception {
        when(admissionTokenService.verify("bad-token", "FS-2026-L5")).thenReturn(java.util.Optional.empty());

        mockMvc.perform(post("/api/v1/flash-sales/FS-2026-L5/reserve")
                        .header("X-Idempotency-Key", "req-2")
                        .header("X-Admission-Token", "bad-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"productId":"PRD-9902-X1","quantity":1,"userId":"USR-88301"}
                                """))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void shouldReturn410GoneWhenStockExhausted() throws Exception {
        when(admissionTokenService.verify("valid-jwt", "FS-2026-L5"))
                .thenReturn(java.util.Optional.of(new AdmissionTokenService.TokenClaims("USR-88301", "FS-2026-L5", Instant.now().plusSeconds(60))));
        when(reservationService.reserve(eq("FS-2026-L5"), eq("req-3"), any()))
                .thenThrow(new ResponseStatusException(HttpStatus.GONE, "Flash sale inventory exhausted"));

        mockMvc.perform(post("/api/v1/flash-sales/FS-2026-L5/reserve")
                        .header("X-Idempotency-Key", "req-3")
                        .header("X-Admission-Token", "valid-jwt")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"productId":"PRD-9902-X1","quantity":1,"userId":"USR-88301"}
                                """))
                .andExpect(status().isGone());
    }
}
