import { Cpu, Database, HardDrive, Layers, RefreshCw, Server } from 'lucide-react';
import { AreaLineChart, GaugeRing, GraphInfo } from '../components/Charts';
import { SweepLogEntry } from '../types';

interface InfraHealthPageProps {
  gatewayUp: boolean | null;
  confirmedCount: number;
  activeHolds: number;
  tokenBucketDrops: number;
  sweepLogs: SweepLogEntry[];
}

export function InfraHealthPage({
  gatewayUp,
  confirmedCount,
  activeHolds,
  tokenBucketDrops,
  sweepLogs,
}: InfraHealthPageProps) {
  const servicesHealthy = gatewayUp !== false;
  const timeLabels = ['-50s', '-40s', '-30s', '-20s', '-10s', 'Now'];

  const hostNodes = [
    { node: 'flashstream-gateway', role: 'Edge Proxy + Token Bucket', cpu: '12%', mem: '240 MB / 1 GB', threads: '412 VT', p95: '2.1ms', status: servicesHealthy ? 'HEALTHY' : 'DOWN' },
    { node: 'flashstream-api', role: 'Lua Engine + Waiting Room', cpu: '18%', mem: '310 MB / 1 GB', threads: '684 VT', p95: '8.4ms', status: servicesHealthy ? 'HEALTHY' : 'DOWN' },
    { node: 'flashstream-worker', role: 'Kafka Consumer + Compensator', cpu: '9%', mem: '260 MB / 1 GB', threads: '188 VT', p95: '4.6ms', status: servicesHealthy ? 'HEALTHY' : 'DOWN' },
    { node: 'flashstream-redis', role: 'Redis 8 AOF + Keyspace Ex', cpu: '8%', mem: '142 MB / 2 GB', threads: '1 EventLoop', p95: '0.7ms', status: servicesHealthy ? 'HEALTHY' : 'DEGRADED' },
    { node: 'flashstream-kafka', role: 'KRaft 6-Partition Broker', cpu: '11%', mem: '512 MB / 2 GB', threads: '24 IO', p95: '2.8ms', status: servicesHealthy ? 'HEALTHY' : 'DEGRADED' },
    { node: 'flashstream-postgres', role: 'PostgreSQL Orders Ledger', cpu: '7%', mem: '380 MB / 2 GB', threads: '4 / 20 Hikari', p95: '3.1ms', status: servicesHealthy ? 'HEALTHY' : 'DEGRADED' },
  ];

  return (
    <div className="space-y-4 text-sm">
      {/* Top Status Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'Redis 8 Cluster', status: servicesHealthy ? 'UP' : 'DEGRADED' },
          { label: 'Kafka KRaft', status: servicesHealthy ? 'UP' : 'DEGRADED' },
          { label: 'PostgreSQL 19', status: servicesHealthy ? 'UP' : 'DEGRADED' },
          { label: 'JVM Virtual Threads', status: 'ACTIVE' },
          { label: 'Overall System', status: servicesHealthy ? 'HEALTHY' : 'GATEWAY OFFLINE' },
        ].map((item) => {
          const ok = item.status === 'UP' || item.status === 'ACTIVE' || item.status === 'HEALTHY';
          return (
            <div
              key={item.label}
              className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] px-3.5 py-2.5 flex items-center justify-between gap-2"
            >
              <span className="text-[#64748B] dark:text-[#9CA3AF] truncate">{item.label}</span>
              <span
                className={`font-mono text-[11px] font-bold ${
                  ok ? 'text-[#059669] dark:text-[#10B981]' : 'text-[#DC2626] dark:text-[#EF4444]'
                }`}
              >
                {item.status}
              </span>
            </div>
          );
        })}
      </div>

      {/* 2x2 Dynatrace-Grade Health Charts & Gauges */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* 1. Redis 8 (Lua Engine) */}
        <section className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-sm">
              <Database className="w-4 h-4 text-[#DC2626] dark:text-[#EF4444]" />
              <span>Redis 8 (Lua Engine)</span>
              <GraphInfo
                title="Redis 8 In-Memory Engine"
                description="Executes single-threaded atomic Lua scripts (reserve_stock.lua / restore_stock.lua) with AOF everysec durability and keyspace expiration events."
                formula="Target Cache Hit Ratio > 99.5%"
              />
            </div>
            <span className="px-2 py-0.5 rounded font-mono text-[11px] font-bold bg-[#059669]/15 text-[#059669] dark:text-[#10B981]">
              14,820 ops/s · UP
            </span>
          </div>

          <AreaLineChart
            labels={timeLabels}
            height={210}
            series={[
              { name: 'Ops/s (x100)', color: '#10B981', values: [112, 124, 139, 141, 152, 148] },
              { name: 'Hit Ratio %', color: '#3B82F6', values: [99.6, 99.7, 99.8, 99.7, 99.9, 99.8] },
            ]}
          />

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <GaugeRing label="CPU Util" value={8} color="#10B981" detail="Single-threaded Lua event loop CPU usage." />
            <GaugeRing label="Mem Util" value={14} color="#3B82F6" detail="142 MB used out of 2 GB allocated." />
            <div className="p-2.5 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-mono text-[11px]">
              <div className="text-[#64748B] dark:text-[#9CA3AF]">AOF Sync</div>
              <strong className="text-[#059669] dark:text-[#10B981]">everysec</strong>
            </div>
            <div className="p-2.5 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-mono text-[11px]">
              <div className="text-[#64748B] dark:text-[#9CA3AF]">Keyspace Ex</div>
              <strong className="text-[#059669] dark:text-[#10B981]">LISTENING</strong>
            </div>
          </div>
        </section>

        {/* 2. Kafka KRaft (order.reserved) */}
        <section className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-sm">
              <Layers className="w-4 h-4 text-[#D97706] dark:text-[#F59E0B]" />
              <span>Kafka KRaft (`order.reserved`)</span>
              <GraphInfo
                title="Kafka KRaft Event Bus"
                description="Buffers OrderReservedEvent messages partitioned by flashSaleId across 6 partitions so flashstream-worker persists orders asynchronously."
                formula="RPO = 0 | Consumer Lag Target = 0"
              />
            </div>
            <span className="px-2 py-0.5 rounded font-mono text-[11px] font-bold bg-[#059669]/15 text-[#059669] dark:text-[#10B981]">
              Lag: 0 msgs · UP
            </span>
          </div>

          <AreaLineChart
            labels={timeLabels}
            height={210}
            unit=" msg/s"
            series={[
              { name: 'Ingest Msg/s', color: '#F59E0B', values: [210, 290, 310, 360, 330, 342] },
              { name: 'Consumer Lag', color: '#10B981', values: [0, 0, 2, 0, 0, 0] },
            ]}
          />

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs tabular-nums">
            <div className="p-2.5 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937]">
              <div className="text-[10px] text-[#64748B] dark:text-[#9CA3AF]">Partitions</div>
              <strong>6 (sale_id)</strong>
            </div>
            <div className="p-2.5 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937]">
              <div className="text-[10px] text-[#64748B] dark:text-[#9CA3AF]">Consumer Group</div>
              <strong className="truncate block">order-workers</strong>
            </div>
            <div className="p-2.5 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937]">
              <div className="text-[10px] text-[#64748B] dark:text-[#9CA3AF]">Avg Delivery</div>
              <strong className="text-[#2563EB] dark:text-[#3B82F6]">2.8 ms</strong>
            </div>
            <div className="p-2.5 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937]">
              <div className="text-[10px] text-[#64748B] dark:text-[#9CA3AF]">Consumer Lag</div>
              <strong className="text-[#059669] dark:text-[#10B981]">0 msgs</strong>
            </div>
          </div>
        </section>

        {/* 3. PostgreSQL 19 (Orders DB) */}
        <section className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-sm">
              <HardDrive className="w-4 h-4 text-[#2563EB] dark:text-[#3B82F6]" />
              <span>PostgreSQL 19 (Orders DB)</span>
              <GraphInfo
                title="PostgreSQL ACID Ledger"
                description="Stores durable PENDING_PAYMENT, CONFIRMED, and EXPIRED order records written asynchronously by flashstream-worker."
                formula="0 hot-path row locks (SELECT FOR UPDATE bypassed)"
              />
            </div>
            <span className="px-2 py-0.5 rounded font-mono text-[11px] font-bold bg-[#059669]/15 text-[#059669] dark:text-[#10B981]">
              3.1ms Write · UP
            </span>
          </div>

          <AreaLineChart
            labels={timeLabels}
            height={210}
            unit="ms"
            series={[
              { name: 'Write Latency', color: '#3B82F6', values: [4.2, 3.8, 3.5, 3.0, 3.2, 3.1] },
              { name: 'Hikari Active', color: '#10B981', values: [2, 3, 5, 4, 4, 4] },
            ]}
          />

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <GaugeRing label="Hikari Pool" value={20} color="#3B82F6" detail="4 of 20 HikariCP connections active." />
            <div className="p-2.5 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-mono text-[11px]">
              <div className="text-[#64748B] dark:text-[#9CA3AF]">Confirmed</div>
              <strong className="text-[#2563EB] dark:text-[#3B82F6]">{confirmedCount}</strong>
            </div>
            <div className="p-2.5 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-mono text-[11px]">
              <div className="text-[#64748B] dark:text-[#9CA3AF]">Pending Holds</div>
              <strong>{activeHolds}</strong>
            </div>
            <div className="p-2.5 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-mono text-[11px]">
              <div className="text-[#64748B] dark:text-[#9CA3AF]">Row Locks</div>
              <strong className="text-[#059669] dark:text-[#10B981]">0</strong>
            </div>
          </div>
        </section>

        {/* 4. Java 25 Services (Gateway / API / Worker) */}
        <section className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-sm">
              <Cpu className="w-4 h-4 text-[#059669] dark:text-[#10B981]" />
              <span>Java 25 Services (Virtual Threads)</span>
              <GraphInfo
                title="JVM Virtual Threads & Resilience"
                description="Monitors Java 25 Project Loom virtual thread concurrency, heap/CPU saturation against the 85% load-shedding threshold, and Resilience4j circuit state."
                formula="Load Shedding triggers HTTP 503 if CPU/Heap > 85%"
              />
            </div>
            <span
              className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold ${
                servicesHealthy
                  ? 'bg-[#059669]/15 text-[#059669] dark:text-[#10B981]'
                  : 'bg-[#DC2626]/15 text-[#DC2626] dark:text-[#EF4444]'
              }`}
            >
              1,284 VTs · {servicesHealthy ? 'UP' : 'DOWN'}
            </span>
          </div>

          <AreaLineChart
            labels={timeLabels}
            height={210}
            unit="%"
            threshold={{ value: 85, label: 'Load Shedding 85%', color: '#EF4444' }}
            series={[
              { name: 'JVM Heap %', color: '#3B82F6', values: [28, 30, 34, 31, 32, 31] },
              { name: 'CPU Load %', color: '#10B981', values: [12, 16, 22, 18, 19, 18] },
            ]}
          />

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <GaugeRing label="CPU Load" value={18} color="#10B981" detail="Load-shedding threshold: 85%." />
            <GaugeRing label="JVM Heap" value={31} color="#3B82F6" detail="Heap threshold: 85%." />
            <div className="p-2.5 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-mono text-[11px]">
              <div className="text-[#64748B] dark:text-[#9CA3AF]">Circuit Breaker</div>
              <strong className="text-[#059669] dark:text-[#10B981]">CLOSED</strong>
            </div>
            <div className="p-2.5 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-mono text-[11px]">
              <div className="text-[#64748B] dark:text-[#9CA3AF]">429 Drops</div>
              <strong className="text-[#D97706] dark:text-[#F59E0B]">{tokenBucketDrops}</strong>
            </div>
          </div>
        </section>
      </div>

      {/* Host & Process Matrix Table */}
      <section className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] p-4 space-y-2.5">
        <h3 className="font-bold text-base flex items-center gap-2">
          <Server className="w-4 h-4 text-[#2563EB] dark:text-[#3B82F6]" />
          <span>Distributed Node &amp; Process Matrix</span>
        </h3>
        <div className="overflow-x-auto rounded border border-[#E2E8F0] dark:border-[#1F2937] bg-[#F8FAFC] dark:bg-[#0B0F17]">
          <table className="w-full text-left font-mono text-xs sm:text-sm tabular-nums border-collapse">
            <thead className="border-b border-[#E2E8F0] dark:border-[#1F2937] text-[#64748B] dark:text-[#9CA3AF]">
              <tr>
                <th className="py-2 px-3">Node / Process</th>
                <th className="py-2 px-3">Role</th>
                <th className="py-2 px-3">CPU</th>
                <th className="py-2 px-3">Memory</th>
                <th className="py-2 px-3">Concurrency</th>
                <th className="py-2 px-3">P95</th>
                <th className="py-2 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1F2937]">
              {hostNodes.map((n) => (
                <tr key={n.node}>
                  <td className="py-1.5 px-3 font-semibold">{n.node}</td>
                  <td className="py-1.5 px-3 text-[#64748B] dark:text-[#9CA3AF] font-sans">{n.role}</td>
                  <td className="py-1.5 px-3">{n.cpu}</td>
                  <td className="py-1.5 px-3">{n.mem}</td>
                  <td className="py-1.5 px-3">{n.threads}</td>
                  <td className="py-1.5 px-3 text-[#2563EB] dark:text-[#3B82F6]">{n.p95}</td>
                  <td className="py-1.5 px-3">
                    <span
                      className={`px-1.5 py-0.5 rounded font-bold ${
                        n.status === 'HEALTHY'
                          ? 'bg-[#059669]/15 text-[#059669] dark:text-[#10B981]'
                          : 'bg-[#DC2626]/15 text-[#DC2626] dark:text-[#EF4444]'
                      }`}
                    >
                      {n.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bottom Strip: 30s Fallback Expiration Sweep Log */}
      <section className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-base flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-[#2563EB] dark:text-[#3B82F6]" />
            <span>30s Fallback Expiration Sweep Log (`CompensationService`)</span>
          </h3>
          <span className="font-mono text-xs text-[#64748B] dark:text-[#9CA3AF]">
            Schedule: fixedDelay = 30,000ms
          </span>
        </div>

        <div className="overflow-x-auto rounded border border-[#E2E8F0] dark:border-[#1F2937] bg-[#F8FAFC] dark:bg-[#0B0F17]">
          <table className="w-full text-left font-mono text-xs sm:text-sm tabular-nums border-collapse">
            <thead className="border-b border-[#E2E8F0] dark:border-[#1F2937] text-[#64748B] dark:text-[#9CA3AF]">
              <tr>
                <th className="py-2 px-3">Last Run Time</th>
                <th className="py-2 px-3">Duration</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 px-3">Orphaned Holds</th>
                <th className="py-2 px-3">Expired Reclaimed</th>
                <th className="py-2 px-3">Stock Restored</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1F2937]">
              {sweepLogs.map((s) => (
                <tr key={s.id}>
                  <td className="py-1.5 px-3">{s.runTime}</td>
                  <td className="py-1.5 px-3">{s.durationMs}ms</td>
                  <td className="py-1.5 px-3">
                    <span className="px-1.5 py-0.5 rounded bg-[#059669]/15 text-[#059669] dark:text-[#10B981] font-bold">
                      {s.status}
                    </span>
                  </td>
                  <td className="py-1.5 px-3">{s.orphanedDetected}</td>
                  <td className="py-1.5 px-3">{s.reclaimed}</td>
                  <td className="py-1.5 px-3 text-[#059669] dark:text-[#10B981] font-semibold">+{s.stockRestored}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
