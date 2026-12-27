package io.flashstream.common.dto;

import java.math.BigDecimal;

public record ProductCatalogDto(
        String productId,
        String name,
        String description,
        BigDecimal price,
        String flashSaleId,
        boolean exists
) {
    public static ProductCatalogDto notFound(String productId) {
        return new ProductCatalogDto(productId, null, null, null, null, false);
    }
}
