"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Copy, Trash2, Wallet } from "lucide-react";
import { useStore } from "@/lib/store";
import { Badge, Button, Card, ConfirmModal, EmptyState, Field, Input, Modal, PageHeader, Pills, SearchInput, StatCard, Table, Td, Th, useToast } from "@/components/ui";
import { fmtDate, inr } from "@/lib/utils";

export default function PaymentsPage() {
  const { db, markPaid, deletePayment } = useStore();
  const toast = useToast();
  const [f, setF] = useState<"all" | "paid" | "pending">("all");
  const [q, setQ] = useState("");
  const [pay, setPay] = useState<string | null>(null);
  const [ref, setRef] = useState("");
  const [del, setDel] = useState<string | null>(null);

  const billed = db.engagements.reduce((n, e) => n + e.amount, 0);
  const collected = db.payments.filter((p) => p.status === "paid").reduce((n, p) => n + p.amount, 0);
  const outstanding = db.payments.filter((p) => p.status === "pending").reduce((n, p) => n + p.amount, 0);

  const rows = useMemo(
    () =>
      db.payments
        .filter((p) => (f === "all" || p.status === f))
        .filter((p) => {
          if (!q) return true;
          const c = db.clients.find((x) => x.id === p.clientId);
          const s = db.services.find((x) => x.id === db.engagements.find((e) => e.id === p.engagementId)?.serviceId);
          return `${c?.name} ${s?.name} ${p.ref ?? ""}`.toLowerCase().includes(q.toLowerCase());
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [db, f, q],
  );

  return (
    <>
      <PageHeader title="Payments" subtitle="Sales are closed offline — record what's been received and share links for the balance." />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Total billed" value={inr(billed)} icon={<Wallet size={16} />} />
        <StatCard label="Collected" value={inr(collected)} icon={<CheckCircle2 size={16} />} tone="green" hint={`${billed ? Math.round((collected / billed) * 100) : 0}% of billed`} />
        <StatCard label="Outstanding" value={inr(outstanding)} icon={<Wallet size={16} />} tone="gold" hint={`${db.payments.filter((p) => p.status === "pending").length} pending link(s)`} />
      </div>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 p-4">
          <Pills value={f} onChange={setF} options={[{ id: "all", label: "All", count: db.payments.length }, { id: "paid", label: "Paid" }, { id: "pending", label: "Pending" }]} />
          <SearchInput value={q} onChange={setQ} placeholder="Search client, service, ref…" />
        </div>
        {rows.length === 0 ? <EmptyState icon={<Wallet size={22} />} title="No payments found" /> : (
          <Table>
            <thead><tr><Th>Client</Th><Th>Service</Th><Th>Amount</Th><Th>Method</Th><Th>Status</Th><Th>Date</Th><Th className="text-right">Actions</Th></tr></thead>
            <tbody>
              {rows.map((p) => {
                const c = db.clients.find((x) => x.id === p.clientId);
                const e = db.engagements.find((x) => x.id === p.engagementId);
                const s = db.services.find((x) => x.id === e?.serviceId);
                return (
                  <tr key={p.id} className="hover:bg-surface/60">
                    <Td><Link href={`/admin/clients/${c?.id}`} className="font-semibold hover:text-brand">{c?.name}</Link></Td>
                    <Td><Link href={`/admin/engagements/${p.engagementId}`} className="hover:text-brand">{s?.name}</Link></Td>
                    <Td className="font-semibold">{inr(p.amount)}</Td>
                    <Td className="text-sm text-slate-600">{p.method}{p.ref && <p className="text-xs text-slate-400">{p.ref}</p>}</Td>
                    <Td><Badge tone={p.status === "paid" ? "success" : "warning"}>{p.status === "paid" ? "Paid" : "Pending"}</Badge></Td>
                    <Td className="text-sm text-slate-500">{fmtDate(p.paidOn ?? p.createdAt)}</Td>
                    <Td className="text-right">
                      <div className="flex justify-end gap-1">
                        {p.status === "pending" && (
                          <>
                            <Button size="sm" variant="ghost" title="Copy link" onClick={() => { navigator.clipboard?.writeText(p.link ?? ""); toast("Payment link copied"); }}><Copy size={14} /></Button>
                            <Button size="sm" variant="secondary" onClick={() => { setPay(p.id); setRef(""); }}>Mark paid</Button>
                          </>
                        )}
                        <Button size="sm" variant="ghost" className="hover:!text-red-600" onClick={() => setDel(p.id)}><Trash2 size={14} /></Button>
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
      <Modal open={!!pay} onClose={() => setPay(null)} size="sm" title="Mark as paid" footer={<><Button variant="secondary" onClick={() => setPay(null)}>Cancel</Button><Button onClick={() => { if (pay) { markPaid(pay, ref || undefined); toast("Payment recorded"); } setPay(null); }}>Confirm</Button></>}>
        <Field label="Transaction / reference no."><Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="UTR / UPI ref" /></Field>
      </Modal>
      <ConfirmModal open={!!del} onClose={() => setDel(null)} title="Delete payment record?" message="This removes the record from the ledger." onConfirm={() => { if (del) { deletePayment(del); toast("Payment deleted"); } }} />
    </>
  );
}
