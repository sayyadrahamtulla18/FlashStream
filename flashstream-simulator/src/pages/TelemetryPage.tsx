import { useMemo, useState } from 'react';
import { Check, Copy, Lock, Pause, Play, Search, ShieldAlert, Trash2, X } from 'lucide-react';
import { TelemetryLog, TimeRangeConfig } from '../types';

interface TelemetryPageProps {
  logs: TelemetryLog[];
  timeRange: TimeRangeConfig;
  paused: boolean;
  onTogglePause: () => void;
  onClearLogs: () => void;
}

type StatusFilter = 'ALL' | '202' | '200' | '401' | '429' | '503';
type MethodFilter = 'ALL' | 'POST' | 'GET' | 'DELETE';
type LatencyFilter = 'ALL' | 'SLOW' | 'CRITICAL';
type InspectorTab = 'WATERFALL' | 'HEADERS' | 'PAYLOAD';

export function TelemetryPage({ logs, timeRange, paused, onTogglePause, onClearLogs }: TelemetryPageProps) {
  const [filter, setFilter] = useState<StatusFilter>('ALL');
  const [methodFilter, setMethodFilter] = useState<MethodFilter>('ALL');
  const [latencyFilter, setLatencyFilter] = useState<LatencyFilter>('ALL');
  const [search, setSearch] = useState('');
  const [selectedLog, setSelectedLog] = useState<TelemetryLog | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('WATERFALL');
  const [copiedCurl, setCopiedCurl] = useState(false);

  const filtered = useMemo(() => {
    const now = Date.now();
    const startMs =
      timeRange.preset === '5M'
        ? now - 300_000
        : timeRange.preset === '15M'
          ? now - 900_000
          : timeRange.preset === '1H'
            ? now - 3_600_000
            : timeRange.preset === '24H'
              ? now - 86_400_000
              : timeRange.customStartMs;
    const endMs = timeRange.preset === 'CUSTOM' ? timeRange.customEndMs : now;
    const q = search.trim().toLowerCase();

    return logs.filter((r) => {
      if (r.timestampMs < startMs || r.timestampMs > endMs) return false;
      if (filter !== 'ALL' && String(r.status) !== filter) return false;
      if (methodFilter !== 'ALL' && r.method !== methodFilter) return false;
      if (latencyFilter === 'SLOW' && r.latencyMs <= 10) return false;
      if (latencyFilter === 'CRITICAL' && r.latencyMs <= 25) return false;
      if (q) {
        return (
          r.endpoint.toLowerCase().includes(q) ||
          r.userId.toLowerCase().includes(q) ||
          r.traceId.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [logs, filter, methodFilter, latencyFilter, search, timeRange]);

  const summary = useMemo(() => {
    const total = filtered.length;
    if (total === 0) return { total: 0, avg: 0, p95: 0, errors: 0 };
    const sorted = [...filtered].map((l) => l.latencyMs).sort((a, b) => a - b);
    const avg = Number((sorted.reduce((a, b) => a + b, 0) / total).toFixed(1));
    const p95 = sorted[Math.max(0, Math.floor(total * 0.95) - 1)] ?? 0;
    const errors = filtered.filter((l) => l.status >= 400 || l.status === 0).length;
    return { total, avg, p95, errors };
  }, [filtered]);

  function buildCurlReplay(log: TelemetryLog): string {
    return [
      `curl -i -X ${log.method} "http://localhost:8080${log.endpoint}"`,
      `  -H "Content-Type: application/json"`,
      `  -H "X-User-Id: ${log.userId}"`,
      `  -H "X-Idempotency-Key: ${log.idempotencyKey}"`,
    ].join(' \\\n');
  }

  function copyCurl(log: TelemetryLog) {
    navigator.clipboard.writeText(buildCurlReplay(log));
    setCopiedCurl(true);
    setTimeout(() => setCopiedCurl(false), 1800);
  }

  return (
    <div className="space-y-3">
      {/* Trace Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-[#64748B] dark:text-[#9CA3AF]">Matching Traces</span>
          <strong className="font-mono tabular-nums">{summary.total}</strong>
        </div>
        <div className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-[#64748B] dark:text-[#9CA3AF]">Avg Duration</span>
          <strong className="font-mono tabular-nums">{summary.avg}ms</strong>
        </div>
        <div className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-[#64748B] dark:text-[#9CA3AF]">P95 Duration</span>
          <strong className="font-mono tabular-nums text-[#2563EB] dark:text-[#3B82F6]">{summary.p95}ms</strong>
        </div>
        <div className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-[#64748B] dark:text-[#9CA3AF]">4xx / 5xx Events</span>
          <strong className={`font-mono tabular-nums ${summary.errors > 0 ? 'text-[#D97706] dark:text-[#F59E0B]' : 'text-[#059669] dark:text-[#10B981]'}`}>
            {summary.errors}
          </strong>
        </div>
      </div>

      {/* Top Filter Bar */}
      <div className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(['ALL', '202', '200', '401', '429', '503'] as StatusFilter[]).map((pill) => (
            <button
              key={pill}
              type="button"
              onClick={() => setFilter(pill)}
              className={`px-2.5 py-1 rounded font-mono text-[11px] font-semibold border cursor-pointer ${
                filter === pill
                  ? 'bg-[#2563EB] text-white border-[#2563EB]'
                  : 'bg-[#F8FAFC] dark:bg-[#0B0F17] border-[#E2E8F0] dark:border-[#1F2937] text-[#64748B] dark:text-[#9CA3AF]'
              }`}
            >
              {pill === 'ALL' ? 'All' : pill}
            </button>
          ))}

          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value as MethodFilter)}
            className="px-2 py-1 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-mono text-[11px]"
          >
            <option value="ALL">All Methods</option>
            <option value="POST">POST</option>
            <option value="GET">GET</option>
            <option value="DELETE">DELETE</option>
          </select>

          <select
            value={latencyFilter}
            onChange={(e) => setLatencyFilter(e.target.value as LatencyFilter)}
            className="px-2 py-1 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-mono text-[11px]"
          >
            <option value="ALL">All Latencies</option>
            <option value="SLOW">&gt; 10ms (Slow)</option>
            <option value="CRITICAL">&gt; 25ms (Critical)</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#64748B] dark:text-[#9CA3AF] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Endpoint, user, trace..."
              className="pl-8 pr-3 py-1.5 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-mono text-xs w-44 focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <button
            type="button"
            onClick={onTogglePause}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border font-semibold cursor-pointer ${
              paused
                ? 'bg-[#D97706]/15 border-[#D97706]/40 text-[#D97706] dark:text-[#F59E0B]'
                : 'border-[#E2E8F0] dark:border-[#1F2937] hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{paused ? 'Resume' : 'Pause'}</span>
          </button>

          <button
            type="button"
            onClick={onClearLogs}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#E2E8F0] dark:border-[#1F2937] hover:text-[#DC2626] cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Log Table + Right-Hand APM Trace Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div
          className={`${
            selectedLog ? 'xl:col-span-7' : 'xl:col-span-12'
          } rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] overflow-hidden`}
        >
          <div className="max-h-[540px] overflow-auto">
            <table className="w-full text-left font-mono text-xs sm:text-sm tabular-nums border-collapse min-w-[720px]">
              <thead className="sticky top-0 bg-[#F8FAFC] dark:bg-[#0B0F17] text-[#64748B] dark:text-[#9CA3AF] border-b border-[#E2E8F0] dark:border-[#1F2937]">
                <tr>
                  <th className="py-2.5 px-3">Time (ms)</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Method</th>
                  <th className="py-2.5 px-3">Endpoint</th>
                  <th className="py-2.5 px-3">Latency</th>
                  <th className="py-2.5 px-3">User ID</th>
                  <th className="py-2.5 px-3">Trace ID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1F2937]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[#64748B] dark:text-[#9CA3AF]">
                      No telemetry logs match the active filters.
                    </td>
                  </tr>
                ) : (
                  filtered.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedLog(row)}
                      className={`cursor-pointer transition-colors ${
                        selectedLog?.id === row.id
                          ? 'bg-[#2563EB]/10'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-2 px-3 text-[#64748B] dark:text-[#9CA3AF]">
                        {new Date(row.timestampMs).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                          timeZone: timeRange.timeZone,
                        })}
                        .{String(row.timestampMs % 1000).padStart(3, '0')}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`px-1.5 py-0.5 rounded font-bold ${
                            row.status >= 200 && row.status < 300
                              ? 'bg-[#059669]/15 text-[#059669] dark:text-[#10B981]'
                              : row.status === 429 || row.status === 401
                                ? 'bg-[#D97706]/15 text-[#D97706] dark:text-[#F59E0B]'
                                : 'bg-[#DC2626]/15 text-[#DC2626] dark:text-[#EF4444]'
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-semibold">{row.method}</td>
                      <td className="py-2 px-3">{row.endpoint}</td>
                      <td className="py-2 px-3 text-[#2563EB] dark:text-[#3B82F6]">{row.latencyMs}ms</td>
                      <td className="py-2 px-3">{row.userId}</td>
                      <td className="py-2 px-3 text-[#64748B] dark:text-[#9CA3AF]">{row.traceId}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right-Hand APM Trace & Payload Inspector */}
        {selectedLog && (
          <aside className="xl:col-span-5 rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] p-4 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-[#1F2937] pb-2.5">
              <div>
                <h3 className="font-bold">APM Trace Inspector</h3>
                <span className="font-mono text-[11px] text-[#64748B] dark:text-[#9CA3AF]">
                  {selectedLog.traceId} · {selectedLog.latencyMs}ms total
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Inspector Tabs */}
            <div className="flex gap-1 p-1 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-semibold text-[11px]">
              {(['WATERFALL', 'HEADERS', 'PAYLOAD'] as InspectorTab[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setInspectorTab(t)}
                  className={`flex-1 py-1 rounded cursor-pointer ${
                    inspectorTab === t ? 'bg-[#2563EB] text-white' : 'text-[#64748B] dark:text-[#9CA3AF]'
                  }`}
                >
                  {t === 'WATERFALL' ? 'Span Waterfall' : t === 'HEADERS' ? 'Headers & Auth' : 'JSON & cURL'}
                </button>
              ))}
            </div>

            {inspectorTab === 'WATERFALL' && (
              <div className="space-y-3">
                {[
                  {
                    label: 'Gateway Edge Filter',
                    tag: 'edge.ratelimit + jwt',
                    offsetPct: 0,
                    ms: selectedLog.hops.gatewayMs,
                    color: 'bg-[#2563EB] dark:bg-[#3B82F6]',
                  },
                  {
                    label: 'Redis Lua Atomic Eval',
                    tag: 'redis.evalsha',
                    offsetPct: 18,
                    ms: selectedLog.hops.redisLuaMs,
                    color: 'bg-[#059669] dark:bg-[#10B981]',
                  },
                  {
                    label: 'Kafka Async Producer',
                    tag: 'kafka.order.reserved',
                    offsetPct: 72,
                    ms: selectedLog.hops.kafkaMs,
                    color: 'bg-[#D97706] dark:bg-[#F59E0B]',
                  },
                ].map((span) => {
                  const total = Math.max(1, selectedLog.latencyMs);
                  const widthPct = span.ms > 0 ? Math.max(6, Math.min(100 - span.offsetPct, Math.round((span.ms / total) * 100))) : 0;
                  const sharePct = Math.round((span.ms / total) * 100);
                  return (
                    <div key={span.label} className="space-y-1 p-2.5 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937]">
                      <div className="flex justify-between font-mono text-[11px] tabular-nums">
                        <span className="font-semibold">{span.label}</span>
                        <span>{span.ms}ms ({sharePct}%)</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 relative overflow-hidden">
                        <div
                          className={`h-full rounded-full ${span.color} absolute top-0`}
                          style={{ left: `${span.offsetPct}%`, width: `${widthPct}%` }}
                        />
                      </div>
                      <div className="font-mono text-[10px] text-[#64748B] dark:text-[#9CA3AF]">span.tag={span.tag}</div>
                    </div>
                  );
                })}
              </div>
            )}

            {inspectorTab === 'HEADERS' && (
              <div className="space-y-2 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] p-3 font-mono text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-[#64748B] dark:text-[#9CA3AF]">X-Admission-Token</span>
                  {selectedLog.tokenVerified ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#059669]/15 text-[#059669] dark:text-[#10B981] font-bold">
                      <Lock className="w-3 h-3" /> VERIFIED JWT
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#DC2626]/15 text-[#DC2626] dark:text-[#EF4444] font-bold">
                      <ShieldAlert className="w-3 h-3" /> REJECTED
                    </span>
                  )}
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#64748B] dark:text-[#9CA3AF]">X-Idempotency-Key</span>
                  <span className="truncate">{selectedLog.idempotencyKey}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#64748B] dark:text-[#9CA3AF]">X-User-Id</span>
                  <span>{selectedLog.userId}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#64748B] dark:text-[#9CA3AF]">Trace-Id</span>
                  <span>{selectedLog.traceId}</span>
                </div>
              </div>
            )}

            {inspectorTab === 'PAYLOAD' && (
              <div className="space-y-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#64748B] dark:text-[#9CA3AF]">Replay as cURL</span>
                    <button
                      type="button"
                      onClick={() => copyCurl(selectedLog)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] dark:text-[#3B82F6] cursor-pointer"
                    >
                      {copiedCurl ? <Check className="w-3.5 h-3.5 text-[#059669]" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedCurl ? 'Copied' : 'Copy cURL'}</span>
                    </button>
                  </div>
                  <pre className="p-2.5 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-mono text-[10px] overflow-x-auto">
                    {buildCurlReplay(selectedLog)}
                  </pre>
                </div>

                <div className="space-y-1">
                  <span className="font-semibold text-[#64748B] dark:text-[#9CA3AF]">Response Payload</span>
                  <pre className="p-2.5 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-mono text-[11px] overflow-x-auto max-h-44">
                    {JSON.stringify(selectedLog.responsePayload, null, 2)}
                  </pre>
                </div>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
