export interface ProductCatalog {
  productId: string;
  name: string;
  description: string;
  price: number;
  flashSaleId: string;
  exists: boolean;
}

export interface QueueStatus {
  flashSaleId: string;
  userId: string;
  status: 'QUEUED' | 'ADMITTED' | 'NOT_IN_QUEUE';
  position: number;
  admissionToken: string | null;
}

export interface ReservationResponse {
  code: string;
  message: string;
  data: {
    reservationId: string;
    flashSaleId: string;
    expiresAt: string;
    paymentUrl: string;
    orderTrackingUrl: string;
  };
}

export interface OrderStatus {
  reservationId: string;
  status: 'PENDING_PAYMENT' | 'CONFIRMED' | 'EXPIRED' | 'CANCELLED';
  userId: string;
  totalAmount: number;
  timeRemainingSeconds: number;
}

export interface ApiError {
  status: number;
  message: string;
  retryAfterSeconds?: number;
}

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080';

async function parseError(res: Response): Promise<ApiError> {
  const retryHeader = res.headers.get('Retry-After');
  const retryAfterSeconds = retryHeader ? parseInt(retryHeader, 10) : undefined;
  let message = `Request failed (${res.status})`;
  try {
    const body = await res.json();
    message = body.error || body.message || message;
  } catch {
    // ignore non-json error body
  }
  return { status: res.status, message, retryAfterSeconds };
}

export async function fetchProduct(productId: string): Promise<ProductCatalog> {
  const res = await fetch(`${API_BASE}/api/v1/products/${encodeURIComponent(productId)}`);
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function fetchAvailableStock(saleId: string): Promise<{ availableStock: number; status: string }> {
  const res = await fetch(`${API_BASE}/api/v1/admin/flash-sales/${encodeURIComponent(saleId)}/metrics`);
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function joinWaitingRoom(saleId: string, userId: string): Promise<QueueStatus> {
  const res = await fetch(
    `${API_BASE}/api/v1/queue/${encodeURIComponent(saleId)}/join?userId=${encodeURIComponent(userId)}`,
    { method: 'POST', headers: { 'X-User-Id': userId } }
  );
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function pollQueueStatus(saleId: string, userId: string): Promise<QueueStatus> {
  const res = await fetch(
    `${API_BASE}/api/v1/queue/status?flashSaleId=${encodeURIComponent(saleId)}&userId=${encodeURIComponent(userId)}`,
    { headers: { 'X-User-Id': userId } }
  );
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function reserveStock(
  saleId: string,
  productId: string,
  userId: string,
  admissionToken: string,
  idempotencyKey: string
): Promise<ReservationResponse> {
  const res = await fetch(`${API_BASE}/api/v1/flash-sales/${encodeURIComponent(saleId)}/reserve`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Admission-Token': admissionToken,
      'X-Idempotency-Key': idempotencyKey,
      'X-User-Id': userId,
    },
    body: JSON.stringify({ productId, quantity: 1, userId }),
  });
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function fetchOrderStatus(reservationId: string): Promise<OrderStatus> {
  const res = await fetch(`${API_BASE}/api/v1/orders/${encodeURIComponent(reservationId)}`);
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function confirmPayment(reservationId: string): Promise<{ reservationId: string; status: string }> {
  const res = await fetch(`${API_BASE}/api/v1/payments/${encodeURIComponent(reservationId)}/confirm`, {
    method: 'POST',
  });
  if (!res.ok) throw await parseError(res);
  return res.json();
}
