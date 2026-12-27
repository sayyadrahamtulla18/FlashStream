import { useEffect, useState } from 'react';
import {
  Activity,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Database,
  Flame,
  Globe,
  LayoutDashboard,
  Menu,
  Moon,
  RefreshCw,
  Server,
  Sun,
  X,
} from 'lucide-react';
import {
  fetchSaleMetrics,
  joinQueueForUser,
  pollQueueForUser,
  seedSaleInventory,
  sendReserveRequest,
} from './api';
import { CampaignsPage } from './pages/CampaignsPage';
import { InfraHealthPage } from './pages/InfraHealthPage';
import { LoadSimulatorPage } from './pages/LoadSimulatorPage';
import { OverviewPage } from './pages/OverviewPage';
import { TelemetryPage } from './pages/TelemetryPage';
import {
  BurstExecutionStats,
  CampaignRecord,
  PageId,
  SeriesPoint,
  SweepLogEntry,
  TelemetryLog,
  TimePreset,
  TimeRangeConfig,
} from './types';

const NAV_ITEMS: { id: PageId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'campaigns', label: 'Campaigns', icon: Database },
  { id: 'load', label: 'Load Simulator', icon: Flame },
  { id: 'telemetry', label: 'Telemetry', icon: Activity },
  { id: 'infra', label: 'Infra Health', icon: Server },
];

function formatMsTime(date: Date): string {
  const base = date.toTimeString().slice(0, 8);
  const ms = String(date.getMilliseconds()).padStart(3, '0');
  return `${base}.${ms}`;
}

export default function App() {
  const [dark, setDark] = useState<boolean>(() => {
    const saved = localStorage.getItem('flashstream_sim_theme');
    return saved ? saved === 'dark' : true;
  });

  const [page, setPage] = useState<PageId>(() => {
    const p = new URLSearchParams(window.location.search).get('page');
    if (p === 'campaigns' || p === 'load' || p === 'telemetry' || p === 'infra' || p === 'overview') {
      return p;
    }
    return 'overview';
  });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [activeSaleId, setActiveSaleId] = useState('FS-2026-LS');
  const [gatewayUp, setGatewayUp] = useState<boolean | null>(null);
  const [autoPoll, setAutoPoll] = useState(true);

  const [campaigns, setCampaigns] = useState<CampaignRecord[]>([
    {
      saleId: 'FS-2026-LS',
      productId: 'PRD-9902-X1',
      status: 'ACTIVE',
      initialStock: 100,
      availableStock: 98,
      activeHolds: 2,
      confirmedOrders: 0,
      unitPrice: '299.99',
      ttlWindowSeconds: 3600,
      reservationTtlSeconds: 300,
      batchAdmissionRate: 500,
      idempotencyEnabled: true,
    },
    {
      saleId: 'FS-2026-VIP',
      productId: 'PRD-9902-X1',
      status: 'SCHEDULED',
      initialStock: 500,
      availableStock: 500,
      activeHolds: 0,
      confirmedOrders: 0,
      unitPrice: '299.99',
      ttlWindowSeconds: 7200,
      reservationTtlSeconds: 300,
      batchAdmissionRate: 1000,
      idempotencyEnabled: true,
    },
    {
      saleId: 'FS-2025-Q4',
      productId: 'PRD-8801-P0',
      status: 'COMPLETED',
      initialStock: 1000,
      availableStock: 0,
      activeHolds: 0,
      confirmedOrders: 1000,
      unitPrice: '249.99',
      ttlWindowSeconds: 3600,
      reservationTtlSeconds: 300,
      batchAdmissionRate: 500,
      idempotencyEnabled: true,
    },
  ]);

  const [queuedUsers, setQueuedUsers] = useState(0);
  const [admittedUsers, setAdmittedUsers] = useState(0);
  const [p95Latency, setP95Latency] = useState(0);
  const [errorRate, setErrorRate] = useState(0);

  const [timeRange, setTimeRange] = useState<TimeRangeConfig>(() => {
    const now = Date.now();
    return {
      preset: '15M',
      customStartMs: now - 900_000,
      customEndMs: now,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    };
  });
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [draftStart, setDraftStart] = useState('');
  const [draftEnd, setDraftEnd] = useState('');

  const [series, setSeries] = useState<SeriesPoint[]>([]);

  const [logs, setLogs] = useState<TelemetryLog[]>([]);
  const [streamPaused, setStreamPaused] = useState(false);
  const [burstRunning, setBurstRunning] = useState(false);
  const [burstStats, setBurstStats] = useState<BurstExecutionStats | null>(null);
  const [tokenBucketDrops, setTokenBucketDrops] = useState(0);

  const [sweepLogs] = useState<SweepLogEntry[]>([
    {
      id: 'sw-1',
      runTime: formatMsTime(new Date()),
      durationMs: 4,
      status: 'NOOP',
      orphanedDetected: 0,
      reclaimed: 0,
      stockRestored: 0,
    },
  ]);

  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.classList.add('dark');
      localStorage.setItem('flashstream_sim_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('flashstream_sim_theme', 'light');
    }
  }, [dark]);

  function appendLog(entry: Omit<TelemetryLog, 'id' | 'time' | 'timestampMs'>) {
    if (streamPaused) return;
    const now = new Date();
    setLogs((prev) =>
      [
        {
          id: crypto.randomUUID(),
          time: formatMsTime(now),
          timestampMs: now.getTime(),
          ...entry,
        },
        ...prev,
      ].slice(0, 200)
    );
  }

  async function refreshAll() {
    try {
      const m = await fetchSaleMetrics(activeSaleId);
      setGatewayUp(true);
      setQueuedUsers(m.queuedUsers);
      setAdmittedUsers(m.admittedUsers);
      if (m.initialStock > 0) {
        setCampaigns((prev) =>
          prev.map((c) =>
            c.saleId === activeSaleId
              ? {
                  ...c,
                  status: m.status === 'ACTIVE' ? 'ACTIVE' : c.status,
                  initialStock: m.initialStock,
                  availableStock: m.availableStock,
                  activeHolds: m.claimedUsers,
                }
              : c
          )
        );
        setSeries((prev) => [
          ...prev.slice(-59),
          {
            label: new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
              timeZone: timeRange.timeZone,
            }),
            timestampMs: Date.now(),
            available: m.availableStock,
            holds: m.claimedUsers,
            confirmed: 0,
          },
        ]);
      }
    } catch {
      setGatewayUp(false);
    }
  }

  useEffect(() => {
    refreshAll();
    if (!autoPoll) return;
    const t = setInterval(refreshAll, 2000);
    return () => clearInterval(t);
  }, [activeSaleId, autoPoll]);

  async function handleSeedCampaign(updated: CampaignRecord) {
    setCampaigns((prev) => prev.map((c) => (c.saleId === updated.saleId ? updated : c)));
    setActiveSaleId(updated.saleId);
    try {
      const res = await seedSaleInventory(
        updated.saleId,
        updated.initialStock,
        updated.unitPrice,
        updated.ttlWindowSeconds
      );
      appendLog({
        status: res.status,
        method: 'POST',
        endpoint: `/api/v1/admin/flash-sales/${updated.saleId}/init`,
        latencyMs: res.latencyMs,
        userId: 'SRE-ADMIN',
        traceId: `tr-${crypto.randomUUID().slice(0, 8)}`,
        idempotencyKey: 'N/A',
        tokenVerified: true,
        hops: { gatewayMs: 1.2, redisLuaMs: res.latencyMs, kafkaMs: 0 },
        responsePayload: res.data,
      });
    } catch {
      appendLog({
        status: 503,
        method: 'POST',
        endpoint: `/api/v1/admin/flash-sales/${updated.saleId}/init`,
        latencyMs: 0,
        userId: 'SRE-ADMIN',
        traceId: `tr-${crypto.randomUUID().slice(0, 8)}`,
        idempotencyKey: 'N/A',
        tokenVerified: true,
        hops: { gatewayMs: 0, redisLuaMs: 0, kafkaMs: 0 },
        responsePayload: { error: 'Gateway :8080 unreachable' },
      });
    }
    await refreshAll();
  }

  function handleFlushCampaign(saleId: string) {
    setCampaigns((prev) =>
      prev.map((c) =>
        c.saleId === saleId
          ? { ...c, availableStock: c.initialStock, activeHolds: 0, confirmedOrders: 0 }
          : c
      )
    );
    appendLog({
      status: 200,
      method: 'DELETE',
      endpoint: `/api/v1/admin/flash-sales/${saleId}/cache`,
      latencyMs: 2.1,
      userId: 'SRE-ADMIN',
      traceId: `tr-${crypto.randomUUID().slice(0, 8)}`,
      idempotencyKey: 'N/A',
      tokenVerified: true,
      hops: { gatewayMs: 0.8, redisLuaMs: 1.3, kafkaMs: 0 },
      responsePayload: { flushed: true, saleId },
    });
  }

  async function handleFireBurst(opts: {
    saleId: string;
    vus: number;
    reservePct: number;
    queuePct: number;
    payPct: number;
    includeInvalidJwt: boolean;
  }) {
    setBurstRunning(true);
    let s202 = 0;
    let s429 = 0;
    let s503 = 0;
    let s401 = 0;
    let errors = 0;
    const latencies: number[] = [];

    const tasks = Array.from({ length: opts.vus }, async (_, i) => {
      const uid = `VU-${Date.now()}-${i}`;
      const idemKey = crypto.randomUUID();
      const roll = (i * 17) % 100;

      if (roll >= opts.reservePct && roll < opts.reservePct + opts.queuePct) {
        try {
          const r = await pollQueueForUser(opts.saleId, uid);
          latencies.push(r.latencyMs);
          if (r.status === 429) s429++;
          if (r.status === 503) s503++;
          if (i < 30 || r.status >= 400) {
            appendLog({
              status: r.status,
              method: 'GET',
              endpoint: `/api/v1/queue/status`,
              latencyMs: r.latencyMs,
              userId: uid,
              traceId: `tr-${crypto.randomUUID().slice(0, 8)}`,
              idempotencyKey: idemKey,
              tokenVerified: true,
              hops: { gatewayMs: 1.1, redisLuaMs: Math.max(0.5, r.latencyMs - 1.1), kafkaMs: 0 },
              responsePayload: r.body,
            });
          }
        } catch {
          errors++;
        }
        return;
      }

      const forceInvalidJwt = opts.includeInvalidJwt && i % 5 === 0;
      const token = forceInvalidJwt ? 'invalid.jwt.token' : await joinQueueForUser(opts.saleId, uid).catch(() => '');

      try {
        const r = await sendReserveRequest(opts.saleId, 'PRD-9902-X1', uid, token, idemKey);
        latencies.push(r.latencyMs);
        if (r.status === 202) s202++;
        else if (r.status === 429) s429++;
        else if (r.status === 503) s503++;
        else if (r.status === 401) s401++;

        if (r.status >= 500) errors++;
        if (i < 30 || r.status >= 400) {
          appendLog({
            status: r.status,
            method: 'POST',
            endpoint: `/api/v1/flash-sales/${opts.saleId}/reserve`,
            latencyMs: r.latencyMs,
            userId: uid,
            traceId: `tr-${crypto.randomUUID().slice(0, 8)}`,
            idempotencyKey: idemKey,
            tokenVerified: !forceInvalidJwt && r.status !== 401,
            hops: {
              gatewayMs: Number((r.latencyMs * 0.2).toFixed(1)),
              redisLuaMs: Number((r.latencyMs * 0.55).toFixed(1)),
              kafkaMs: r.status === 202 ? Number((r.latencyMs * 0.25).toFixed(1)) : 0,
            },
            responsePayload: r.body,
          });
        }
      } catch {
        errors++;
      }
    });

    await Promise.all(tasks);
    latencies.sort((a, b) => a - b);
    const pct = (p: number) => latencies[Math.max(0, Math.floor(latencies.length * p) - 1)] ?? 0;
    const computedP95 = pct(0.95);

    setP95Latency(computedP95);
    setErrorRate(Number(((errors / opts.vus) * 100).toFixed(2)));
    setTokenBucketDrops((d) => d + s429);
    setBurstStats({
      requestsSent: opts.vus,
      success202: s202,
      rateLimited429: s429,
      shedded503: s503,
      unauth401: s401,
      latencies,
      p50: pct(0.5),
      p95: computedP95,
      p99: pct(0.99),
    });
    setBurstRunning(false);
    await refreshAll();
  }

  const activeCampaign = campaigns.find((c) => c.saleId === activeSaleId) ?? campaigns[0];

  const renderSidebarContent = (collapsed: boolean) => (
    <div className="flex flex-col h-full justify-between p-3">
      <div className="space-y-1.5">
        <div className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between px-2'} py-2`}>
          {!collapsed && (
            <span className="font-mono text-xs font-bold tracking-wider text-[#64748B] dark:text-[#9CA3AF]">
              NAVIGATION
            </span>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:inline-flex p-1.5 rounded-md border border-[#E2E8F0] dark:border-[#1F2937] hover:bg-slate-100 dark:hover:bg-slate-800 text-[#64748B] dark:text-[#9CA3AF] cursor-pointer"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = page === item.id;
          return (
            <button
              key={item.id}
              type="button"
              title={collapsed ? item.label : undefined}
              onClick={() => {
                setPage(item.id);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center ${
                collapsed ? 'justify-center px-2' : 'gap-3 px-4'
              } py-3 rounded-md text-base font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#64748B] dark:text-[#9CA3AF] hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-[#0F172A] dark:hover:text-[#F9FAFB]'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              {!collapsed && <span>{item.label}</span>}
            </button>
          );
        })}
      </div>

      {!collapsed && (
        <div className="p-3.5 rounded-md bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-mono text-xs space-y-1">
          <div className="text-[#64748B] dark:text-[#9CA3AF]">Active Drop</div>
          <div className="font-bold">{activeSaleId}</div>
          <div className="text-[#059669] dark:text-[#10B981]">Java 25 Virtual Threads</div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex">
      {/* Desktop Sticky Fixed Sidebar (Always stays visible while scrolling) */}
      <aside
        className={`hidden lg:flex lg:flex-col sticky top-0 h-screen shrink-0 border-r border-[#E2E8F0] dark:border-[#1F2937] bg-white dark:bg-[#111827] transition-all duration-200 ${
          sidebarCollapsed ? 'w-18' : 'w-64'
        }`}
      >
        {renderSidebarContent(sidebarCollapsed)}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex bg-black/40">
          <aside className="w-64 bg-white dark:bg-[#111827] border-r border-[#E2E8F0] dark:border-[#1F2937] h-full flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#E2E8F0] dark:border-[#1F2937]">
              <span className="font-mono text-sm font-bold">FlashStream</span>
              <button type="button" onClick={() => setMobileNavOpen(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 px-5 border-b border-[#E2E8F0] dark:border-[#1F2937] bg-white dark:bg-[#111827] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 rounded border border-[#E2E8F0] dark:border-[#1F2937] cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-mono font-bold text-sm sm:text-base truncate">FlashStream // SRE Console</span>
            <span className="hidden sm:inline-block px-2.5 py-0.5 rounded bg-[#2563EB]/10 text-[#2563EB] dark:text-[#3B82F6] font-mono text-xs font-bold">
              {activeSaleId}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded font-mono text-xs font-bold border ${
                gatewayUp
                  ? 'bg-[#059669]/10 text-[#059669] dark:text-[#10B981] border-[#059669]/30'
                  : 'bg-[#DC2626]/10 text-[#DC2626] dark:text-[#EF4444] border-[#DC2626]/30'
              }`}
            >
              GATEWAY 8080 {gatewayUp ? 'UP' : gatewayUp === false ? 'DOWN' : '…'}
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs flex-wrap">
            {/* Time Frame Selector + Custom Calendar */}
            <div className="relative flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-[#64748B] dark:text-[#9CA3AF]" />
              <select
                value={timeRange.preset}
                onChange={(e) => {
                  const preset = e.target.value as TimePreset;
                  if (preset === 'CUSTOM') {
                    const pad = (n: number) => String(n).padStart(2, '0');
                    const toLocalInput = (ms: number) => {
                      const d = new Date(ms);
                      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
                    };
                    setDraftStart(toLocalInput(timeRange.customStartMs));
                    setDraftEnd(toLocalInput(timeRange.customEndMs));
                    setCalendarOpen(true);
                  } else {
                    setCalendarOpen(false);
                  }
                  setTimeRange((tr) => ({ ...tr, preset }));
                }}
                aria-label="Time frame"
                className="px-2 py-1 rounded border border-[#E2E8F0] dark:border-[#1F2937] bg-[#F8FAFC] dark:bg-[#0B0F17] font-mono text-[11px]"
              >
                <option value="5M">Last 5m</option>
                <option value="15M">Last 15m</option>
                <option value="1H">Last 1h</option>
                <option value="24H">Last 24h</option>
                <option value="CUSTOM">Custom Range</option>
              </select>

              {timeRange.preset === 'CUSTOM' && (
                <button
                  type="button"
                  onClick={() => setCalendarOpen((o) => !o)}
                  className="px-2 py-1 rounded border border-[#2563EB]/40 text-[#2563EB] dark:text-[#3B82F6] font-mono text-[11px] cursor-pointer"
                >
                  Edit
                </button>
              )}

              {calendarOpen && (
                <div className="absolute right-0 top-full mt-2 z-50 w-72 p-3.5 rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] shadow-xl space-y-2.5 text-xs">
                  <div className="font-bold">Custom Date &amp; Time Frame</div>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[#64748B] dark:text-[#9CA3AF]">Start</span>
                    <input
                      type="datetime-local"
                      value={draftStart}
                      onChange={(e) => setDraftStart(e.target.value)}
                      className="w-full px-2 py-1 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-mono text-[11px]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[#64748B] dark:text-[#9CA3AF]">End</span>
                    <input
                      type="datetime-local"
                      value={draftEnd}
                      onChange={(e) => setDraftEnd(e.target.value)}
                      className="w-full px-2 py-1 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-mono text-[11px]"
                    />
                  </label>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setCalendarOpen(false)}
                      className="px-2.5 py-1 rounded border border-[#E2E8F0] dark:border-[#1F2937] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const s = new Date(draftStart).getTime();
                        const e = new Date(draftEnd).getTime();
                        if (!Number.isNaN(s) && !Number.isNaN(e) && e >= s) {
                          setTimeRange((tr) => ({ ...tr, preset: 'CUSTOM', customStartMs: s, customEndMs: e }));
                        }
                        setCalendarOpen(false);
                      }}
                      className="px-2.5 py-1 rounded bg-[#2563EB] text-white font-semibold cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Timezone Selector */}
            <div className="hidden md:flex items-center gap-1">
              <Globe className="w-3.5 h-3.5 text-[#64748B] dark:text-[#9CA3AF]" />
              <select
                value={timeRange.timeZone}
                onChange={(e) => setTimeRange((tr) => ({ ...tr, timeZone: e.target.value }))}
                aria-label="Timezone"
                className="px-2 py-1 rounded border border-[#E2E8F0] dark:border-[#1F2937] bg-[#F8FAFC] dark:bg-[#0B0F17] font-mono text-[11px]"
              >
                <option value={Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'}>Local TZ</option>
                <option value="UTC">UTC</option>
                <option value="Asia/Kolkata">IST (Asia/Kolkata)</option>
                <option value="America/New_York">EST (New York)</option>
                <option value="Europe/London">GMT (London)</option>
              </select>
            </div>

            <label className="hidden xl:inline-flex items-center gap-1.5 text-[#64748B] dark:text-[#9CA3AF] cursor-pointer">
              <input
                type="checkbox"
                checked={autoPoll}
                onChange={(e) => setAutoPoll(e.target.checked)}
                className="accent-[#2563EB]"
              />
              <span>Auto-poll 2s</span>
            </label>

            <button
              type="button"
              onClick={refreshAll}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[#E2E8F0] dark:border-[#1F2937] hover:bg-slate-50 dark:hover:bg-slate-800 font-medium cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label="Toggle Light/Dark theme"
              className="p-1.5 rounded border border-[#E2E8F0] dark:border-[#1F2937] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {dark ? <Sun className="w-4 h-4 text-[#F59E0B]" /> : <Moon className="w-4 h-4 text-[#0F172A]" />}
            </button>
          </div>
        </header>

        {/* Active Page */}
        <main className="flex-1 p-4 sm:p-6 w-full">
          {page === 'overview' && (
            <OverviewPage
              campaign={activeCampaign}
              queuedUsers={queuedUsers}
              admittedUsers={admittedUsers}
              p95Latency={p95Latency}
              errorRate={errorRate}
              series={series}
              logs={logs}
              timeRange={timeRange}
              onNavigate={setPage}
            />
          )}
          {page === 'campaigns' && (
            <CampaignsPage
              campaigns={campaigns}
              onSeedCampaign={handleSeedCampaign}
              onFlushCampaign={handleFlushCampaign}
              onCreateCampaign={(created) => setCampaigns((prev) => [created, ...prev])}
              onViewTelemetry={(saleId) => {
                setActiveSaleId(saleId);
                setPage('telemetry');
              }}
            />
          )}
          {page === 'load' && (
            <LoadSimulatorPage
              campaigns={campaigns}
              selectedSaleId={activeSaleId}
              onSelectSaleId={setActiveSaleId}
              onFireBurst={handleFireBurst}
              burstRunning={burstRunning}
              stats={burstStats}
              recentLogs={logs}
            />
          )}
          {page === 'telemetry' && (
            <TelemetryPage
              logs={logs}
              timeRange={timeRange}
              paused={streamPaused}
              onTogglePause={() => setStreamPaused((p) => !p)}
              onClearLogs={() => setLogs([])}
            />
          )}
          {page === 'infra' && (
            <InfraHealthPage
              gatewayUp={gatewayUp}
              confirmedCount={activeCampaign.confirmedOrders}
              activeHolds={activeCampaign.activeHolds}
              tokenBucketDrops={tokenBucketDrops}
              sweepLogs={sweepLogs}
            />
          )}
        </main>
      </div>
    </div>
  );
}
