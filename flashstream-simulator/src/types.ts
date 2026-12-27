export type PageId = 'overview' | 'campaigns' | 'load' | 'telemetry' | 'infra';

export type CampaignStatus = 'ACTIVE' | 'SCHEDULED' | 'COMPLETED';

export interface CampaignRecord {
  saleId: string;
  productId: string;
  status: CampaignStatus;
  initialStock: number;
  availableStock: number;
  activeHolds: number;
  confirmedOrders: number;
  unitPrice: string;
  ttlWindowSeconds: number;
  reservationTtlSeconds: number;
  batchAdmissionRate: number;
  idempotencyEnabled: boolean;
}

export interface TelemetryLog {
  id: string;
  time: string;
  timestampMs: number;
  status: number;
  method: string;
  endpoint: string;
  latencyMs: number;
  userId: string;
  traceId: string;
  idempotencyKey: string;
  tokenVerified: boolean;
  hops: {
    gatewayMs: number;
    redisLuaMs: number;
    kafkaMs: number;
  };
  responsePayload: Record<string, unknown>;
}

export interface BurstExecutionStats {
  requestsSent: number;
  success202: number;
  rateLimited429: number;
  shedded503: number;
  unauth401: number;
  latencies: number[];
  p50: number;
  p95: number;
  p99: number;
}

export interface SeriesPoint {
  label: string;
  timestampMs: number;
  available: number;
  holds: number;
  confirmed: number;
}

export type TimePreset = '5M' | '15M' | '1H' | '24H' | 'CUSTOM';

export interface TimeRangeConfig {
  preset: TimePreset;
  customStartMs: number;
  customEndMs: number;
  timeZone: string;
}

export interface SweepLogEntry {
  id: string;
  runTime: string;
  durationMs: number;
  status: 'SUCCESS' | 'NOOP';
  orphanedDetected: number;
  reclaimed: number;
  stockRestored: number;
}
