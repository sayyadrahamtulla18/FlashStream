import http from 'k6/http';
import { check, sleep } from 'k6';
import { uuidv4 } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js';

export const options = {
  stages: [
    { duration: '10s', target: 1000 },
    { duration: '20s', target: 5000 },
    { duration: '20s', target: 5000 },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<15', 'p(99)<30'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const SALE_ID = __ENV.SALE_ID || 'FS-2026-L5';
const PRODUCT_ID = __ENV.PRODUCT_ID || 'PRD-9902-X1';

export default function () {
  const userId = `USR-${__VU}-${__ITER}`;

  // 1. Join Virtual Waiting Room
  const joinRes = http.post(`${BASE_URL}/api/v1/queue/${SALE_ID}/join?userId=${userId}`);
  if (joinRes.status !== 200) {
    sleep(0.1);
    return;
  }

  let admissionToken = joinRes.json('admissionToken');
  if (!admissionToken) {
    const statusRes = http.get(`${BASE_URL}/api/v1/queue/status?flashSaleId=${SALE_ID}&userId=${userId}`);
    if (statusRes.status === 200) {
      admissionToken = statusRes.json('admissionToken');
    }
  }

  if (!admissionToken) {
    sleep(0.2);
    return;
  }

  // 2. Attempt Atomic Stock Reservation
  const payload = JSON.stringify({
    productId: PRODUCT_ID,
    quantity: 1,
    userId: userId,
  });

  const params = {
    headers: {
      'Content-Type': 'application/json',
      'X-Idempotency-Key': uuidv4(),
      'X-Admission-Token': admissionToken,
      'X-User-Id': userId,
    },
  };

  const reserveRes = http.post(`${BASE_URL}/api/v1/flash-sales/${SALE_ID}/reserve`, payload, params);
  check(reserveRes, {
    'reservation accepted or cleanly rejected (410/409)': (r) =>
      r.status === 202 || r.status === 410 || r.status === 409,
  });
}
