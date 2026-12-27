package io.flashstream.api.controller;

import io.flashstream.api.service.K6LoadTestService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/admin/load-test/k6")
public class K6LoadTestController {

    private final K6LoadTestService k6LoadTestService;

    public K6LoadTestController(K6LoadTestService k6LoadTestService) {
        this.k6LoadTestService = k6LoadTestService;
    }

    @PostMapping
    public ResponseEntity<K6LoadTestService.K6RunResult> triggerK6(@RequestBody K6StartRequest request) {
        K6LoadTestService.K6RunResult result = k6LoadTestService.startRun(
                request.vus(),
                request.durationSeconds(),
                request.targetSaleId()
        );
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(result);
    }

    @GetMapping("/{runId}")
    public ResponseEntity<K6LoadTestService.K6RunResult> getRunStatus(@PathVariable String runId) {
        return k6LoadTestService.getRun(runId)
                .map(ResponseEntity::ok)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "k6 runId not found"));
    }

    public record K6StartRequest(int vus, int durationSeconds, String targetSaleId) {
    }
}
