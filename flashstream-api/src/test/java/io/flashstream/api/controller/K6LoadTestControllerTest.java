package io.flashstream.api.controller;

import io.flashstream.api.service.K6LoadTestService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Optional;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(K6LoadTestController.class)
@Import(ApiExceptionHandler.class)
class K6LoadTestControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private K6LoadTestService k6LoadTestService;

    @Test
    void shouldTriggerK6RunAndReturn202() throws Exception {
        var result = new K6LoadTestService.K6RunResult(
                "k6-12345678", 500, 30, "FS-2026-LS", "RUNNING", null, false, null, List.of()
        );
        when(k6LoadTestService.startRun(500, 30, "FS-2026-LS")).thenReturn(result);

        mockMvc.perform(post("/api/v1/admin/load-test/k6")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"vus":500,"durationSeconds":30,"targetSaleId":"FS-2026-LS"}
                                """))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.runId").value("k6-12345678"))
                .andExpect(jsonPath("$.status").value("RUNNING"));
    }

    @Test
    void shouldReturn404ForUnknownRunId() throws Exception {
        when(k6LoadTestService.getRun("missing")).thenReturn(Optional.empty());

        mockMvc.perform(get("/api/v1/admin/load-test/k6/missing"))
                .andExpect(status().isNotFound());
    }
}
