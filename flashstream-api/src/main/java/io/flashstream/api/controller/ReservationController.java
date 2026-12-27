package io.flashstream.api.controller;

import io.flashstream.api.service.ReservationService;
import io.flashstream.common.dto.OrderStatusResponse;
import io.flashstream.common.dto.ReservationRequest;
import io.flashstream.common.dto.ReservationResponse;
import io.flashstream.common.security.AdmissionTokenService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1")
public class ReservationController {

    private final ReservationService reservationService;
    private final AdmissionTokenService admissionTokenService;
    private final boolean requireAdmissionToken;

    public ReservationController(
            ReservationService reservationService,
            AdmissionTokenService admissionTokenService,
            @Value("${flashstream.security.require-admission-token:true}") boolean requireAdmissionToken) {
        this.reservationService = reservationService;
        this.admissionTokenService = admissionTokenService;
        this.requireAdmissionToken = requireAdmissionToken;
    }

    @PostMapping("/flash-sales/{flashSaleId}/reserve")
    public ResponseEntity<ReservationResponse> reserveStock(
            @PathVariable String flashSaleId,
            @RequestHeader("X-Idempotency-Key") String idempotencyKey,
            @RequestHeader(value = "X-Admission-Token", required = false) String admissionToken,
            @Valid @RequestBody ReservationRequest request) {

        if (requireAdmissionToken) {
            var claims = admissionTokenService.verify(admissionToken, flashSaleId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid or missing X-Admission-Token"));
            if (!claims.userId().equals(request.userId())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Admission token subject does not match userId");
            }
        }

        ReservationResponse response = reservationService.reserve(flashSaleId, idempotencyKey, request);
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(response);
    }

    @GetMapping("/orders/{reservationId}")
    public ResponseEntity<OrderStatusResponse> getOrderStatus(@PathVariable String reservationId) {
        return reservationService.getOrderStatus(reservationId)
                .map(ResponseEntity::ok)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Reservation not found or expired"));
    }
}
