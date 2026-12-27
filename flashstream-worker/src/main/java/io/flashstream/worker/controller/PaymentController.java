package io.flashstream.worker.controller;

import io.flashstream.worker.entity.OrderEntity;
import io.flashstream.worker.service.PaymentService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/payments")
public class PaymentController {

    private final PaymentService paymentService;

    public PaymentController(PaymentService paymentService) {
        this.paymentService = paymentService;
    }

    @PostMapping("/{reservationId}/confirm")
    public ResponseEntity<Map<String, Object>> confirm(@PathVariable String reservationId) {
        OrderEntity confirmed = paymentService.confirmPayment(reservationId);
        return ResponseEntity.ok(Map.of(
                "reservationId", confirmed.getReservationId(),
                "status", confirmed.getStatus().name(),
                "totalAmount", confirmed.getTotalAmount()
        ));
    }
}
