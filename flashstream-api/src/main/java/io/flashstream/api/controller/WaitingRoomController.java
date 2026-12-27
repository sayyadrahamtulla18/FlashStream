package io.flashstream.api.controller;

import io.flashstream.api.service.WaitingRoomService;
import io.flashstream.common.dto.QueueStatusResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/queue")
public class WaitingRoomController {

    private final WaitingRoomService waitingRoomService;

    public WaitingRoomController(WaitingRoomService waitingRoomService) {
        this.waitingRoomService = waitingRoomService;
    }

    @PostMapping("/{flashSaleId}/join")
    public ResponseEntity<QueueStatusResponse> joinQueue(
            @PathVariable String flashSaleId,
            @RequestParam String userId) {
        return ResponseEntity.ok(waitingRoomService.join(flashSaleId, userId));
    }

    @GetMapping("/status")
    public ResponseEntity<QueueStatusResponse> getStatus(
            @RequestParam String flashSaleId,
            @RequestParam String userId) {
        return ResponseEntity.ok(waitingRoomService.getStatus(flashSaleId, userId));
    }
}
