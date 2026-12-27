import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Cpu,
  Lock,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  Users,
  Zap,
} from 'lucide-react';
import {
  ApiError,
  confirmPayment,
  fetchAvailableStock,
  fetchOrderStatus,
  fetchProduct,
  joinWaitingRoom,
  pollQueueStatus,
  ProductCatalog,
  reserveStock,
} from './api';

type PageStage = 'LANDING' | 'WAITING_ROOM' | 'CHECKOUT_HOLD' | 'CONFIRMED' | 'TERMINAL_ERROR';
type GalleryAngle = 'FRONT' | 'TOP_IO' | 'CORE';

const GALLERY_VIEWS: { id: GalleryAngle; label: string; subtitle: string }[] = [
  { id: 'FRONT', label: 'Studio Front', subtitle: 'Anodized Aluminum Chassis · Matte Obsidian' },
  { id: 'TOP_IO', label: 'Thermal & I/O', subtitle: 'Vapor-Chamber Exhaust · Dual USB4' },
  { id: 'CORE', label: 'Silicon Core', subtitle: 'Custom 4nm Neural Compute SoC · 24GB LPDDR5X' },
];

const WAITING_TIPS = [
  'Keep this tab active — your signed JWT admission token is delivered automatically.',
  'Each reservation locks 1 unit in Redis for 300 seconds with zero oversell guarantee.',
  'Multiple tabs for the same account share your single queue position.',
];

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  const [saleId] = useState('FS-2026-LS');
  const [productId] = useState('PRD-9902-X1');
  const [userId, setUserId] = useState('USR-44992');

  const [dark, setDark] = useState<boolean>(() => {
    const saved = localStorage.getItem('flashstream_theme');
    return saved ? saved === 'dark' : true;
  });

  const [product, setProduct] = useState<ProductCatalog | null>(null);
  const [availableStock, setAvailableStock] = useState<number>(98);
  const [initialStock, setInitialStock] = useState<number>(100);
  const [dropEndSeconds, setDropEndSeconds] = useState<number>(2742);

  const [stage, setStage] = useState<PageStage>('LANDING');
  const [galleryAngle, setGalleryAngle] = useState<GalleryAngle>('FRONT');

  // Waiting room state
  const [queuePosition, setQueuePosition] = useState<number>(42);
  const [queueTotal] = useState<number>(240);
  const [batchFeed, setBatchFeed] = useState<string[]>([
    'Batch #14 admitted (500 slots) · Redis ZSET head cleared',
    'Token-bucket admission steady at 500 users/sec',
  ]);
  const [tipIndex, setTipIndex] = useState(0);

  // Active hold & checkout state
  const [admissionToken, setAdmissionToken] = useState<string | null>(null);
  const [reservationId, setReservationId] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [ttlSeconds, setTtlSeconds] = useState<number>(300);
  const [copied, setCopied] = useState(false);

  // Edge/Error recovery state
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'warn' | 'err' | 'ok'; text: string } | null>(null);
  const [retryCooldown, setRetryCooldown] = useState<number>(0);
  const [terminalReason, setTerminalReason] = useState<'EXPIRED' | 'SOLD_OUT' | 'CLAIMED'>('SOLD_OUT');

  const idempotencyKeyRef = useRef<string>(crypto.randomUUID());

  // Sync theme to <html> and localStorage
  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.classList.add('dark');
      localStorage.setItem('flashstream_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('flashstream_theme', 'light');
    }
  }, [dark]);

  // Drop-end header countdown
  useEffect(() => {
    const t = setInterval(() => setDropEndSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, []);

  // Load product + live stock metrics
  useEffect(() => {
    let active = true;
    fetchProduct(productId)
      .then((p) => {
        if (active) setProduct(p);
      })
      .catch(() => {
        if (active) {
          setProduct({
            productId,
            name: 'FlashStream Limited Edition Console',
            description:
              'Precision-milled flagship hardware drop with custom 4nm silicon, vapor-chamber cooling, and serialized collector chassis.',
            price: 299.99,
            flashSaleId: saleId,
            exists: true,
          });
        }
      });

    const syncStock = () => {
      fetchAvailableStock(saleId)
        .then((m: { availableStock?: number; initialStock?: number }) => {
          if (!active) return;
          if (typeof m.availableStock === 'number' && (m.initialStock ?? 0) > 0) {
            setAvailableStock(m.availableStock);
            setInitialStock(m.initialStock ?? 100);
          }
        })
        .catch(() => {});
    };
    syncStock();
    const interval = setInterval(syncStock, 3000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [productId, saleId]);

  // Poll Virtual Waiting Room
  useEffect(() => {
    if (stage !== 'WAITING_ROOM') return;
    const tipTimer = setInterval(() => setTipIndex((i) => (i + 1) % WAITING_TIPS.length), 4500);
    const pollTimer = setInterval(async () => {
      try {
        const res = await pollQueueStatus(saleId, userId);
        if (res.status === 'ADMITTED' && res.admissionToken) {
          setAdmissionToken(res.admissionToken);
          setQueuePosition(0);
          setStage('CHECKOUT_HOLD');
          setBanner({ kind: 'ok', text: 'Access granted! Lock your inventory unit to start the 300s hold.' });
        } else if (res.position > 0) {
          setQueuePosition(res.position);
          setBatchFeed((prev) => [
            `Queue sync: Position #${res.position} · ${new Date().toLocaleTimeString()}`,
            ...prev.slice(0, 3),
          ]);
        }
      } catch (err) {
        handleApiError(err as ApiError);
      }
    }, 1500);
    return () => {
      clearInterval(tipTimer);
      clearInterval(pollTimer);
    };
  }, [stage, saleId, userId]);

  // 300s Reservation Hold Timer
  useEffect(() => {
    if (stage !== 'CHECKOUT_HOLD' || !reservationId) return;
    const timer = setInterval(() => {
      setTtlSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setTerminalReason('EXPIRED');
          setStage('TERMINAL_ERROR');
          setBanner({
            kind: 'err',
            text: '300-second hold expired. Unpaid stock has been reclaimed by the Redis compensation worker.',
          });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [stage, reservationId]);

  // Retry-After cooldown
  useEffect(() => {
    if (retryCooldown <= 0) return;
    const t = setInterval(() => setRetryCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [retryCooldown]);

  function handleApiError(err: ApiError) {
    if (err.status === 503) {
      const wait = err.retryAfterSeconds || 5;
      setRetryCooldown(wait);
      setBanner({
        kind: 'warn',
        text: `Edge load-shedding active (503 Service Unavailable). Retry-After: ${wait}s.`,
      });
      return;
    }
    if (err.status === 429) {
      const wait = err.retryAfterSeconds || 2;
      setRetryCooldown(wait);
      setBanner({
        kind: 'warn',
        text: `Rate limit exceeded (429 Too Many Requests). Cooling down for ${wait}s.`,
      });
      return;
    }
    if (err.status === 401) {
      setAdmissionToken(null);
      setStage('LANDING');
      setBanner({
        kind: 'err',
        text: 'Admission token invalid or expired (401). Please rejoin the drop queue.',
      });
      return;
    }
    if (err.status === 409) {
      setTerminalReason('CLAIMED');
      setStage('TERMINAL_ERROR');
      setBanner({ kind: 'err', text: 'Purchase allocation limit reached (409): 1 unit max per user.' });
      return;
    }
    if (err.status === 410) {
      setTerminalReason('SOLD_OUT');
      setStage('TERMINAL_ERROR');
      setBanner({ kind: 'err', text: 'Drop inventory exhausted (410 Gone).' });
      return;
    }
    setBanner({ kind: 'err', text: err.message || 'Unable to reach FlashStream Gateway (:8080).' });
  }

  async function onJoinDropQueue() {
    setBusy(true);
    setBanner(null);
    try {
      const res = await joinWaitingRoom(saleId, userId);
      if (res.status === 'ADMITTED' && res.admissionToken) {
        setAdmissionToken(res.admissionToken);
        setQueuePosition(0);
        setStage('CHECKOUT_HOLD');
        setBanner({ kind: 'ok', text: 'Admitted immediately! Lock your unit below.' });
      } else {
        setQueuePosition(res.position > 0 ? res.position : 42);
        setStage('WAITING_ROOM');
      }
    } catch (err) {
      handleApiError(err as ApiError);
    } finally {
      setBusy(false);
    }
  }

  async function onLockInventory() {
    if (!admissionToken) return;
    setBusy(true);
    setBanner(null);
    try {
      const res = await reserveStock(saleId, productId, userId, admissionToken, idempotencyKeyRef.current);
      setReservationId(res.data.reservationId);
      setTtlSeconds(300);
      setBanner({
        kind: 'ok',
        text: `Inventory locked (${res.data.reservationId}). Complete payment before timer expires.`,
      });
    } catch (err) {
      handleApiError(err as ApiError);
    } finally {
      setBusy(false);
    }
  }

  async function onConfirmAndPay() {
    if (!reservationId) return;
    setBusy(true);
    setBanner(null);
    try {
      await confirmPayment(reservationId);
      const suffix = reservationId.replace('RSV-', '');
      setOrderId(`ORD-${suffix}`);
      setStage('CONFIRMED');
    } catch (err) {
      handleApiError(err as ApiError);
    } finally {
      setBusy(false);
    }
  }

  async function onSyncTtl() {
    if (!reservationId) return;
    try {
      const s = await fetchOrderStatus(reservationId);
      setTtlSeconds(s.timeRemainingSeconds);
      if (s.status === 'EXPIRED') {
        setTerminalReason('EXPIRED');
        setStage('TERMINAL_ERROR');
      } else if (s.status === 'CONFIRMED') {
        setOrderId(`ORD-${reservationId.replace('RSV-', '')}`);
        setStage('CONFIRMED');
      }
    } catch (err) {
      handleApiError(err as ApiError);
    }
  }

  function onCopyReservation() {
    if (!reservationId) return;
    navigator.clipboard.writeText(reservationId);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function onReturnToDrops() {
    idempotencyKeyRef.current = crypto.randomUUID();
    setAdmissionToken(null);
    setReservationId(null);
    setOrderId(null);
    setTtlSeconds(300);
    setBanner(null);
    setStage('LANDING');
  }

  const stockPct = initialStock > 0 ? Math.max(0, Math.min(100, Math.round((availableStock / initialStock) * 100))) : 0;
  const holdPct = Math.max(0, Math.min(100, Math.round((ttlSeconds / 300) * 100)));
  const estWaitSec = Math.max(12, Math.round(queuePosition * 1.75));
  const queueProgressPct = Math.max(8, Math.min(96, Math.round(((queueTotal - queuePosition) / queueTotal) * 100)));

  const timerColorClass =
    ttlSeconds <= 15
      ? 'text-red-500 animate-pulse'
      : ttlSeconds <= 60
        ? 'text-amber-500'
        : 'text-orange-500';

  const activeGallery = GALLERY_VIEWS.find((g) => g.id === galleryAngle)!;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#090D16]/90 backdrop-blur-md">
        <div className="w-full px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-orange-500">
              <Zap className="w-5 h-5" />
            </div>
            <span className="font-bold tracking-tight text-lg">FlashStream</span>
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/25">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
              {saleId} • LIVE
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              <Clock className="w-3.5 h-3.5" />
              <span>Ends {formatCountdown(dropEndSeconds)}</span>
            </div>

            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label="Toggle Light/Dark theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {dark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
            </button>

            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>{userId}</span>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full px-4 sm:px-6 lg:px-10 py-6 sm:py-8 flex flex-col">
        {banner && (
          <div
            role="alert"
            className={`mb-6 flex items-center gap-2.5 px-4 py-3 rounded-xl border text-sm font-medium ${
              banner.kind === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                : banner.kind === 'warn'
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300'
                  : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
            }`}
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{banner.text}</span>
          </div>
        )}

        {/* PAGE 1: DROP LANDING & CATALOG */}
        {stage === 'LANDING' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left 58% (~7 cols) */}
            <div className="lg:col-span-7 space-y-6">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden shadow-sm">
                <div className="p-8 bg-gradient-to-br from-slate-100 to-slate-200/70 dark:from-slate-900 dark:to-[#0B101B] flex flex-col items-center justify-center min-h-[320px] relative">
                  <div className="absolute top-4 left-4 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-xs font-mono">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Zero-Oversell Verified</span>
                  </div>

                  {/* Hardware Visual */}
                  <div className="w-52 h-36 rounded-2xl bg-slate-900 dark:bg-slate-950 border-2 border-orange-500/50 shadow-xl flex flex-col items-center justify-center gap-2">
                    <Cpu className="w-10 h-10 text-orange-500" />
                    <span className="font-mono text-xs text-slate-300 tracking-wider">{galleryAngle} VIEW</span>
                  </div>
                  <p className="mt-4 text-xs text-slate-600 dark:text-slate-400 font-medium">{activeGallery.subtitle}</p>
                </div>

                {/* Gallery Switcher */}
                <div className="grid grid-cols-3 border-t border-slate-200 dark:border-slate-800 divide-x divide-slate-200 dark:divide-slate-800">
                  {GALLERY_VIEWS.map((view) => (
                    <button
                      key={view.id}
                      type="button"
                      onClick={() => setGalleryAngle(view.id)}
                      className={`py-3 px-2 text-xs font-semibold transition-colors ${
                        galleryAngle === view.id
                          ? 'bg-orange-500/10 text-orange-600 dark:text-orange-400'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      {view.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Stock Progress & Specs */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-5 shadow-sm">
                <div>
                  <div className="flex items-center justify-between text-sm mb-2">
                    <span className="font-semibold">Live Drop Allocation</span>
                    <span className="font-mono tabular-nums font-bold text-orange-600 dark:text-orange-400">
                      {availableStock} / {initialStock} remaining ({stockPct}%)
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-orange-500 to-red-500 transition-all duration-300"
                      style={{ width: `${stockPct}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800 text-sm">
                  <div>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">Processor</span>
                    <strong className="font-semibold">4nm Neural SoC</strong>
                  </div>
                  <div>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">Memory</span>
                    <strong className="font-semibold">24GB LPDDR5X</strong>
                  </div>
                  <div>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">Allocation</span>
                    <strong className="font-semibold">1 Unit / Account</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Right 42% (~5 cols) Sticky Checkout Panel */}
            <div className="lg:col-span-5 lg:sticky lg:top-24 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 sm:p-7 space-y-5 shadow-sm">
              <div className="space-y-2">
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400">SKU {product?.productId ?? productId}</span>
                <h1 className="text-2xl font-bold tracking-tight">
                  {product?.name ?? 'FlashStream Limited Edition Console'}
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {product?.description}
                </p>
              </div>

              <div className="flex items-baseline justify-between py-3 border-y border-slate-200 dark:border-slate-800">
                <span className="text-3xl font-bold font-mono tabular-nums">
                  ${(product?.price ?? 299.99).toFixed(2)}
                </span>
                <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  In Stock · Atomic Hold Ready
                </span>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Customer Account ID</span>
                <input
                  type="text"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090D16] font-mono text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </label>

              <button
                type="button"
                onClick={onJoinDropQueue}
                disabled={busy || retryCooldown > 0}
                className="w-full py-3.5 px-5 rounded-xl font-bold text-white bg-orange-600 hover:bg-orange-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                <Users className="w-4 h-4" />
                <span>{retryCooldown > 0 ? `Retry in ${retryCooldown}s` : busy ? 'Entering Queue…' : 'Join Drop Queue'}</span>
              </button>

              <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
                Protected by Redis ZSET Virtual Waiting Room &amp; Lua Atomic Inventory
              </p>
            </div>
          </div>
        )}

        {/* PAGE 2: VIRTUAL WAITING ROOM */}
        {stage === 'WAITING_ROOM' && (
          <div className="w-full max-w-3xl mx-auto my-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 sm:p-8 space-y-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <RefreshCw className="w-5 h-5 text-orange-500 animate-spin" />
                <h2 className="text-xl font-bold">Virtual Waiting Room</h2>
              </div>
              <span className="px-2.5 py-1 rounded-full text-xs font-mono font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400">
                POLLING LIVE
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800">
              <div>
                <span className="block text-xs text-slate-500 dark:text-slate-400">Queue Position</span>
                <strong className="text-2xl font-mono tabular-nums font-bold">
                  #{queuePosition} <span className="text-sm font-normal text-slate-500">of {queueTotal}</span>
                </strong>
              </div>
              <div>
                <span className="block text-xs text-slate-500 dark:text-slate-400">Estimated Wait</span>
                <strong className="text-2xl font-mono tabular-nums font-bold text-orange-500">
                  {formatCountdown(estWaitSec)}
                </strong>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Admission Progress</span>
                <span className="font-mono tabular-nums">{queueProgressPct}%</span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-orange-500 transition-all duration-500"
                  style={{ width: `${queueProgressPct}%` }}
                />
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Live Batch Feed
              </span>
              <div className="rounded-xl bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 p-3 space-y-1.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                {batchFeed.map((line, idx) => (
                  <div key={idx} className="truncate">• {line}</div>
                ))}
              </div>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3">
              Tip: {WAITING_TIPS[tipIndex]}
            </p>
          </div>
        )}

        {/* PAGE 3: ACTIVE HOLD & 300S CHECKOUT */}
        {stage === 'CHECKOUT_HOLD' && (
          <div className="w-full max-w-3xl mx-auto my-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 sm:p-8 space-y-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">Priority Checkout Hold</h2>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                <Lock className="w-3.5 h-3.5" />
                Access Granted
              </span>
            </div>

            {!reservationId ? (
              <div className="space-y-4">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Your signed <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">X-Admission-Token</code> is locked in memory. Claim your 300-second inventory hold now.
                </p>
                <button
                  type="button"
                  onClick={onLockInventory}
                  disabled={busy || retryCooldown > 0}
                  className="w-full py-3.5 px-5 rounded-xl font-bold text-white bg-orange-600 hover:bg-orange-500 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {retryCooldown > 0 ? `Retry in ${retryCooldown}s` : busy ? 'Executing Atomic Lua Reserve…' : 'Lock 1 Unit (Start 300s Hold)'}
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="p-5 rounded-xl bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Hold Expires In</span>
                    <strong className={`text-3xl font-mono tabular-nums font-bold ${timerColorClass}`}>
                      {formatCountdown(ttlSeconds)}
                    </strong>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-1000 ${ttlSeconds <= 15 ? 'bg-red-500' : 'bg-orange-500'}`}
                      style={{ width: `${holdPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Reservation ID</span>
                    <button
                      type="button"
                      onClick={onCopyReservation}
                      className="inline-flex items-center gap-1.5 font-mono font-semibold hover:text-orange-500 transition-colors cursor-pointer"
                    >
                      <span>{reservationId}</span>
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={onConfirmAndPay}
                    disabled={busy}
                    className="flex-1 py-3.5 px-5 rounded-xl font-bold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {busy ? 'Finalizing Order…' : `Confirm & Pay $${(product?.price ?? 299.99).toFixed(2)}`}
                  </button>
                  <button
                    type="button"
                    onClick={onSyncTtl}
                    className="px-4 py-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Sync TTL
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* PAGE 4: ORDER CONFIRMED RECEIPT */}
        {stage === 'CONFIRMED' && (
          <div className="w-full max-w-3xl mx-auto my-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 sm:p-8 space-y-6 shadow-sm text-center">
            <div className="w-16 h-16 mx-auto rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center animate-check-pop">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div className="space-y-1">
              <h2 className="text-2xl font-bold tracking-tight">ORDER CONFIRMED</h2>
              <p className="font-mono text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                {orderId ?? 'ORD-88431-98B'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                Persisted asynchronously via Kafka → PostgreSQL · Redis TTL key committed
              </p>
            </div>

            <div className="text-left rounded-xl bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Item</span>
                <span className="font-semibold">{product?.name ?? 'FlashStream Limited Edition Console'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Account</span>
                <span className="font-mono">{userId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Delivery</span>
                <span>Express Priority · Ships within 24h</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800 font-bold">
                <span>Total Paid</span>
                <span className="font-mono tabular-nums">${(product?.price ?? 299.99).toFixed(2)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onReturnToDrops}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Return to Drops</span>
            </button>
          </div>
        )}

        {/* TERMINAL ERROR / EXPIRED / SOLD OUT */}
        {stage === 'TERMINAL_ERROR' && (
          <div className="w-full max-w-2xl mx-auto my-auto rounded-2xl border border-red-500/30 bg-white dark:bg-[#111827] p-6 sm:p-8 space-y-4 text-center shadow-sm">
            <AlertTriangle className="w-10 h-10 text-red-500 mx-auto" />
            <h2 className="text-xl font-bold">
              {terminalReason === 'EXPIRED'
                ? 'Reservation Hold Expired'
                : terminalReason === 'CLAIMED'
                  ? 'Allocation Already Claimed'
                  : 'Drop Sold Out'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {terminalReason === 'EXPIRED'
                ? 'Your 300-second window elapsed before payment confirmation. Stock has been restored to the pool.'
                : terminalReason === 'CLAIMED'
                  ? 'This account has already claimed its 1-unit limit for this drop.'
                  : 'All inventory for this flash sale has been reserved.'}
            </p>
            <button
              type="button"
              onClick={onReturnToDrops}
              className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold text-sm cursor-pointer"
            >
              Return to Drops
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
