"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, FileText, Repeat } from "lucide-react";
import { useStore } from "@/lib/store";
import { Badge, Button, Field, Input, Modal, Select, Textarea, Toggle, useToast } from "./ui";
import type { Client } from "@/lib/types";
import { cn, fileFields, inr, todayISO } from "@/lib/utils";

const BUSINESS_TYPES = [
  "Individual / Salaried",
  "Freelancer / Consultant",
  "Proprietorship",
  "Partnership Firm",
  "Private Limited Company",
  "LLP",
  "NRI",
  "NGO / Non-profit",
  "Others",
];

const emptyClient = {
  name: "",
  email: "",
  phone: "",
  company: "",
  businessType: "Proprietorship",
  city: "",
  gstin: "",
  pan: "",
  notes: "",
  portalAccess: true,
};

export function ClientFormModal({
  open,
  onClose,
  client,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  client?: Client;
  onSaved?: (id: string, isNew: boolean) => void;
}) {
  const { addClient, updateClient } = useStore();
  const toast = useToast();
  const [f, setF] = useState(emptyClient);
  const [err, setErr] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setF(client ? { ...emptyClient, ...client, gstin: client.gstin ?? "", pan: client.pan ?? "" } : emptyClient);
      setErr({});
    }
  }, [open, client]);

  const set = (k: keyof typeof emptyClient, v: string | boolean) => setF((p) => ({ ...p, [k]: v }));

  const save = () => {
    const e: Record<string, string> = {};
    if (!f.name.trim()) e.name = "Name is required";
    if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = "Enter a valid email";
    if (f.phone.replace(/\D/g, "").length < 8) e.phone = "Enter a valid phone number";
    setErr(e);
    if (Object.keys(e).length) return;
    const payload = { ...f, name: f.name.trim(), email: f.email.trim() };
    if (client) {
      const r = updateClient(client.id, payload);
      if (!r.ok) return setErr({ email: r.error });
      toast("Client updated");
      onSaved?.(client.id, false);
    } else {
      const r = addClient(payload);
      if (!r.ok) return setErr({ email: r.error });
      toast("Client added — now assign a service");
      onSaved?.(r.id, true);
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={client ? "Edit client" : "Add client"}
      subtitle="The email is the client's login ID — no password needed."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save}>{client ? "Save changes" : "Add client"}</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" required error={err.name}><Input value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
        <Field label="Email (login ID)" required error={err.email}><Input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} /></Field>
        <Field label="Phone" required error={err.phone}><Input value={f.phone} onChange={(e) => set("phone", e.target.value)} placeholder="+91" /></Field>
        <Field label="Company / business name"><Input value={f.company} onChange={(e) => set("company", e.target.value)} /></Field>
        <Field label="Business type" required>
          <Select value={f.businessType} onChange={(e) => set("businessType", e.target.value)}>
            {BUSINESS_TYPES.map((b) => <option key={b}>{b}</option>)}
          </Select>
        </Field>
        <Field label="City"><Input value={f.city} onChange={(e) => set("city", e.target.value)} /></Field>
        <Field label="GSTIN (optional)"><Input value={f.gstin} onChange={(e) => set("gstin", e.target.value.toUpperCase())} /></Field>
        <Field label="PAN (optional)"><Input value={f.pan} onChange={(e) => set("pan", e.target.value.toUpperCase())} /></Field>
        <Field label="Internal notes" className="sm:col-span-2" help="Never visible to the client.">
          <Textarea value={f.notes} onChange={(e) => set("notes", e.target.value)} />
        </Field>
        <div className="sm:col-span-2">
          <Toggle checked={f.portalAccess} onChange={(v) => set("portalAccess", v)} label="Portal access enabled" />
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */

export function AssignServiceModal({
  open,
  onClose,
  clientId,
  serviceId,
  onAssigned,
}: {
  open: boolean;
  onClose: () => void;
  clientId?: string;
  serviceId?: string;
  onAssigned?: (engId: string) => void;
}) {
  const { db, assignService } = useStore();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [cid, setCid] = useState("");
  const [sid, setSid] = useState("");
  const [amount, setAmount] = useState("");
  const [paid, setPaid] = useState("0");
  const [method, setMethod] = useState<"UPI" | "Bank transfer" | "Payment link" | "Cash" | "Card">("UPI");
  const [start, setStart] = useState(todayISO());
  const [partner, setPartner] = useState("");
  const [instr, setInstr] = useState("");

  useEffect(() => {
    if (open) {
      /* eslint-disable react-hooks/set-state-in-effect */
      setCid(clientId ?? "");
      setSid(serviceId ?? "");
      const sv = db.services.find((s) => s.id === serviceId);
      setAmount(sv ? String(sv.price) : "");
      setPaid("0");
      setStart(todayISO());
      setPartner("");
      setInstr("");
      setStep(clientId ? (serviceId ? 2 : 1) : 0);
      /* eslint-enable react-hooks/set-state-in-effect */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, clientId, serviceId]);

  const svc = db.services.find((s) => s.id === sid);
  const cl = db.clients.find((c) => c.id === cid);
  const amt = Number(amount) || 0;
  const pd = Number(paid) || 0;
  const labels = ["Client", "Service", "Commercials", "Partner & confirm"];
  const canNext = [!!cid, !!sid, amt >= 0 && amount !== "" && pd <= amt, true][step];

  const confirm = () => {
    if (!svc || !cl) return;
    const id = assignService({ clientId: cid, serviceId: sid, amount: amt, paidNow: pd, method, startedOn: start, partnerId: partner || undefined, instructions: instr });
    toast(`${svc.name} assigned to ${cl.name}`);
    onAssigned?.(id);
    onClose();
  };

  const will: string[] = svc
    ? [
        "1 engagement",
        `${(pd > 0 ? 1 : 0) + (amt - pd > 0 ? 1 : 0)} payment record(s)`,
        ...(svc.kind === "recurring" ? ["Compliance calendar with auto-reminders"] : []),
        ...(partner ? ["1 task for the partner"] : []),
        fileFields(svc).length ? `${fileFields(svc).length} document slot(s) for the client` : "No documents needed",
      ]
    : [];

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Assign service"
      subtitle="Maps a purchased service to a client and notifies them."
      footer={
        <>
          {step > 0 && <Button variant="secondary" onClick={() => setStep(step - 1)}><ArrowLeft size={16} /> Back</Button>}
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          {step < 3 ? (
            <Button disabled={!canNext} onClick={() => setStep(step + 1)}>Next <ArrowRight size={16} /></Button>
          ) : (
            <Button onClick={confirm}><Check size={16} /> Assign service</Button>
          )}
        </>
      }
    >
      <ol className="mb-6 flex items-center gap-2 text-xs font-semibold">
        {labels.map((l, i) => (
          <li key={l} className="flex items-center gap-2">
            <span className={cn("grid h-6 w-6 place-items-center rounded-full", i <= step ? "bg-brand text-white" : "bg-slate-100 text-slate-500")}>{i < step ? <Check size={12} /> : i + 1}</span>
            <span className={cn("hidden sm:block", i === step ? "text-brand" : "text-slate-500")}>{l}</span>
            {i < 3 && <span className="h-px w-4 bg-line sm:w-8" />}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <Field label="Select client" required>
          <Select value={cid} onChange={(e) => setCid(e.target.value)}>
            <option value="">Choose a client…</option>
            {db.clients.map((c) => <option key={c.id} value={c.id}>{c.name} — {c.company}</option>)}
          </Select>
        </Field>
      )}

      {step === 1 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {db.services.filter((s) => s.active).map((s) => (
            <button
              key={s.id}
              onClick={() => { setSid(s.id); setAmount(String(s.price)); }}
              className={cn("rounded-xl border p-4 text-left transition", sid === s.id ? "border-brand bg-brand-50 ring-2 ring-brand/20" : "border-line hover:border-brand/40")}
            >
              <div className="mb-1 flex items-center justify-between gap-2">
                <Badge tone="info">{s.category}</Badge>
                {s.kind === "recurring" ? <Badge tone="purple"><Repeat size={11} /> Recurring</Badge> : <Badge>One-time</Badge>}
              </div>
              <p className="font-semibold text-ink">{s.name}</p>
              <p className="mt-1 flex items-center gap-1 text-xs text-slate-500"><FileText size={12} /> {fileFields(s).length} documents · {s.process.length} steps</p>
            </button>
          ))}
        </div>
      )}

      {step === 2 && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Agreed amount (₹)" required help={svc ? `Standard price ${inr(svc.price)}` : undefined}>
            <Input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Amount received now (₹)" error={pd > amt ? "Cannot exceed agreed amount" : undefined} help="Balance gets a payment link automatically.">
            <Input type="number" min={0} value={paid} onChange={(e) => setPaid(e.target.value)} />
          </Field>
          <Field label="Payment method">
            <Select value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
              {["UPI", "Bank transfer", "Payment link", "Cash", "Card"].map((m) => <option key={m}>{m}</option>)}
            </Select>
          </Field>
          <Field label="Start date"><Input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Assign partner (optional)">
              <Select value={partner} onChange={(e) => setPartner(e.target.value)}>
                <option value="">No partner yet</option>
                {db.partners.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name} — {p.role}</option>)}
              </Select>
            </Field>
            <Field label="Instructions for partner" className="sm:col-span-2">
              <Textarea value={instr} onChange={(e) => setInstr(e.target.value)} disabled={!partner} placeholder="What should the partner do?" />
            </Field>
          </div>
          <div className="rounded-xl bg-surface p-4 text-sm">
            <p className="mb-2 font-semibold text-navy">Summary</p>
            <p className="text-slate-600"><b>{svc?.name}</b> → <b>{cl?.name}</b> · {inr(amt)} ({inr(pd)} received, {inr(amt - pd)} balance)</p>
            <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">This will create</p>
            <ul className="mt-1 list-inside list-disc text-slate-600">{will.map((w) => <li key={w}>{w}</li>)}</ul>
          </div>
        </div>
      )}
    </Modal>
  );
}
