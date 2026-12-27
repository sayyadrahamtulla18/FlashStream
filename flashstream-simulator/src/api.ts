const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080';

export interface LiveSaleMetrics {
  flashSaleId: string;
  status: string;
  initialStock: number;
  availableStock: number;
  claimedUsers: number;
  queuedUsers: number;
  admittedUsers: number;
}

export async function fetchSaleMetrics(saleId: string): Promise<LiveSaleMetrics> {
  const res = await fetch(`${API_BASE}/api/v1/admin/flash-sales/${encodeURIComponent(saleId)}/metrics`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function seedSaleInventory(
  saleId: string,
  stock: number,
  price: string,
  durationSeconds: number
): Promise<{ ok: boolean; status: number; latencyMs: number; data: Record<string, unknown> }> {
  const start = performance.now();
  const url = `${API_BASE}/api/v1/admin/flash-sales/${encodeURIComponent(saleId)}/init?stock=${stock}&price=${encodeURIComponent(price)}&durationSeconds=${durationSeconds}`;
  const res = await fetch(url, { method: 'POST' });
  const latencyMs = Math.round((performance.now() - start) * 10) / 10;
  let data: Record<string, unknown> = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  return { ok: res.ok, status: res.status, latencyMs, data };
}

export async function joinQueueForUser(saleId: string, userId: string): Promise<string> {
  const res = await fetch(
    `${API_BASE}/api/v1/queue/${encodeURIComponent(saleId)}/join?userId=${encodeURIComponent(userId)}`,
    { method: 'POST', headers: { 'X-User-Id': userId } }
  );
  if (!res.ok) return '';
  const data = await res.json();
  return data.admissionToken || '';
}

export async function sendReserveRequest(
  saleId: string,
  productId: string,
  userId: string,
  admissionToken: string,
  idempotencyKey: string
): Promise<{ status: number; latencyMs: number; body: Record<string, unknown> }> {
  const start = performance.now();
  const res = await fetch(`${API_BASE}/api/v1/flash-sales/${encodeURIComponent(saleId)}/reserve`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Idempotency-Key': idempotencyKey,
      'X-Admission-Token': admissionToken,
      'X-User-Id': userId,
    },
    body: JSON.stringify({ productId, quantity: 1, userId }),
  });
  const latencyMs = Math.round((performance.now() - start) * 10) / 10;
  let body: Record<string, unknown> = {};
  try {
    body = await res.json();
  } catch {
    body = { status: res.status };
  }
  return { status: res.status, latencyMs, body };
}

export async function pollQueueForUser(
  saleId: string,
  userId: string
): Promise<{ status: number; latencyMs: number; body: Record<string, unknown> }> {
  const start = performance.now();
  const res = await fetch(
    `${API_BASE}/api/v1/queue/status?flashSaleId=${encodeURIComponent(saleId)}&userId=${encodeURIComponent(userId)}`,
    { headers: { 'X-User-Id': userId } }
  );
  const latencyMs = Math.round((performance.now() - start) * 10) / 10;
  let body: Record<string, unknown> = {};
  try {
    body = await res.json();
  } catch {
    body = {};
  }
  return { status: res.status, latencyMs, body };
}

export interface K6SummaryMetrics {
  httpReqs: number;
  httpReqFailedRate: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  thresholdsPassed: boolean;
}

export interface K6RunResult {
  runId: string;
  vus: number;
  durationSeconds: number;
  targetSaleId: string;
  status: 'RUNNING' | 'COMPLETED' | 'FAILED';
  exitCode: number | null;
  k6Missing: boolean;
  summary: K6SummaryMetrics | null;
  logTail: string[];
}

export async function startK6LoadTest(
  vus: number,
  durationSeconds: number,
  targetSaleId: string
): Promise<K6RunResult> {
  const res = await fetch(`${API_BASE}/api/v1/admin/load-test/k6`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ vus, durationSeconds, targetSaleId }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function getK6LoadTestStatus(runId: string): Promise<K6RunResult> {
  const res = await fetch(`${API_BASE}/api/v1/admin/load-test/k6/${encodeURIComponent(runId)}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
