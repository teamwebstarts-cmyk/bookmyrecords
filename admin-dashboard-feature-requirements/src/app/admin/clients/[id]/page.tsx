"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Building2, CheckCheck, MapPin, Mail, MessageSquare, Pencil, Phone, Plus } from "lucide-react";
import { useStore } from "@/lib/store";
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, PageHeader, ProgressBar, Tabs, Textarea, useToast } from "@/components/ui";
import { AssignServiceModal, ClientFormModal } from "@/components/admin-modals";
import { CompBadge, DocBadge, DueChip, EngBadge, PaymentRow } from "@/components/shared";
import { docProgress, engProgress, fmtDate, inr } from "@/lib/utils";

type Tab = "overview" | "services" | "documents" | "compliance" | "payments" | "notes";

export default function ClientDetail() {
  const { id } = useParams<{ id: string }>();
  const { db, updateClient, markPaid } = useStore();
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("overview");
  const [edit, setEdit] = useState(false);
  const [assign, setAssign] = useState(false);
  const client = db.clients.find((c) => c.id === id);
  const [notes, setNotes] = useState<string | null>(null);

  if (!client)
    return <EmptyState icon={<Building2 size={22} />} title="Client not found" action={<Button onClick={() => router.push("/admin/clients")}>Back to clients</Button>} />;

  const engs = db.engagements.filter((e) => e.clientId === id);
  const pays = db.payments.filter((p) => p.clientId === id);
  const comps = db.compliance.filter((c) => c.clientId === id).sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  const billed = engs.reduce((n, e) => n + e.amount, 0);
  const paid = pays.filter((p) => p.status === "paid").reduce((n, p) => n + p.amount, 0);
  const nextDue = comps.find((c) => c.status !== "filed");
  const sv = (sid: string) => db.services.find((s) => s.id === sid);
  const docs = engs.flatMap((e) =>
    (sv(e.serviceId)?.fields ?? [])
      .filter((f) => f.type === "file" && e.files[f.id])
      .map((f) => ({ e, f, file: e.files[f.id] })),
  );

  return (
    <>
      <PageHeader
        back={{ href: "/admin/clients", label: "All clients" }}
        title={client.name}
        subtitle={`${client.company} · ${client.businessType}`}
        actions={
          <>
            <Button variant="secondary" onClick={() => router.push("/admin/messages")}><MessageSquare size={16} /> Message</Button>
            <Button variant="secondary" onClick={() => setEdit(true)}><Pencil size={16} /> Edit</Button>
            <Button onClick={() => setAssign(true)}><Plus size={16} /> Assign service</Button>
          </>
        }
      />

      <Card className="mb-6 overflow-hidden">
        <div className="flex flex-wrap items-center gap-5 p-5">
          <Avatar name={client.name} size={56} />
          <div className="grid flex-1 gap-x-8 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <span className="flex items-center gap-2 text-slate-600"><Mail size={15} className="text-brand" /> {client.email}</span>
            <span className="flex items-center gap-2 text-slate-600"><Phone size={15} className="text-brand" /> {client.phone}</span>
            <span className="flex items-center gap-2 text-slate-600"><MapPin size={15} className="text-brand" /> {client.city || "—"}</span>
            <span className="flex items-center gap-2 text-slate-600"><Building2 size={15} className="text-brand" /> {client.gstin || client.pan || "No GSTIN/PAN"}</span>
          </div>
          <div className="flex items-center gap-2">
            {client.portalAccess ? <Badge tone="success">Portal active</Badge> : <Badge>Portal paused</Badge>}
            <Button size="sm" variant="secondary" onClick={() => { updateClient(client.id, { portalAccess: !client.portalAccess }); toast("Access updated"); }}>
              {client.portalAccess ? "Pause" : "Resume"}
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-2 divide-x divide-line/70 border-t border-line/70 bg-surface/50 lg:grid-cols-4">
          {[
            ["Services", engs.length],
            ["Total billed", inr(billed)],
            ["Collected", inr(paid)],
            ["Balance due", inr(billed - paid > 0 ? billed - paid : 0)],
          ].map(([l, v]) => (
            <div key={l as string} className="px-5 py-3">
              <p className="text-xs text-slate-500">{l}</p>
              <p className="font-display text-2xl text-navy">{v}</p>
            </div>
          ))}
        </div>
      </Card>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "services", label: "Services", count: engs.length },
          { id: "documents", label: "Documents", count: docs.length },
          { id: "compliance", label: "Compliance", count: comps.length },
          { id: "payments", label: "Payments", count: pays.length },
          { id: "notes", label: "Notes" },
        ]}
      />

      {tab === "overview" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="Services" action={<Button size="sm" variant="ghost" onClick={() => setTab("services")}>View all</Button>} />
            <div className="divide-y divide-line/70">
              {engs.slice(0, 4).map((e) => (
                <Link key={e.id} href={`/admin/engagements/${e.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-surface">
                  <span className="text-sm font-medium">{sv(e.serviceId)?.name}</span>
                  <EngBadge status={e.status} />
                </Link>
              ))}
              {!engs.length && <EmptyState icon={<Plus size={20} />} title="No service assigned" text="Assign the first purchased service to activate this client's portal." action={<Button onClick={() => setAssign(true)}>Assign service</Button>} />}
            </div>
          </Card>
          <Card>
            <CardHeader title="Next compliance due" />
            <div className="p-5">
              {nextDue ? (
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">{sv(nextDue.serviceId)?.name} · {nextDue.period}</p>
                    <p className="text-xs text-slate-500">Due {fmtDate(nextDue.dueOn)}</p>
                  </div>
                  <div className="flex items-center gap-3"><DueChip dueOn={nextDue.dueOn} /><CompBadge item={nextDue} /></div>
                </div>
              ) : <p className="text-sm text-slate-500">No compliance services for this client.</p>}
            </div>
          </Card>
        </div>
      )}

      {tab === "services" && (
        <div className="grid gap-4 md:grid-cols-2">
          {engs.map((e) => {
            const s = sv(e.serviceId);
            const dp = docProgress(e, s);
            const ep = pays.filter((p) => p.engagementId === e.id);
            const due = ep.filter((p) => p.status === "pending").reduce((n, p) => n + p.amount, 0);
            return (
              <Link key={e.id} href={`/admin/engagements/${e.id}`}>
                <Card className="p-5 transition hover:-translate-y-0.5 hover:border-brand/40">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Badge tone="info">{s?.category}</Badge>
                      <p className="mt-2 font-semibold text-ink">{s?.name}</p>
                      <p className="text-xs text-slate-500">Started {fmtDate(e.startedOn)} · {inr(e.amount)}</p>
                    </div>
                    <EngBadge status={e.status} />
                  </div>
                  <ProgressBar value={engProgress(e, s)} className="mt-4" />
                  <div className="mt-2 flex justify-between text-xs text-slate-500">
                    <span>{dp.approved}/{dp.total} docs approved</span>
                    <span>{due ? <b className="text-amber-600">{inr(due)} due</b> : "Fully paid"}</span>
                  </div>
                </Card>
              </Link>
            );
          })}
          <button onClick={() => setAssign(true)} className="grid min-h-[150px] place-items-center rounded-[14px] border-2 border-dashed border-line text-sm font-semibold text-slate-500 transition hover:border-brand hover:text-brand">
            <span className="flex items-center gap-2"><Plus size={18} /> Assign another service</span>
          </button>
        </div>
      )}

      {tab === "documents" && (
        <Card>
          {docs.length ? (
            <div className="divide-y divide-line/70">
              {docs.map(({ e, f, file }) => (
                <Link key={e.id + f.id} href={`/admin/engagements/${e.id}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 hover:bg-surface">
                  <div>
                    <p className="text-sm font-medium">{f.label}</p>
                    <p className="text-xs text-slate-500">{sv(e.serviceId)?.name} · {file.name} · by {file.by}</p>
                  </div>
                  <DocBadge status={file.status} />
                </Link>
              ))}
            </div>
          ) : <EmptyState icon={<CheckCheck size={22} />} title="No documents uploaded yet" />}
        </Card>
      )}

      {tab === "compliance" && (
        <Card>
          {comps.length ? (
            <div className="divide-y divide-line/70">
              {comps.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                  <div>
                    <p className="text-sm font-medium">{sv(c.serviceId)?.name} · {c.period}</p>
                    <p className="text-xs text-slate-500">Due {fmtDate(c.dueOn)}{c.ackRef ? ` · ${c.ackRef}` : ""}</p>
                  </div>
                  <div className="flex items-center gap-3"><DueChip dueOn={c.dueOn} filed={c.status === "filed"} /><CompBadge item={c} /></div>
                </div>
              ))}
            </div>
          ) : <EmptyState icon={<CheckCheck size={22} />} title="No compliance items" text="Assign a recurring service (GST, accounting, ITR) to start tracking deadlines." />}
        </Card>
      )}

      {tab === "payments" && (
        <div className="space-y-3">
          {pays.map((p) => (
            <div key={p.id}>
              <p className="mb-1 text-xs font-medium text-slate-500">{sv(db.engagements.find((e) => e.id === p.engagementId)?.serviceId ?? "")?.name}</p>
              <PaymentRow p={p} actions={p.status === "pending" && <Button size="sm" variant="secondary" onClick={() => { markPaid(p.id); toast("Marked as paid"); }}>Mark paid</Button>} />
            </div>
          ))}
          {!pays.length && <Card><EmptyState icon={<CheckCheck size={22} />} title="No payments yet" /></Card>}
        </div>
      )}

      {tab === "notes" && (
        <Card className="p-5">
          <p className="mb-2 text-sm font-semibold">Internal notes <span className="font-normal text-slate-400">· not visible to the client</span></p>
          <Textarea rows={6} value={notes ?? client.notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="mt-3 flex justify-end">
            <Button onClick={() => { updateClient(client.id, { notes: notes ?? client.notes }); toast("Notes saved"); }}>Save notes</Button>
          </div>
        </Card>
      )}

      <ClientFormModal open={edit} onClose={() => setEdit(false)} client={client} />
      <AssignServiceModal open={assign} onClose={() => setAssign(false)} clientId={client.id} onAssigned={(eid) => router.push(`/admin/engagements/${eid}`)} />
    </>
  );
}
