package io.flashstream.api.service;

import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class K6LoadTestService {

    private final ObjectMapper objectMapper;
    private final Map<String, K6RunState> runs = new ConcurrentHashMap<>();

    public K6LoadTestService(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public K6RunResult startRun(int requestedVus, int requestedDurationSeconds, String targetSaleId) {
        int vus = Math.max(1, Math.min(1000, requestedVus));
        int duration = Math.max(5, Math.min(120, requestedDurationSeconds));
        String saleId = (targetSaleId == null || targetSaleId.isBlank()) ? "FS-2026-LS" : targetSaleId.trim();
        String runId = "k6-" + UUID.randomUUID().toString().substring(0, 8);

        K6RunState state = new K6RunState(runId, vus, duration, saleId);
        runs.put(runId, state);

        Thread.ofVirtual().name("k6-runner-" + runId).start(() -> executeK6(state));
        return state.toResult();
    }

    public Optional<K6RunResult> getRun(String runId) {
        return Optional.ofNullable(runs.get(runId)).map(K6RunState::toResult);
    }

    private void executeK6(K6RunState state) {
        Path summaryPath = Path.of("/tmp", state.runId + "-summary.json");
        Path scriptPath = resolveScriptPath();

        ProcessBuilder pb = new ProcessBuilder(
                "k6", "run",
                "--vus", String.valueOf(state.vus),
                "--duration", state.durationSeconds + "s",
                "--summary-export=" + summaryPath,
                scriptPath.toString()
        );
        pb.redirectErrorStream(true);
        pb.environment().put("SALE_ID", state.saleId);
        pb.environment().put("BASE_URL", "http://localhost:8080");

        try {
            Process process = pb.start();
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(process.getInputStream()))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    state.appendLog(line);
                }
            }
            int exitCode = process.waitFor();
            state.exitCode = exitCode;
            state.summary = parseSummary(summaryPath);
            state.status = (exitCode == 0 || exitCode == 99) ? "COMPLETED" : "FAILED";
        } catch (IOException ex) {
            state.exitCode = -1;
            state.k6Missing = ex.getMessage() != null && ex.getMessage().toLowerCase().contains("k6");
            state.status = "FAILED";
            state.appendLog("ERROR: " + ex.getMessage());
            if (state.k6Missing) {
                state.appendLog("Install k6 on the backend host with: brew install k6");
            }
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            state.exitCode = -1;
            state.status = "FAILED";
            state.appendLog("ERROR: Load test interrupted");
        }
    }

    private Path resolveScriptPath() {
        Path direct = Path.of("infra/k6/flash_sale_load_test.js");
        if (Files.exists(direct)) {
            return direct;
        }
        Path parent = Path.of("../infra/k6/flash_sale_load_test.js");
        return Files.exists(parent) ? parent : direct;
    }

    private K6SummaryMetrics parseSummary(Path summaryPath) {
        if (!Files.exists(summaryPath)) {
            return null;
        }
        try {
            JsonNode root = objectMapper.readTree(Files.readString(summaryPath));
            JsonNode metrics = root.path("metrics");
            long httpReqs = metrics.path("http_reqs").path("values").path("count").asLong(0L);
            double failedRate = metrics.path("http_req_failed").path("values").path("rate").asDouble(0.0);
            JsonNode dur = metrics.path("http_req_duration").path("values");
            double p50 = dur.path("med").asDouble(0.0);
            double p95 = dur.path("p(95)").asDouble(0.0);
            double p99 = dur.path("p(99)").asDouble(dur.path("max").asDouble(0.0));
            boolean thresholdsOk = p95 < 15.0 && p99 < 30.0;
            return new K6SummaryMetrics(httpReqs, failedRate, round2(p50), round2(p95), round2(p99), thresholdsOk);
        } catch (Exception ex) {
            return null;
        }
    }

    private static double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }

    private static final class K6RunState {
        final String runId;
        final int vus;
        final int durationSeconds;
        final String saleId;
        volatile String status = "RUNNING";
        volatile Integer exitCode;
        volatile boolean k6Missing = false;
        volatile K6SummaryMetrics summary;
        final List<String> logs = Collections.synchronizedList(new ArrayList<>());

        K6RunState(String runId, int vus, int durationSeconds, String saleId) {
            this.runId = runId;
            this.vus = vus;
            this.durationSeconds = durationSeconds;
            this.saleId = saleId;
        }

        void appendLog(String line) {
            synchronized (logs) {
                logs.add(line);
                if (logs.size() > 150) {
                    logs.removeFirst();
                }
            }
        }

        K6RunResult toResult() {
            List<String> tail;
            synchronized (logs) {
                tail = List.copyOf(logs);
            }
            return new K6RunResult(runId, vus, durationSeconds, saleId, status, exitCode, k6Missing, summary, tail);
        }
    }

    public record K6SummaryMetrics(
            long httpReqs,
            double httpReqFailedRate,
            double p50Ms,
            double p95Ms,
            double p99Ms,
            boolean thresholdsPassed
    ) {
    }

    public record K6RunResult(
            String runId,
            int vus,
            int durationSeconds,
            String targetSaleId,
            String status,
            Integer exitCode,
            boolean k6Missing,
            K6SummaryMetrics summary,
            List<String> logTail
    ) {
    }
}
