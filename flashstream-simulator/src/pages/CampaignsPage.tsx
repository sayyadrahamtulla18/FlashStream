import { useMemo, useState } from 'react';
import { AlertTriangle, Database, Plus, Search, Trash2, X } from 'lucide-react';
import { CampaignRecord } from '../types';

interface CampaignsPageProps {
  campaigns: CampaignRecord[];
  onSeedCampaign: (updated: CampaignRecord) => Promise<void>;
  onFlushCampaign: (saleId: string) => void;
  onCreateCampaign: (created: CampaignRecord) => void;
  onViewTelemetry: (saleId: string) => void;
}

export function CampaignsPage({
  campaigns,
  onSeedCampaign,
  onFlushCampaign,
  onCreateCampaign,
  onViewTelemetry,
}: CampaignsPageProps) {
  const [search, setSearch] = useState('');
  const [drawerCampaign, setDrawerCampaign] = useState<CampaignRecord | null>(null);
  const [isNewMode, setIsNewMode] = useState(false);

  // Drawer form state
  const [formSaleId, setFormSaleId] = useState('');
  const [formStock, setFormStock] = useState(100);
  const [formPrice, setFormPrice] = useState('299.99');
  const [formWindow, setFormWindow] = useState(3600);
  const [formResTtl, setFormResTtl] = useState(300);
  const [formBatchRate, setFormBatchRate] = useState(500);
  const [formIdempotency, setFormIdempotency] = useState(true);
  const [saving, setSaving] = useState(false);

  function openSeedDrawer(c: CampaignRecord) {
    setIsNewMode(false);
    setDrawerCampaign(c);
    setFormSaleId(c.saleId);
    setFormStock(c.initialStock);
    setFormPrice(c.unitPrice);
    setFormWindow(c.ttlWindowSeconds);
    setFormResTtl(c.reservationTtlSeconds);
    setFormBatchRate(c.batchAdmissionRate);
    setFormIdempotency(c.idempotencyEnabled);
  }

  function openNewDrawer() {
    const newRecord: CampaignRecord = {
      saleId: `FS-2026-D${campaigns.length + 1}`,
      productId: 'PRD-9902-X1',
      status: 'SCHEDULED',
      initialStock: 250,
      availableStock: 250,
      activeHolds: 0,
      confirmedOrders: 0,
      unitPrice: '299.99',
      ttlWindowSeconds: 3600,
      reservationTtlSeconds: 300,
      batchAdmissionRate: 500,
      idempotencyEnabled: true,
    };
    setIsNewMode(true);
    setDrawerCampaign(newRecord);
    setFormSaleId(newRecord.saleId);
    setFormStock(newRecord.initialStock);
    setFormPrice(newRecord.unitPrice);
    setFormWindow(newRecord.ttlWindowSeconds);
    setFormResTtl(newRecord.reservationTtlSeconds);
    setFormBatchRate(newRecord.batchAdmissionRate);
    setFormIdempotency(newRecord.idempotencyEnabled);
  }

  async function handleSubmitSeed(e: React.FormEvent) {
    e.preventDefault();
    if (!drawerCampaign) return;
    setSaving(true);
    const updated: CampaignRecord = {
      ...drawerCampaign,
      saleId: formSaleId.trim() || drawerCampaign.saleId,
      status: 'ACTIVE',
      initialStock: formStock,
      availableStock: formStock,
      activeHolds: 0,
      unitPrice: formPrice,
      ttlWindowSeconds: formWindow,
      reservationTtlSeconds: formResTtl,
      batchAdmissionRate: formBatchRate,
      idempotencyEnabled: formIdempotency,
    };
    if (isNewMode) {
      onCreateCampaign(updated);
    }
    await onSeedCampaign(updated);
    setSaving(false);
    setDrawerCampaign(null);
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return campaigns;
    return campaigns.filter(
      (c) =>
        c.saleId.toLowerCase().includes(q) ||
        c.productId.toLowerCase().includes(q) ||
        c.status.toLowerCase().includes(q)
    );
  }, [campaigns, search]);

  const activeCount = campaigns.filter((c) => c.status === 'ACTIVE').length;
  const totalCached = campaigns.reduce((acc, c) => acc + c.availableStock, 0);
  const totalHolds = campaigns.reduce((acc, c) => acc + c.activeHolds, 0);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-[#64748B] dark:text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search campaigns by ID, SKU, status..."
            className="w-full pl-9 pr-3 py-2 rounded-md bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] text-xs focus:outline-none focus:border-[#2563EB] dark:focus:border-[#3B82F6]"
          />
        </div>
        <button
          type="button"
          onClick={openNewDrawer}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Flash Sale</span>
        </button>
      </div>

      {/* Compact Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] px-4 py-3 flex items-center justify-between">
          <span className="text-xs text-[#64748B] dark:text-[#9CA3AF]">Active Campaigns</span>
          <strong className="font-mono text-base tabular-nums text-[#059669] dark:text-[#10B981]">{activeCount}</strong>
        </div>
        <div className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] px-4 py-3 flex items-center justify-between">
          <span className="text-xs text-[#64748B] dark:text-[#9CA3AF]">Total Cached Inventory</span>
          <strong className="font-mono text-base tabular-nums">{totalCached}</strong>
        </div>
        <div className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] px-4 py-3 flex items-center justify-between">
          <span className="text-xs text-[#64748B] dark:text-[#9CA3AF]">Total Active Holds</span>
          <strong className="font-mono text-base tabular-nums text-[#D97706] dark:text-[#F59E0B]">{totalHolds}</strong>
        </div>
      </div>

      {/* Campaigns Table */}
      <div className="rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead className="bg-[#F8FAFC] dark:bg-[#0B0F17] text-[#64748B] dark:text-[#9CA3AF] border-b border-[#E2E8F0] dark:border-[#1F2937]">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Campaign</th>
                <th className="py-2.5 px-4 font-semibold">Status</th>
                <th className="py-2.5 px-4 font-semibold text-right">Initial</th>
                <th className="py-2.5 px-4 font-semibold text-right">Available</th>
                <th className="py-2.5 px-4 font-semibold text-right">Holds</th>
                <th className="py-2.5 px-4 font-semibold text-right">Confirmed</th>
                <th className="py-2.5 px-4 font-semibold text-right">Unit Price</th>
                <th className="py-2.5 px-4 font-semibold text-right">TTL Window</th>
                <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1F2937] font-mono tabular-nums">
              {filtered.map((c) => (
                <tr key={c.saleId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 px-4">
                    <div className="font-semibold text-[#0F172A] dark:text-[#F9FAFB]">{c.saleId}</div>
                    <div className="text-[11px] text-[#64748B] dark:text-[#9CA3AF]">{c.productId}</div>
                  </td>
                  <td className="py-2.5 px-4">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                        c.status === 'ACTIVE'
                          ? 'bg-[#059669]/10 text-[#059669] dark:text-[#10B981]'
                          : c.status === 'SCHEDULED'
                            ? 'bg-[#D97706]/10 text-[#D97706] dark:text-[#F59E0B]'
                            : 'bg-slate-500/10 text-[#64748B] dark:text-[#9CA3AF]'
                      }`}
                    >
                      {c.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right">{c.initialStock}</td>
                  <td className="py-2.5 px-4 text-right text-[#059669] dark:text-[#10B981] font-semibold">
                    {c.availableStock}
                  </td>
                  <td className="py-2.5 px-4 text-right text-[#D97706] dark:text-[#F59E0B]">{c.activeHolds}</td>
                  <td className="py-2.5 px-4 text-right text-[#2563EB] dark:text-[#3B82F6]">{c.confirmedOrders}</td>
                  <td className="py-2.5 px-4 text-right">${c.unitPrice}</td>
                  <td className="py-2.5 px-4 text-right">{c.ttlWindowSeconds}s</td>
                  <td className="py-2.5 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5 font-sans">
                      <button
                        type="button"
                        onClick={() => openSeedDrawer(c)}
                        className="px-2 py-1 rounded border border-[#E2E8F0] dark:border-[#1F2937] hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold cursor-pointer"
                      >
                        Seed
                      </button>
                      <button
                        type="button"
                        onClick={() => onFlushCampaign(c.saleId)}
                        className="px-2 py-1 rounded border border-[#E2E8F0] dark:border-[#1F2937] hover:text-[#DC2626] dark:hover:text-[#EF4444] text-[11px] font-semibold cursor-pointer"
                      >
                        Flush
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewTelemetry(c.saleId)}
                        className="px-2 py-1 rounded bg-[#2563EB]/10 text-[#2563EB] dark:text-[#3B82F6] text-[11px] font-semibold cursor-pointer"
                      >
                        View Telemetry
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Slide-Over Seeding Drawer */}
      {drawerCampaign && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="w-full max-w-md bg-white dark:bg-[#111827] border-l border-[#E2E8F0] dark:border-[#1F2937] h-full flex flex-col justify-between p-6 overflow-y-auto">
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-[#1F2937] pb-3">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#2563EB] dark:text-[#3B82F6]" />
                  <h2 className="text-sm font-bold">
                    {isNewMode ? 'Create & Seed Flash Sale' : `Seed Campaign: ${drawerCampaign.saleId}`}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerCampaign(null)}
                  className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-start gap-2.5 p-3 rounded-md bg-[#D97706]/10 border border-[#D97706]/30 text-xs text-[#D97706] dark:text-[#F59E0B]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Seeding overwrites existing Redis keys (`stock`, `meta`, `claimed_users`, and waiting room ZSET) for this campaign.
                </span>
              </div>

              <form id="seed-drawer-form" onSubmit={handleSubmitSeed} className="space-y-3.5 text-xs">
                {isNewMode && (
                  <label className="block space-y-1">
                    <span className="text-[#64748B] dark:text-[#9CA3AF]">Campaign ID</span>
                    <input
                      type="text"
                      value={formSaleId}
                      onChange={(e) => setFormSaleId(e.target.value)}
                      className="w-full px-3 py-2 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-mono"
                    />
                  </label>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-[#64748B] dark:text-[#9CA3AF]">Initial Stock</span>
                    <input
                      type="number"
                      min={1}
                      value={formStock}
                      onChange={(e) => setFormStock(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[#64748B] dark:text-[#9CA3AF]">Unit Price ($)</span>
                    <input
                      type="text"
                      value={formPrice}
                      onChange={(e) => setFormPrice(e.target.value)}
                      className="w-full px-3 py-2 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-mono"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-[#64748B] dark:text-[#9CA3AF]">Sale Window (s)</span>
                    <input
                      type="number"
                      min={30}
                      value={formWindow}
                      onChange={(e) => setFormWindow(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[#64748B] dark:text-[#9CA3AF]">Reservation TTL (s)</span>
                    <input
                      type="number"
                      min={30}
                      value={formResTtl}
                      onChange={(e) => setFormResTtl(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-mono"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-[#64748B] dark:text-[#9CA3AF]">Batch Admission Rate (/sec)</span>
                  <input
                    type="number"
                    min={10}
                    value={formBatchRate}
                    onChange={(e) => setFormBatchRate(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] font-mono"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded bg-[#F8FAFC] dark:bg-[#0B0F17] border border-[#E2E8F0] dark:border-[#1F2937] cursor-pointer">
                  <span>Idempotency Enforcement (Redis SISMEMBER)</span>
                  <input
                    type="checkbox"
                    checked={formIdempotency}
                    onChange={(e) => setFormIdempotency(e.target.checked)}
                    className="accent-[#2563EB]"
                  />
                </label>
              </form>
            </div>

            <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#1F2937] flex flex-col gap-2">
              <button
                type="submit"
                form="seed-drawer-form"
                disabled={saving}
                className="w-full py-2.5 rounded-md bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Seeding Redis Lua State…' : 'Seed Redis Lua State'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlushCampaign(drawerCampaign.saleId);
                  setDrawerCampaign(null);
                }}
                className="w-full py-2 rounded-md border border-[#DC2626]/40 text-[#DC2626] dark:text-[#EF4444] hover:bg-[#DC2626]/10 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Flush Campaign Cache</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
