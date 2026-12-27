import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, ChevronUp, Copy, Flame, Play, ShieldCheck, Terminal } from 'lucide-react';
import { getK6LoadTestStatus, K6RunResult, startK6LoadTest } from '../api';
import { GraphInfo, StackedBarChart } from '../components/Charts';
import { BurstExecutionStats, CampaignRecord, TelemetryLog } from '../types';

interface LoadSimulatorPageProps {
  campaigns: CampaignRecord[];
  selectedSaleId: string;
  onSelectSaleId: (saleId: string) => void;
  onFireBurst: (opts: {
    saleId: string;
    vus: number;
    reservePct: number;
    queuePct: number;
    payPct: number;
    includeInvalidJwt: boolean;
  }) => Promise<void>;
  burstRunning: boolean;
  stats: BurstExecutionStats | null;
  recentLogs: TelemetryLog[];
}

type SimulatorMode = 'BURST' | 'K6';

export function LoadSimulatorPage({
  campaigns,
  selectedSaleId,
  onSelectSaleId,
  onFireBurst,
  burstRunning,
  stats,
  recentLogs,
}: LoadSimulatorPageProps) {
  const [mode, setMode] = useState<SimulatorMode>('BURST');

  // Synthetic burst state
  const [vus, setVus] = useState(100);
  const [reservePct, setReservePct] = useState(70);
  const [queuePct, setQueuePct] = useState(20);
  const [payPct, setPayPct] = useState(10);
  const [includeInvalidJwt, setIncludeInvalidJwt] = useState(true);
  const [copiedK6, setCopiedK6] = useState(false);

  // Real k6 execution state
  const [k6Vus, setK6Vus] = useState(200);
  const [k6Duration, setK6Duration] = useState(15);
  const [k6Run, setK6Run] = useState<K6RunResult | null>(null);
  const [k6Error, setK6Error] = useState<string | null>(null);
  const [showK6Logs, setShowK6Logs] = useState(false);

  const activeCampaign = campaigns.find((c) => c.saleId === selectedSaleId) ?? campaigns[0];
  const initial = activeCampaign?.initialStock ?? 100;
  const available = activeCampaign?.availableStock ?? 100;
  const holds = activeCampaign?.activeHolds ?? 0;
  const confirmed = activeCampaign?.confirmedOrders ?? 0;
  const invariantOk = initial === 0 || available + holds + confirmed === initial;

  const k6Cmd = `k6 run --vus ${k6Vus} --duration ${k6Duration}s infra/k6/flash_sale_load_test.js`;

  function copyK6() {
    navigator.clipboard.writeText(k6Cmd);
    setCopiedK6(true);
    setTimeout(() => setCopiedK6(false), 1800);
  }

  // Poll k6 run status every 2s while RUNNING
  useEffect(() => {
    if (!k6Run || k6Run.status !== 'RUNNING') return;
    const t = setInterval(async () => {
      try {
        const updated = await getK6LoadTestStatus(k6Run.runId);
        setK6Run(updated);
      } catch (err) {
        setK6Error(err instanceof Error ? err.message : 'Failed to poll k6 status');
      }
    }, 2000);
    return () => clearInterval(t);
  }, [k6Run]);

  async function onStartK6() {
    setK6Error(null);
    try {
      const started = await startK6LoadTest(k6Vus, k6Duration, selectedSaleId);
      setK6Run(started);
      setShowK6Logs(true);
    } catch (err) {
      setK6Error(err instanceof Error ? err.message : 'Failed to reach Gateway (:8080)');
    }
  }

  const histogram = useMemo(() => {
    const lats = stats?.latencies ?? [];
    const buckets = [
      { label: '0-5ms', count: 0 },
      { label: '5-10ms', count: 0 },
      { label: '10-20ms', count: 0 },
      { label: '20-50ms', count: 0 },
      { label: '50-100ms', count: 0 },
      { label: '100ms+', count: 0 },
    ];
    for (const ms of lats) {
      if (ms <= 5) buckets[0].count++;
      else if (ms <= 10) buckets[1].count++;
      else if (ms <= 20) buckets[2].count++;
      else if (ms <= 50) buckets[3].count++;
      else if (ms <= 100) buckets[4].count++;
      else buckets[5].count++;
    }
    const maxCount = Math.max(1, ...buckets.map((b) => b.count));
    return buckets.map((b) => ({ ...b, pct: Math.round((b.count / maxCount) * 100) }));
  }, [stats]);

  const successRate =
    stats && stats.requestsSent > 0 ? ((stats.success202 / stats.requestsSent) * 100).toFixed(1) : '0.0';

  return (
    <div className="space-y-4">
      {/* Mode Toggle */}
      <div className="inline-flex p-1 rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] text-xs font-semibold">
        <button
          type="button"
          onClick={() => setMode('BURST')}
          className={`px-3.5 py-1.5 rounded-md transition-colors cursor-pointer ${
            mode === 'BURST'
              ? 'bg-[#2563EB] text-white'
              : 'text-[#64748B] dark:text-[#9CA3AF] hover:text-[#0F172A] dark:hover:text-[#F9FAFB]'
          }`}
        >
          Synthetic Burst
        </button>
        <button
          type="button"
          onClick={() => setMode('K6')}
          className={`px-3.5 py-1.5 rounded-md transition-colors cursor-pointer ${
            mode === 'K6'
              ? 'bg-[#2563EB] text-white'
              : 'text-[#64748B] dark:text-[#9CA3AF] hover:text-[#0F172A] dark:hover:text-[#F9FAFB]'
          }`}
        >
          k6 Load Test
        </button>
      </div>

      {mode === 'BURST' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left: Synthetic Burst Controls */}
          <section className="lg:col-span-5 rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] p-5 space-y-4 text-xs">
            <h2 className="text-sm font-bold border-b border-[#E2E8F0] dark:border-[#1F2937] pb-2.5">
              Burst Configuration
            </h2>

            <label className="block space-y-1">
              <span className="text-[#64748B] dark:text-[#9CA3AF]">Target Campaign</span>
              <select
                value={selectedSaleId}
                onChange={(e) => onSelectSaleId(e.target.value)}
                className="w-full px-3 py-2 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-mono"
              >
                {campaigns.map((c) => (
                  <option key={c.saleId} value={c.saleId}>
                    {c.saleId} ({c.availableStock} avail)
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#64748B] dark:text-[#9CA3AF]">Concurrent Virtual Users</span>
                <strong className="font-mono tabular-nums">{vus} VUs</strong>
              </div>
              <input
                type="range"
                min={10}
                max={500}
                step={10}
                value={vus}
                onChange={(e) => setVus(Number(e.target.value))}
                className="w-full accent-[#D97706]"
              />
            </div>

            <div className="space-y-2.5 pt-2 border-t border-[#E2E8F0] dark:border-[#1F2937]">
              <span className="block font-semibold text-[#64748B] dark:text-[#9CA3AF]">Request Mix</span>
              <div className="space-y-1">
                <div className="flex justify-between">
                  <span>Reserve (`POST /reserve`)</span>
                  <span className="font-mono tabular-nums">{reservePct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={reservePct}
                  onChange={(e) => setReservePct(Number(e.target.value))}
                  className="w-full accent-[#2563EB]"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between">
                  <span>Queue Poll (`GET /queue/status`)</span>
                  <span className="font-mono tabular-nums">{queuePct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={queuePct}
                  onChange={(e) => setQueuePct(Number(e.target.value))}
                  className="w-full accent-[#059669]"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between">
                  <span>Payment Confirm (`POST /confirm`)</span>
                  <span className="font-mono tabular-nums">{payPct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={payPct}
                  onChange={(e) => setPayPct(Number(e.target.value))}
                  className="w-full accent-[#64748B]"
                />
              </div>
            </div>

            <label className="flex items-center justify-between p-3 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] cursor-pointer">
              <span>Include Invalid JWT / 401 Tests</span>
              <input
                type="checkbox"
                checked={includeInvalidJwt}
                onChange={(e) => setIncludeInvalidJwt(e.target.checked)}
                className="accent-[#D97706]"
              />
            </label>

            <button
              type="button"
              disabled={burstRunning}
              onClick={() =>
                onFireBurst({
                  saleId: selectedSaleId,
                  vus,
                  reservePct,
                  queuePct,
                  payPct,
                  includeInvalidJwt,
                })
              }
              className="w-full py-2.5 px-4 rounded-md bg-[#D97706] hover:bg-amber-600 text-white font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Flame className="w-4 h-4" />
              <span>{burstRunning ? 'Executing Burst…' : 'Fire Burst Test'}</span>
            </button>
          </section>

          {/* Right: Live Burst Results */}
          <section className="lg:col-span-7 space-y-4">
            <div
              className={`rounded-lg border px-4 py-3 flex flex-wrap items-center justify-between gap-2 ${
                invariantOk
                  ? 'bg-[#059669]/10 border-[#059669]/30 text-[#059669] dark:text-[#10B981]'
                  : 'bg-[#DC2626]/10 border-[#DC2626]/30 text-[#DC2626] dark:text-[#EF4444]'
              }`}
            >
              <div className="flex items-center gap-2 font-mono text-xs font-bold">
                <ShieldCheck className="w-4 h-4" />
                <span>{invariantOk ? 'ZERO OVERSELL VERIFIED' : 'INVARIANT DRIFT DETECTED'}</span>
              </div>
              <span className="font-mono text-xs tabular-nums">
                {initial} = {available} + {holds} + {confirmed}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] p-3.5">
                <span className="block text-[11px] text-[#64748B] dark:text-[#9CA3AF]">Requests Sent</span>
                <strong className="font-mono text-lg tabular-nums">{stats?.requestsSent ?? 0}</strong>
              </div>
              <div className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] p-3.5">
                <span className="block text-[11px] text-[#64748B] dark:text-[#9CA3AF]">Success 202 Rate</span>
                <strong className="font-mono text-lg tabular-nums text-[#059669] dark:text-[#10B981]">{successRate}%</strong>
              </div>
              <div className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] p-3.5">
                <span className="block text-[11px] text-[#64748B] dark:text-[#9CA3AF]">Rate Limited 429</span>
                <strong className="font-mono text-lg tabular-nums text-[#D97706] dark:text-[#F59E0B]">
                  {stats?.rateLimited429 ?? 0}
                </strong>
              </div>
              <div className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] p-3.5">
                <span className="block text-[11px] text-[#64748B] dark:text-[#9CA3AF]">Shedded 503</span>
                <strong className="font-mono text-lg tabular-nums text-[#DC2626] dark:text-[#EF4444]">
                  {stats?.shedded503 ?? 0}
                </strong>
              </div>
            </div>

            <div className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold flex items-center gap-1.5">
                  <span>Latency Distribution</span>
                  <GraphInfo
                    title="Burst Latency Histogram"
                    description="Buckets client-observed response times across 6 latency ranges. Hover any bar for exact request counts."
                    formula="SLA: p95 < 15ms | p99 < 30ms"
                  />
                </h3>
                <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                  <span className="px-2 py-0.5 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937]">
                    p50: <strong>{stats?.p50 ?? 0}ms</strong>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937]">
                    p95: <strong className="text-[#2563EB] dark:text-[#3B82F6]">{stats?.p95 ?? 0}ms</strong>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937]">
                    p99: <strong className="text-[#D97706] dark:text-[#F59E0B]">{stats?.p99 ?? 0}ms</strong>
                  </span>
                </div>
              </div>

              <StackedBarChart
                height={136}
                unit=" reqs"
                buckets={histogram.map((b) => ({
                  label: b.label,
                  segments: [{ name: 'Requests', value: b.count, color: '#3B82F6' }],
                }))}
              />
            </div>

            <div className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] p-3.5 space-y-2">
              <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#9CA3AF]">Live Event Ticker</span>
              <div className="space-y-1 font-mono text-[11px] tabular-nums max-h-32 overflow-y-auto">
                {recentLogs.slice(0, 6).map((l) => (
                  <div key={l.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate">
                      <strong
                        className={
                          l.status >= 200 && l.status < 300
                            ? 'text-[#059669] dark:text-[#10B981]'
                            : l.status === 429 || l.status === 401
                              ? 'text-[#D97706] dark:text-[#F59E0B]'
                              : 'text-[#DC2626] dark:text-[#EF4444]'
                        }
                      >
                        {l.status}
                      </strong>{' '}
                      {l.method} {l.endpoint} ({l.userId})
                    </span>
                    <span className="text-[#64748B] dark:text-[#9CA3AF] shrink-0">{l.latencyMs}ms</span>
                  </div>
                ))}
                {recentLogs.length === 0 && (
                  <p className="text-[#64748B] dark:text-[#9CA3AF]">Fire a burst test to stream live responses.</p>
                )}
              </div>
            </div>
          </section>
        </div>
      ) : (
        /* K6 LOAD TEST TAB */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left: k6 Controls */}
          <section className="lg:col-span-5 rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] p-5 space-y-4 text-xs">
            <h2 className="text-sm font-bold border-b border-[#E2E8F0] dark:border-[#1F2937] pb-2.5 flex items-center gap-2">
              <Terminal className="w-4 h-4 text-[#2563EB] dark:text-[#3B82F6]" />
              <span>k6 Load Test Runner</span>
            </h2>

            <label className="block space-y-1">
              <span className="text-[#64748B] dark:text-[#9CA3AF]">Target Campaign</span>
              <select
                value={selectedSaleId}
                onChange={(e) => onSelectSaleId(e.target.value)}
                className="w-full px-3 py-2 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-mono"
              >
                {campaigns.map((c) => (
                  <option key={c.saleId} value={c.saleId}>
                    {c.saleId} ({c.availableStock} avail)
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#64748B] dark:text-[#9CA3AF]">Virtual Users (VUs)</span>
                <strong className="font-mono tabular-nums">{k6Vus} VUs</strong>
              </div>
              <input
                type="range"
                min={1}
                max={1000}
                step={10}
                value={k6Vus}
                onChange={(e) => setK6Vus(Number(e.target.value))}
                className="w-full accent-[#2563EB]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#64748B] dark:text-[#9CA3AF]">Duration (s)</span>
                <strong className="font-mono tabular-nums">{k6Duration}s</strong>
              </div>
              <input
                type="range"
                min={5}
                max={120}
                step={5}
                value={k6Duration}
                onChange={(e) => setK6Duration(Number(e.target.value))}
                className="w-full accent-[#2563EB]"
              />
            </div>

            <button
              type="button"
              disabled={k6Run?.status === 'RUNNING'}
              onClick={onStartK6}
              className="w-full py-2.5 px-4 rounded-md bg-[#2563EB] hover:bg-blue-700 text-white font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Play className="w-4 h-4" />
              <span>{k6Run?.status === 'RUNNING' ? 'Running k6 Benchmark…' : 'Run k6 Benchmark'}</span>
            </button>

            <div className="p-3 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-[#64748B] dark:text-[#9CA3AF]">
                <span>CLI Command</span>
                <button
                  type="button"
                  onClick={copyK6}
                  className="inline-flex items-center gap-1 hover:text-[#2563EB] cursor-pointer"
                >
                  {copiedK6 ? <Check className="w-3.5 h-3.5 text-[#059669]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedK6 ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <code className="block font-mono text-[11px] text-[#059669] dark:text-[#10B981] break-all">
                {k6Cmd}
              </code>
            </div>
          </section>

          {/* Right: k6 Execution Results */}
          <section className="lg:col-span-7 space-y-4">
            {(k6Run?.k6Missing || k6Error) && (
              <div className="rounded-lg border border-[#D97706]/40 bg-[#D97706]/10 p-3.5 flex items-start gap-2.5 text-xs text-[#D97706] dark:text-[#F59E0B]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold">
                    {k6Run?.k6Missing
                      ? 'k6 is not installed on the backend host.'
                      : k6Error}
                  </div>
                  {k6Run?.k6Missing && (
                    <div>
                      Install it with <code className="font-mono px-1.5 py-0.5 rounded bg-black/15">brew install k6</code> or run the CLI snippet locally.
                    </div>
                  )}
                </div>
              </div>
            )}

            <div
              className={`rounded-lg border px-4 py-3 flex flex-wrap items-center justify-between gap-2 ${
                invariantOk
                  ? 'bg-[#059669]/10 border-[#059669]/30 text-[#059669] dark:text-[#10B981]'
                  : 'bg-[#DC2626]/10 border-[#DC2626]/30 text-[#DC2626] dark:text-[#EF4444]'
              }`}
            >
              <div className="flex items-center gap-2 font-mono text-xs font-bold">
                <ShieldCheck className="w-4 h-4" />
                <span>{invariantOk ? 'ZERO OVERSELL VERIFIED' : 'INVARIANT DRIFT DETECTED'}</span>
              </div>
              <span className="font-mono text-xs tabular-nums">
                {initial} = {available} + {holds} + {confirmed}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] p-3.5">
                <span className="block text-[11px] text-[#64748B] dark:text-[#9CA3AF]">Run Status</span>
                <strong className="font-mono text-base">{k6Run?.status ?? 'IDLE'}</strong>
              </div>
              <div className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] p-3.5">
                <span className="block text-[11px] text-[#64748B] dark:text-[#9CA3AF]">Total Requests</span>
                <strong className="font-mono text-base tabular-nums">{k6Run?.summary?.httpReqs ?? 0}</strong>
              </div>
              <div className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] p-3.5">
                <span className="block text-[11px] text-[#64748B] dark:text-[#9CA3AF]">Failure Rate</span>
                <strong className="font-mono text-base tabular-nums">
                  {k6Run?.summary ? `${(k6Run.summary.httpReqFailedRate * 100).toFixed(2)}%` : '0.00%'}
                </strong>
              </div>
            </div>

            <div className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                <span className="px-2.5 py-1 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937]">
                  p50: <strong>{k6Run?.summary?.p50Ms ?? 0}ms</strong>
                </span>
                <span className="px-2.5 py-1 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937]">
                  p95: <strong className="text-[#2563EB] dark:text-[#3B82F6]">{k6Run?.summary?.p95Ms ?? 0}ms</strong>
                </span>
                <span className="px-2.5 py-1 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937]">
                  p99: <strong className="text-[#D97706] dark:text-[#F59E0B]">{k6Run?.summary?.p99Ms ?? 0}ms</strong>
                </span>
              </div>

              {k6Run?.summary && (
                <span
                  className={`px-2.5 py-1 rounded font-mono text-[11px] font-bold ${
                    k6Run.summary.thresholdsPassed
                      ? 'bg-[#059669]/15 text-[#059669] dark:text-[#10B981]'
                      : 'bg-[#DC2626]/15 text-[#DC2626] dark:text-[#EF4444]'
                  }`}
                >
                  {k6Run.summary.thresholdsPassed ? 'SLA PASS (p95<15ms, p99<30ms)' : 'SLA THRESHOLD EXCEEDED'}
                </span>
              )}
            </div>

            {/* Collapsible Raw k6 Stdout Drawer */}
            <div className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowK6Logs((s) => !s)}
                className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
              >
                <span>Raw k6 Stdout ({k6Run?.logTail.length ?? 0} lines)</span>
                {showK6Logs ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              {showK6Logs && (
                <pre className="p-3 bg-[#F8FAFC] dark:bg-[#0B0F17] border-t border-[#E2E8F0] dark:border-[#1F2937] font-mono text-[11px] max-h-56 overflow-y-auto whitespace-pre-wrap">
                  {k6Run && k6Run.logTail.length > 0
                    ? k6Run.logTail.join('\n')
                    : 'No k6 output yet. Click Run k6 Benchmark to start.'}
                </pre>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
