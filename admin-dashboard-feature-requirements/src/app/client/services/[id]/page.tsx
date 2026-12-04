"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CreditCard, Download, FileText, Lock, MessageCircle, Phone } from "lucide-react";
import { useStore } from "@/lib/store";
import { Badge, Button, Card, CardHeader, EmptyState, FileChip, Modal, PageHeader, ProgressBar, useToast } from "@/components/ui";
import { EngBadge, PaymentRow, ProcessStepper, Timeline } from "@/components/shared";
import { FormRenderer } from "@/components/FormRenderer";
import { engProgress, fmtDate, inr } from "@/lib/utils";

export default function ClientServicePage() {
  const { id } = useParams<{ id: string }>();
  const { db, user, markPaid } = useStore();
  const toast = useToast();
  const [payId, setPayId] = useState<string | null>(null);
  const eng = db.engagements.find((e) => e.id === id && e.clientId === user?.id);
  const svc = db.services.find((s) => s.id === eng?.serviceId);
  if (!eng || !svc) return <Card><EmptyState icon={<Lock size={22} />} title="Service not found" text="This service isn't linked to your account." action={<Link href="/client" className="font-semibold text-brand">Back to my services</Link>} /></Card>;

  const pays = db.payments.filter((p) => p.engagementId === eng.id);
  const paid = pays.filter((p) => p.status === "paid").reduce((n, p) => n + p.amount, 0);
  const balance = Math.max(0, eng.amount - paid);
  const outputs = db.tasks.filter((t) => t.engagementId === eng.id).flatMap((t) => t.outputs);
  const pending = pays.find((p) => p.id === payId);

  return (
    <>
      <PageHeader
        back={{ href: "/client", label: "My services" }}
        title={svc.name}
        subtitle={<span className="flex flex-wrap items-center gap-2"><EngBadge status={eng.status} client /> · Started {fmtDate(eng.startedOn)} · Expected in ~{svc.tatDays} days</span>}
      />
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Documents & details" subtitle="Fill each step. Your progress is saved automatically." icon={<FileText size={16} />} />
            <div className="p-5"><FormRenderer service={svc} engagement={eng} /></div>
          </Card>
          {outputs.length > 0 && (
            <Card>
              <CardHeader title="Your deliverables" icon={<Download size={16} />} />
              <div className="space-y-2 p-5">{outputs.map((o) => <div key={o.name} className="flex items-center justify-between rounded-xl border border-line p-3"><FileChip name={o.name} sizeKb={240} /><Button size="sm" variant="secondary" onClick={() => toast("Download started (mock)")}><Download size={14} /> Download</Button></div>)}</div>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Progress" subtitle={`${engProgress(eng, svc)}% complete`} />
            <div className="p-5"><ProgressBar value={engProgress(eng, svc)} className="mb-5" /><ProcessStepper service={svc} engagement={eng} /></div>
          </Card>

          <Card>
            <CardHeader title="Payments" icon={<CreditCard size={16} />} />
            <div className="grid grid-cols-3 gap-2 border-b border-line/70 px-5 py-3 text-center">
              {[["Total", inr(eng.amount)], ["Paid", inr(paid)], ["Balance", inr(balance)]].map(([l, v]) => <div key={l}><p className="text-[11px] text-slate-500">{l}</p><p className="font-display text-lg text-navy">{v}</p></div>)}
            </div>
            <div className="space-y-2 p-4">
              {pays.map((p) => <PaymentRow key={p.id} p={p} actions={p.status === "pending" && <Button size="sm" onClick={() => setPayId(p.id)}>Pay now</Button>} />)}
              {!pays.length && <p className="text-center text-sm text-slate-500">No payment records.</p>}
            </div>
          </Card>

          <Card>
            <CardHeader title="Updates" />
            <div className="max-h-80 overflow-y-auto p-5 scroll-thin"><Timeline events={eng.timeline.filter((t) => t.actor !== "System" || true)} /></div>
          </Card>

          <Card className="bg-gradient-to-br from-brand-50 to-white p-5">
            <p className="font-semibold text-navy">Need help?</p>
            <p className="mt-1 text-xs text-slate-500">Your advisor can clear any doubt about this service.</p>
            <div className="mt-3 flex gap-2">
              <a href="tel:+919669693315"><Button size="sm" variant="secondary"><Phone size={14} /> Call</Button></a>
              <Link href="/client/messages"><Button size="sm"><MessageCircle size={14} /> Chat</Button></Link>
            </div>
          </Card>
        </div>
      </div>

      <Modal
        open={!!pending}
        onClose={() => setPayId(null)}
        size="sm"
        title="Complete payment"
        subtitle="Secure payment gateway (simulated)"
        footer={<><Button variant="secondary" onClick={() => setPayId(null)}>Cancel</Button><Button onClick={() => { if (pending) { markPaid(pending.id, "ONLINE-" + Date.now().toString().slice(-6)); toast("Payment successful. Thank you!"); } setPayId(null); }}>Pay {pending ? inr(pending.amount) : ""}</Button></>}
      >
        <div className="rounded-xl bg-surface p-4 text-sm">
          <p className="text-slate-500">Paying for</p>
          <p className="font-semibold">{svc.name}</p>
          <p className="font-display mt-2 text-3xl text-navy">{pending ? inr(pending.amount) : ""}</p>
          <Badge tone="info" className="mt-2">UPI · Cards · Net banking</Badge>
        </div>
      </Modal>
    </>
  );
}
