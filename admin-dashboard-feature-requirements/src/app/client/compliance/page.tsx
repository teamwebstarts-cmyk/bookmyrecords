"use client";

import Link from "next/link";
import { CalendarClock, Upload } from "lucide-react";
import { useStore } from "@/lib/store";
import { Badge, Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { CompBadge, DueChip } from "@/components/shared";
import { compStatus, fmtDate } from "@/lib/utils";

export default function ClientCompliance() {
  const { db, user } = useStore();
  const items = db.compliance.filter((c) => c.clientId === user?.id).sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  const upcoming = items.filter((c) => c.status !== "filed");
  const filed = items.filter((c) => c.status === "filed").reverse();
  const svc = (id: string) => db.services.find((s) => s.id === id);

  const row = (c: (typeof items)[number]) => (
    <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <div>
        <p className="font-medium text-ink">{svc(c.serviceId)?.name}</p>
        <p className="text-xs text-slate-500">Period: {c.period} · Due {fmtDate(c.dueOn)}{c.ackRef ? ` · Ack: ${c.ackRef}` : ""}</p>
        {c.status === "docs_requested" && <Badge tone="warning" className="mt-1.5">Documents requested from you</Badge>}
      </div>
      <div className="flex items-center gap-3">
        <DueChip dueOn={c.dueOn} filed={c.status === "filed"} />
        <CompBadge item={c} />
        {c.status !== "filed" && (compStatus(c) === "overdue" || c.status === "docs_requested" || c.status === "upcoming") && (
          <Link href={`/client/services/${c.engagementId}`}><Button size="sm" variant="secondary"><Upload size={14} /> Share data</Button></Link>
        )}
      </div>
    </div>
  );

  return (
    <>
      <PageHeader title="Compliance calendar" subtitle="Filing deadlines for your recurring services. We remind you 7 days before." />
      <Card className="mb-6">
        <div className="border-b border-line/70 px-5 py-3 text-sm font-semibold">Upcoming & pending</div>
        <div className="divide-y divide-line/70">{upcoming.map(row)}</div>
        {!upcoming.length && <EmptyState icon={<CalendarClock size={22} />} title="No pending filings" text="If you purchase a compliance service (GST, accounting, ITR) deadlines will show here." />}
      </Card>
      {filed.length > 0 && (
        <Card>
          <div className="border-b border-line/70 px-5 py-3 text-sm font-semibold">Filed</div>
          <div className="divide-y divide-line/70">{filed.map(row)}</div>
        </Card>
      )}
    </>
  );
}
