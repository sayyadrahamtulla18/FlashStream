CREATE TABLE IF NOT EXISTS inventory (
    sale_id VARCHAR(64) PRIMARY KEY,
    product_id VARCHAR(64) NOT NULL,
    initial_allocation INT NOT NULL,
    stock_count INT NOT NULL,
    unit_price NUMERIC(12, 2) NOT NULL,
    status VARCHAR(32) NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orders (
    reservation_id VARCHAR(64) PRIMARY KEY,
    flash_sale_id VARCHAR(64) NOT NULL,
    product_id VARCHAR(64) NOT NULL,
    user_id VARCHAR(64) NOT NULL,
    quantity INT NOT NULL,
    total_amount NUMERIC(12, 2) NOT NULL,
    status VARCHAR(32) NOT NULL,
    idempotency_key VARCHAR(128) NOT NULL UNIQUE,
    reserved_at TIMESTAMPTZ NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_sale_status ON orders (flash_sale_id, status);
CREATE INDEX IF NOT EXISTS idx_orders_status_expires ON orders (status, expires_at);

INSERT INTO inventory (sale_id, product_id, initial_allocation, stock_count, unit_price, status)
VALUES ('FS-2026-L5', 'PRD-9902-X1', 10000, 10000, 299.99, 'ACTIVE')
ON CONFLICT (sale_id) DO NOTHING;

-- Post-test reconciliation proof query:
-- SELECT
--     (SELECT stock_count FROM inventory WHERE sale_id = 'FS-2026-L5') +
--     (SELECT COUNT(*) FROM orders WHERE flash_sale_id = 'FS-2026-L5' AND status IN ('CONFIRMED', 'PENDING_PAYMENT'))
--     AS total_reconciled_inventory;
