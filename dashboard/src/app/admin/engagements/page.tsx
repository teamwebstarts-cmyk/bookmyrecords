"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BriefcaseBusiness, Plus } from "lucide-react";
import { useStore } from "@/lib/store";
import { Badge, Button, Card, EmptyState, PageHeader, Pills, ProgressBar, SearchInput, Select, Table, Td, Th } from "@/components/ui";
import { AssignServiceModal } from "@/components/admin-modals";
import { EngBadge } from "@/components/shared";
import type { EngagementStatus } from "@/lib/types";
import { ENG_STATUS, engProgress, fmtDate, inr } from "@/lib/utils";

export default function EngagementsPage() {
  const { db } = useStore();
  const router = useRouter();
  const [status, setStatus] = useState<"all" | EngagementStatus>("all");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [open, setOpen] = useState(false);

  const rows = useMemo(
    () =>
      db.engagements.filter((e) => {
        const c = db.clients.find((x) => x.id === e.clientId);
        const s = db.services.find((x) => x.id === e.serviceId);
        const hit = !q || `${c?.name} ${c?.company} ${s?.name}`.toLowerCase().includes(q.toLowerCase());
        return hit && (status === "all" || e.status === status) && (cat === "all" || s?.category === cat);
      }),
    [db, q, status, cat],
  );

  return (
    <>
      <PageHeader title="Engagements" subtitle="Every service assigned to a client, in one place." actions={<Button onClick={() => setOpen(true)}><Plus size={16} /> New engagement</Button>} />
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 p-4">
          <Pills
            value={status}
            onChange={setStatus}
            options={[
              { id: "all", label: "All", count: db.engagements.length },
              ...(Object.keys(ENG_STATUS) as EngagementStatus[]).map((k) => ({ id: k, label: ENG_STATUS[k].label, count: db.engagements.filter((e) => e.status === k).length })),
            ]}
          />
          <div className="flex gap-2">
            <Select value={cat} onChange={(e) => setCat(e.target.value)} className="!w-auto">
              <option value="all">All categories</option>
              {Array.from(new Set(db.services.map((s) => s.category))).map((c) => <option key={c}>{c}</option>)}
            </Select>
            <SearchInput value={q} onChange={setQ} placeholder="Search client or service…" />
          </div>
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={<BriefcaseBusiness size={22} />} title="No engagements match" />
        ) : (
          <Table>
            <thead><tr><Th>Client</Th><Th>Service</Th><Th>Status</Th><Th>Progress</Th><Th>Partner</Th><Th>Amount</Th></tr></thead>
            <tbody>
              {rows.map((e) => {
                const c = db.clients.find((x) => x.id === e.clientId);
                const s = db.services.find((x) => x.id === e.serviceId);
                const p = db.partners.find((x) => x.id === e.partnerId);
                return (
                  <tr key={e.id} className="cursor-pointer hover:bg-surface/70" onClick={() => router.push(`/admin/engagements/${e.id}`)}>
                    <Td><Link href={`/admin/clients/${c?.id}`} onClick={(ev) => ev.stopPropagation()} className="font-semibold hover:text-brand">{c?.name}</Link><p className="text-xs text-slate-500">{c?.company}</p></Td>
                    <Td><p className="font-medium">{s?.name}</p><div className="mt-0.5 flex gap-1.5"><Badge tone="info">{s?.category}</Badge>{s?.kind === "recurring" && <Badge tone="purple">Recurring</Badge>}</div></Td>
                    <Td><EngBadge status={e.status} /></Td>
                    <Td className="w-40"><ProgressBar value={engProgress(e, s)} /><p className="mt-1 text-[11px] text-slate-400">Since {fmtDate(e.startedOn)}</p></Td>
                    <Td>{p ? <span className="text-sm">{p.name}</span> : <span className="text-slate-400">—</span>}</Td>
                    <Td className="font-medium">{inr(e.amount)}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
      <AssignServiceModal open={open} onClose={() => setOpen(false)} onAssigned={(id) => router.push(`/admin/engagements/${id}`)} />
    </>
  );
}
