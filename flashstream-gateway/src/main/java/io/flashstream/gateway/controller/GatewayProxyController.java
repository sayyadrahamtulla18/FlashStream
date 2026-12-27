package io.flashstream.gateway.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClient;

import java.util.Collections;

@RestController
public class GatewayProxyController {

    private final RestClient apiRestClient;
    private final RestClient workerRestClient;

    public GatewayProxyController(
            @Qualifier("apiRestClient") RestClient apiRestClient,
            @Qualifier("workerRestClient") RestClient workerRestClient) {
        this.apiRestClient = apiRestClient;
        this.workerRestClient = workerRestClient;
    }

    @RequestMapping("/api/**")
    public ResponseEntity<byte[]> proxyRequest(
            HttpServletRequest request,
            @RequestBody(required = false) byte[] body) {

        String uri = request.getRequestURI();
        RestClient targetClient = uri.startsWith("/api/v1/payments") ? workerRestClient : apiRestClient;

        String pathWithQuery = uri +
                (request.getQueryString() != null ? "?" + request.getQueryString() : "");

        RestClient.RequestBodySpec spec = targetClient
                .method(HttpMethod.valueOf(request.getMethod()))
                .uri(pathWithQuery)
                .headers(headers -> copyHeaders(request, headers));

        if (body != null && body.length > 0) {
            spec.body(body);
        }

        return spec.exchange((req, res) -> {
            HttpHeaders filtered = new HttpHeaders();
            res.getHeaders().forEach((key, values) -> {
                if (!"transfer-encoding".equalsIgnoreCase(key)
                        && !"connection".equalsIgnoreCase(key)
                        && !"content-length".equalsIgnoreCase(key)) {
                    filtered.addAll(key, values);
                }
            });
            byte[] responseBody = res.bodyTo(byte[].class);
            return ResponseEntity
                    .status(res.getStatusCode())
                    .headers(filtered)
                    .body(responseBody);
        });
    }

    private void copyHeaders(HttpServletRequest request, HttpHeaders target) {
        Collections.list(request.getHeaderNames()).forEach(name -> {
            if (!"host".equalsIgnoreCase(name) && !"content-length".equalsIgnoreCase(name)) {
                target.addAll(name, Collections.list(request.getHeaders(name)));
            }
        });
    }
}
