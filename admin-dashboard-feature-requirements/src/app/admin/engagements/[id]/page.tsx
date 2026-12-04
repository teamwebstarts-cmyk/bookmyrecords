"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Check, ChevronLeft, ChevronRight, ClipboardEdit, ListPlus, Plus, Trash2, X } from "lucide-react";
import { useStore } from "@/lib/store";
import { Badge, Button, Card, CardHeader, ConfirmModal, EmptyState, Field, FileChip, FilePicker, Input, Modal, PageHeader, Select, Table, Td, Textarea, Th, useToast } from "@/components/ui";
import { DocBadge, EngBadge, PaymentRow, ProcessStepper, Timeline } from "@/components/shared";
import { FormRenderer } from "@/components/FormRenderer";
import { RejectModal } from "@/components/RejectModal";
import type { EngagementStatus, Payment } from "@/lib/types";
import { ENG_STATUS, fmtDate, inr, todayISO, addDays } from "@/lib/utils";

export default function EngagementDetail() {
  const { id } = useParams<{ id: string }>();
  const s = useStore();
  const { db } = s;
  const router = useRouter();
  const toast = useToast();
  const eng = db.engagements.find((e) => e.id === id);
  const [fillOpen, setFillOpen] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [rej, setRej] = useState<{ fieldId: string; label: string } | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);
  const [notes, setNotes] = useState<string | null>(null);

  if (!eng)
    return <EmptyState icon={<X size={22} />} title="Engagement not found" action={<Button onClick={() => router.push("/admin/engagements")}>Back</Button>} />;
  const svc = db.services.find((x) => x.id === eng.serviceId)!;
  const client = db.clients.find((c) => c.id === eng.clientId)!;
  const partner = db.partners.find((p) => p.id === eng.partnerId);
  const pays = db.payments.filter((p) => p.engagementId === eng.id);
  const paid = pays.filter((p) => p.status === "paid").reduce((n, p) => n + p.amount, 0);
  const tasks = db.tasks.filter((t) => t.engagementId === eng.id);

  return (
    <>
      <PageHeader
        back={{ href: `/admin/clients/${client.id}`, label: client.name }}
        title={svc.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <Link href={`/admin/clients/${client.id}`} className="font-medium text-brand hover:underline">{client.name}</Link>
            · {client.company} · Started {fmtDate(eng.startedOn)} <EngBadge status={eng.status} />
          </span>
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => setFillOpen(true)}><ClipboardEdit size={16} /> Fill form on behalf</Button>
            <Button variant="danger" onClick={() => setDelOpen(true)}><Trash2 size={16} /> Delete</Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader
              title="Progress"
              subtitle={`Step ${Math.min(eng.stage + 1, svc.process.length)} of ${svc.process.length} · ${svc.process[Math.min(eng.stage, svc.process.length - 1)]}`}
              action={
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" disabled={eng.stage === 0} onClick={() => s.setStage(eng.id, eng.stage - 1)}><ChevronLeft size={14} /> Back</Button>
                  <Button size="sm" disabled={eng.status === "completed"} onClick={() => { s.setStage(eng.id, eng.stage + 1); toast(eng.stage + 1 >= svc.process.length ? "Service marked completed" : "Moved to next step"); }}>
                    {eng.stage + 1 >= svc.process.length ? <>Complete <Check size={14} /></> : <>Next step <ChevronRight size={14} /></>}
                  </Button>
                </div>
              }
            />
            <div className="p-5"><ProcessStepper service={svc} engagement={eng} /></div>
          </Card>

          <Card>
            <CardHeader title="Documents & form data" subtitle="Approve or reject each item. When all required documents are approved the service starts automatically." />
            {svc.fields.length === 0 ? (
              <EmptyState icon={<ListPlus size={22} />} title="No form fields for this service" />
            ) : (
              <Table>
                <thead><tr><Th>Item</Th><Th>Value / file</Th><Th>Status</Th><Th className="text-right">Actions</Th></tr></thead>
                <tbody>
                  {svc.fields.map((f) => {
                    const file = eng.files[f.id];
                    return (
                      <tr key={f.id}>
                        <Td>
                          <p className="font-medium text-ink">{f.label}</p>
                          <p className="text-xs text-slate-400">{f.section}{f.required ? " · required" : " · optional"}</p>
                        </Td>
                        <Td>
                          {f.type === "file" ? (
                            file ? (
                              <div>
                                <FileChip name={file.name} sizeKb={file.sizeKb} />
                                <p className="mt-1 text-[11px] text-slate-400">by {file.by} · {fmtDate(file.at)}</p>
                                {file.status === "rejected" && file.note && <p className="mt-1 text-xs text-red-600">“{file.note}”</p>}
                              </div>
                            ) : <span className="text-slate-400">Not uploaded</span>
                          ) : (
                            <span className="text-sm">{eng.formData[f.id] || <span className="text-slate-400">—</span>}</span>
                          )}
                        </Td>
                        <Td>{f.type === "file" ? <DocBadge status={file?.status} /> : eng.formData[f.id] ? <Badge tone="success">Filled</Badge> : <Badge>Empty</Badge>}</Td>
                        <Td className="text-right">
                          {f.type === "file" && (
                            <div className="flex justify-end gap-1.5">
                              {file && file.status !== "approved" && <Button size="sm" variant="secondary" onClick={() => { s.reviewFile(eng.id, f.id, "approved"); toast("Approved"); }}><Check size={14} /> Approve</Button>}
                              {file && file.status !== "rejected" && <Button size="sm" variant="danger" onClick={() => setRej({ fieldId: f.id, label: f.label })}><X size={14} /></Button>}
                              <FilePicker replace={!!file} label="Upload" onPick={(x) => { s.uploadFile(eng.id, f.id, x); toast("Uploaded on behalf of client"); }} />
                            </div>
                          )}
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            )}
          </Card>

          <Card>
            <CardHeader title="Timeline" />
            <div className="p-5"><Timeline events={eng.timeline} /></div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="p-5">
            <Field label="Status">
              <Select value={eng.status} onChange={(e) => { s.setEngStatus(eng.id, e.target.value as EngagementStatus); toast("Status updated"); }}>
                {Object.entries(ENG_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </Select>
            </Field>
            <p className="mt-2 text-xs text-slate-500">Client sees: <b>{ENG_STATUS[eng.status].client}</b></p>
          </Card>

          <Card>
            <CardHeader title="Payments" action={<Button size="sm" variant="secondary" onClick={() => setPayOpen(true)}><Plus size={14} /> Add</Button>} />
            <div className="grid grid-cols-3 gap-2 border-b border-line/70 px-5 py-3 text-center">
              {[["Agreed", inr(eng.amount)], ["Paid", inr(paid)], ["Balance", inr(Math.max(0, eng.amount - paid))]].map(([l, v]) => (
                <div key={l}><p className="text-[11px] text-slate-500">{l}</p><p className="font-display text-lg text-navy">{v}</p></div>
              ))}
            </div>
            <div className="space-y-2 p-4">
              {pays.map((p) => (
                <PaymentRow key={p.id} p={p} actions={
                  <>
                    {p.status === "pending" && <Button size="sm" variant="secondary" onClick={() => { s.markPaid(p.id); toast("Marked as paid"); }}>Paid</Button>}
                    <Button size="sm" variant="ghost" className="hover:!text-red-600" onClick={() => s.deletePayment(p.id)}><Trash2 size={14} /></Button>
                  </>
                } />
              ))}
              {!pays.length && <p className="py-2 text-center text-sm text-slate-500">No payments recorded.</p>}
            </div>
          </Card>

          <Card>
            <CardHeader title="Partner & tasks" action={<Button size="sm" variant="secondary" onClick={() => setTaskOpen(true)}><Plus size={14} /> Task</Button>} />
            <div className="space-y-3 p-5">
              <p className="text-sm">{partner ? <>Assigned to <b>{partner.name}</b> <Badge tone="info">{partner.role}</Badge></> : <span className="text-slate-500">No partner assigned.</span>}</p>
              {tasks.map((t) => (
                <div key={t.id} className="rounded-xl bg-surface p-3 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium">{t.title}</p>
                    <Badge tone={t.status === "done" ? "success" : t.status === "in_progress" ? "purple" : "info"}>{t.status.replace("_", " ")}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{db.partners.find((p) => p.id === t.partnerId)?.name} · due {fmtDate(t.dueOn)}</p>
                  {t.outputs.map((o) => <div key={o.name} className="mt-1"><FileChip name={o.name} sizeKb={240} /></div>)}
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <p className="mb-2 text-sm font-semibold">Internal note</p>
            <Textarea rows={4} value={notes ?? eng.notes} onChange={(e) => setNotes(e.target.value)} placeholder="Visible to admin only" />
            <div className="mt-3 flex justify-end"><Button size="sm" onClick={() => { s.updateEngagement(eng.id, { notes: notes ?? eng.notes }); toast("Note saved"); }}>Save</Button></div>
          </Card>
        </div>
      </div>

      <Modal open={fillOpen} onClose={() => setFillOpen(false)} size="xl" title="Fill form on behalf of client" subtitle="Files you upload here are auto-approved.">
        <FormRenderer service={svc} engagement={eng} onDone={() => setFillOpen(false)} />
      </Modal>
      <RejectModal open={!!rej} onClose={() => setRej(null)} label={rej?.label} onReject={(r) => { if (rej) { s.reviewFile(eng.id, rej.fieldId, "rejected", r); toast("Rejected — client notified"); } }} />
      <ConfirmModal open={delOpen} onClose={() => setDelOpen(false)} title="Delete this engagement?" message="All its payments, compliance items, tasks and documents will be removed." onConfirm={() => { s.deleteEngagement(eng.id); toast("Engagement deleted"); router.push(`/admin/clients/${client.id}`); }} />
      <PaymentModal open={payOpen} onClose={() => setPayOpen(false)} onSave={(p) => { s.addPayment({ ...p, clientId: client.id, engagementId: eng.id }); toast("Payment added"); }} />
      <TaskModal open={taskOpen} onClose={() => setTaskOpen(false)} defaultTitle={`${svc.name} · ${client.name}`} defaultDue={addDays(todayISO(), svc.tatDays)} onSave={(t) => { s.createTask({ ...t, clientId: client.id, engagementId: eng.id }); toast("Task assigned to partner"); }} />
    </>
  );
}

function PaymentModal({ open, onClose, onSave }: { open: boolean; onClose: () => void; onSave: (p: Omit<Payment, "id" | "createdAt" | "clientId" | "engagementId">) => void }) {
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<Payment["method"]>("UPI");
  const [status, setStatus] = useState<Payment["status"]>("paid");
  const [ref, setRef] = useState("");
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Add payment" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!Number(amount)} onClick={() => { onSave({ amount: Number(amount), method, status, ref: ref || undefined }); setAmount(""); setRef(""); onClose(); }}>Save</Button></>}>
      <div className="space-y-4">
        <Field label="Amount (₹)" required><Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label="Status"><Select value={status} onChange={(e) => setStatus(e.target.value as Payment["status"])}><option value="paid">Received</option><option value="pending">Pending (generate link)</option></Select></Field>
        <Field label="Method"><Select value={method} onChange={(e) => setMethod(e.target.value as Payment["method"])}>{["UPI", "Bank transfer", "Payment link", "Cash", "Card"].map((m) => <option key={m}>{m}</option>)}</Select></Field>
        <Field label="Reference no."><Input value={ref} onChange={(e) => setRef(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

function TaskModal({ open, onClose, onSave, defaultTitle, defaultDue }: { open: boolean; onClose: () => void; onSave: (t: { partnerId: string; title: string; instructions: string; dueOn: string }) => void; defaultTitle: string; defaultDue: string }) {
  const { db } = useStore();
  const [partnerId, setPartnerId] = useState("");
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [dueOn, setDueOn] = useState("");
  return (
    <Modal open={open} onClose={onClose} title="Assign task to partner" subtitle="The partner only sees this engagement, not other clients." footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!partnerId} onClick={() => { onSave({ partnerId, title: title || defaultTitle, instructions: instructions || "Please handle as per checklist.", dueOn: dueOn || defaultDue }); setPartnerId(""); setTitle(""); setInstructions(""); setDueOn(""); onClose(); }}>Assign</Button></>}>
      <div className="space-y-4">
        <Field label="Partner" required><Select value={partnerId} onChange={(e) => setPartnerId(e.target.value)}><option value="">Choose…</option>{db.partners.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name} — {p.role}</option>)}</Select></Field>
        <Field label="Task title"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={defaultTitle} /></Field>
        <Field label="Instructions"><Textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="What should the partner do and upload?" /></Field>
        <Field label="Due date"><Input type="date" value={dueOn || defaultDue} onChange={(e) => setDueOn(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}
