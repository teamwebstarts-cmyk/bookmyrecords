"use client";

import { useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ChevronDown, Eye, GripVertical, Plus, Save, Sparkles, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Select, Tabs, Textarea, Toggle, useToast } from "@/components/ui";
import type { Category, FieldDef, FieldType, Service } from "@/lib/types";
import { FORM_TEMPLATES, cn, sectionsOf, uid } from "@/lib/utils";

type Draft = Omit<Service, "id">;
const CATS: Category[] = ["Registration", "Accounting", "Taxation", "IPR", "Finance", "Advisory"];
const TYPES: { id: FieldType; label: string }[] = [
  { id: "text", label: "Short text" },
  { id: "textarea", label: "Long text" },
  { id: "number", label: "Number" },
  { id: "date", label: "Date" },
  { id: "select", label: "Dropdown" },
  { id: "checkbox", label: "Checkbox" },
  { id: "file", label: "File upload" },
];
const blank: Draft = {
  name: "",
  category: "Registration",
  kind: "one-time",
  description: "",
  price: 0,
  tatDays: 7,
  process: ["Documents collected", "In progress", "Completed"],
  fields: [],
  active: true,
};

export default function ServiceEditor() {
  const { id } = useParams<{ id: string }>();
  const { db, addService, updateService } = useStore();
  const router = useRouter();
  const toast = useToast();
  const isNew = id === "new";
  const existing = db.services.find((s) => s.id === id);
  const [draft, setDraft] = useState<Draft | null>(isNew ? blank : existing ? (({ id: _i, ...rest }) => (void _i, rest))(existing) : null);
  const [tab, setTab] = useState<"details" | "process" | "form" | "compliance">("details");
  const [openField, setOpenField] = useState<string | null>(null);
  const [newSection, setNewSection] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const inUse = existing ? db.engagements.filter((e) => e.serviceId === existing.id).length : 0;

  const sections = useMemo(() => (draft ? sectionsOf(draft.fields) : []), [draft]);

  if (!draft)
    return <EmptyState icon={<Sparkles size={22} />} title="Service not found" action={<Button onClick={() => router.push("/admin/services")}>Back to services</Button>} />;

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  const setFields = (fn: (f: FieldDef[]) => FieldDef[]) => setDraft((d) => (d ? { ...d, fields: fn(d.fields) } : d));
  const patchField = (fid: string, p: Partial<FieldDef>) => setFields((fs) => fs.map((f) => (f.id === fid ? { ...f, ...p } : f)));

  const addField = (section: string) => {
    const f: FieldDef = { id: uid("f"), label: "New field", type: "text", required: true, section };
    setFields((fs) => {
      const lastIdx = fs.map((x) => x.section).lastIndexOf(section);
      const copy = [...fs];
      copy.splice(lastIdx + 1, 0, f);
      return copy;
    });
    setOpenField(f.id);
  };
  const moveField = (fid: string, dir: -1 | 1) =>
    setFields((fs) => {
      const i = fs.findIndex((f) => f.id === fid);
      const j = i + dir;
      if (j < 0 || j >= fs.length || fs[j].section !== fs[i].section) return fs;
      const c = [...fs];
      [c[i], c[j]] = [c[j], c[i]];
      return c;
    });
  const moveSection = (name: string, dir: -1 | 1) =>
    setFields((fs) => {
      const secs = sectionsOf(fs);
      const i = secs.indexOf(name);
      const j = i + dir;
      if (j < 0 || j >= secs.length) return fs;
      [secs[i], secs[j]] = [secs[j], secs[i]];
      return secs.flatMap((s) => fs.filter((f) => f.section === s));
    });
  const renameSection = (from: string, to: string) => setFields((fs) => fs.map((f) => (f.section === from ? { ...f, section: to } : f)));
  const insertTemplate = (key: string) => {
    const t = FORM_TEMPLATES[key];
    if (!t) return;
    setFields((fs) => [...fs, ...t.fields.map((f) => ({ ...f, id: uid("f") }))]);
    toast(`Template “${t.label}” added`);
  };

  const save = () => {
    const e: Record<string, string> = {};
    if (!draft.name.trim()) e.name = "Service name is required";
    if (draft.process.length === 0) e.process = "Add at least one process step";
    setErrors(e);
    if (Object.keys(e).length) {
      setTab("details");
      toast("Please fix the highlighted fields", "error");
      return;
    }
    const clean: Draft = {
      ...draft,
      process: draft.process.map((p) => p.trim()).filter(Boolean),
      compliance: draft.kind === "recurring" ? draft.compliance ?? { frequency: "monthly", dueDay: 5, leadDays: [7, 3, 1] } : undefined,
    };
    if (isNew) {
      addService(clean);
      toast("Service created");
    } else if (existing) {
      updateService(existing.id, clean);
      toast("Service saved");
    }
    router.push("/admin/services");
  };

  const comp = draft.compliance ?? { frequency: "monthly" as const, dueDay: 5, leadDays: [7, 3, 1] };

  return (
    <>
      <PageHeader
        back={{ href: "/admin/services", label: "All services" }}
        title={isNew ? "New service" : draft.name || "Edit service"}
        subtitle={inUse ? `${inUse} client engagement(s) use this service — changes apply to new assignments.` : "Define details, steps and the document form for this service."}
        actions={<><Button variant="secondary" onClick={() => router.push("/admin/services")}>Cancel</Button><Button onClick={save}><Save size={16} /> Save service</Button></>}
      />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "details", label: "Details" },
          { id: "process", label: "Process steps", count: draft.process.length },
          { id: "form", label: "Form builder", count: draft.fields.length },
          ...(draft.kind === "recurring" ? [{ id: "compliance" as const, label: "Compliance & reminders" }] : []),
        ]}
      />

      {tab === "details" && (
        <Card className="p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Service name" required error={errors.name} className="sm:col-span-2"><Input value={draft.name} onChange={(e) => set("name", e.target.value)} /></Field>
            <Field label="Category" required><Select value={draft.category} onChange={(e) => set("category", e.target.value as Category)}>{CATS.map((c) => <option key={c}>{c}</option>)}</Select></Field>
            <Field label="Service type" help="Recurring services create compliance deadlines & reminders.">
              <Select value={draft.kind} onChange={(e) => set("kind", e.target.value as Draft["kind"])}><option value="one-time">One-time</option><option value="recurring">Recurring (compliance)</option></Select>
            </Field>
            <Field label="Description" className="sm:col-span-2"><Textarea value={draft.description} onChange={(e) => set("description", e.target.value)} /></Field>
            <Field label="Standard price (₹)" help="Internal. Shown to a client only inside their own purchased service."><Input type="number" min={0} value={draft.price} onChange={(e) => set("price", Number(e.target.value))} /></Field>
            <Field label="Turnaround (days)"><Input type="number" min={1} value={draft.tatDays} onChange={(e) => set("tatDays", Number(e.target.value))} /></Field>
            <div className="sm:col-span-2"><Toggle checked={draft.active} onChange={(v) => set("active", v)} label="Active (available when assigning to clients)" /></div>
          </div>
        </Card>
      )}

      {tab === "process" && (
        <Card className="max-w-2xl">
          <CardHeader title="Process steps" subtitle="Clients see these as a progress tracker. You move each engagement through them." />
          <div className="space-y-2 p-5">
            {draft.process.map((p, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand">{i + 1}</span>
                <Input value={p} onChange={(e) => set("process", draft.process.map((x, j) => (j === i ? e.target.value : x)))} />
                <Button size="sm" variant="ghost" disabled={i === 0} onClick={() => { const c = [...draft.process]; [c[i - 1], c[i]] = [c[i], c[i - 1]]; set("process", c); }}><ArrowUp size={14} /></Button>
                <Button size="sm" variant="ghost" disabled={i === draft.process.length - 1} onClick={() => { const c = [...draft.process]; [c[i + 1], c[i]] = [c[i], c[i + 1]]; set("process", c); }}><ArrowDown size={14} /></Button>
                <Button size="sm" variant="ghost" className="hover:!text-red-600" onClick={() => set("process", draft.process.filter((_, j) => j !== i))}><Trash2 size={14} /></Button>
              </div>
            ))}
            {errors.process && <p className="text-xs font-medium text-red-600">{errors.process}</p>}
            <Button variant="secondary" size="sm" onClick={() => set("process", [...draft.process, "New step"])}><Plus size={14} /> Add step</Button>
          </div>
        </Card>
      )}

      {tab === "form" && (
        <div className="grid gap-6 xl:grid-cols-[1.25fr_1fr]">
          <div className="space-y-4">
            <Card className="flex flex-wrap items-center gap-3 p-4">
              <Select className="!w-auto" value="" onChange={(e) => insertTemplate(e.target.value)}>
                <option value="">+ Insert template…</option>
                {Object.entries(FORM_TEMPLATES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
              </Select>
              <div className="flex flex-1 gap-2">
                <Input placeholder="New section name (e.g. Identity proof)" value={newSection} onChange={(e) => setNewSection(e.target.value)} />
                <Button variant="secondary" disabled={!newSection.trim()} onClick={() => { addField(newSection.trim()); setNewSection(""); }}><Plus size={14} /> Section</Button>
              </div>
            </Card>

            {sections.length === 0 && <Card><EmptyState icon={<Sparkles size={22} />} title="No fields yet" text="Insert a template or add your first section. Each section becomes one step in the client's form." /></Card>}

            {sections.map((sec, si) => (
              <Card key={sec}>
                <div className="flex items-center gap-2 border-b border-line/70 px-4 py-3">
                  <GripVertical size={16} className="text-slate-300" />
                  <Input className="!border-transparent !px-2 !py-1 font-semibold" value={sec} onChange={(e) => renameSection(sec, e.target.value)} />
                  <Badge tone="info">Step {si + 1}</Badge>
                  <Button size="sm" variant="ghost" disabled={si === 0} onClick={() => moveSection(sec, -1)}><ArrowUp size={14} /></Button>
                  <Button size="sm" variant="ghost" disabled={si === sections.length - 1} onClick={() => moveSection(sec, 1)}><ArrowDown size={14} /></Button>
                  <Button size="sm" variant="ghost" className="hover:!text-red-600" onClick={() => setFields((fs) => fs.filter((f) => f.section !== sec))}><Trash2 size={14} /></Button>
                </div>
                <div className="divide-y divide-line/70">
                  {draft.fields.filter((f) => f.section === sec).map((f) => {
                    const open = openField === f.id;
                    return (
                      <div key={f.id}>
                        <div className="flex items-center gap-2 px-4 py-2.5">
                          <button className="flex flex-1 items-center gap-3 text-left" onClick={() => setOpenField(open ? null : f.id)}>
                            <ChevronDown size={14} className={cn("text-slate-400 transition", open && "rotate-180")} />
                            <span className="text-sm font-medium text-ink">{f.label || "Untitled"}</span>
                            <Badge tone={f.type === "file" ? "gold" : "neutral"}>{TYPES.find((t) => t.id === f.type)?.label}</Badge>
                            {f.required && <span className="text-xs font-semibold text-red-500">required</span>}
                          </button>
                          <Button size="sm" variant="ghost" onClick={() => moveField(f.id, -1)}><ArrowUp size={14} /></Button>
                          <Button size="sm" variant="ghost" onClick={() => moveField(f.id, 1)}><ArrowDown size={14} /></Button>
                          <Button size="sm" variant="ghost" className="hover:!text-red-600" onClick={() => setFields((fs) => fs.filter((x) => x.id !== f.id))}><Trash2 size={14} /></Button>
                        </div>
                        {open && (
                          <div className="animate-fade grid gap-3 bg-surface/60 px-4 pb-4 pt-2 sm:grid-cols-2">
                            <Field label="Label"><Input value={f.label} onChange={(e) => patchField(f.id, { label: e.target.value })} /></Field>
                            <Field label="Field type"><Select value={f.type} onChange={(e) => patchField(f.id, { type: e.target.value as FieldType })}>{TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</Select></Field>
                            <Field label="Help text"><Input value={f.help ?? ""} onChange={(e) => patchField(f.id, { help: e.target.value })} /></Field>
                            {f.type === "select" ? (
                              <Field label="Options (comma separated)"><Input value={(f.options ?? []).join(", ")} onChange={(e) => patchField(f.id, { options: e.target.value.split(",").map((x) => x.trimStart()) })} /></Field>
                            ) : <div />}
                            <div className="sm:col-span-2"><Toggle checked={f.required} onChange={(v) => patchField(f.id, { required: v })} label="Required" /></div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="border-t border-line/70 p-3"><Button size="sm" variant="ghost" onClick={() => addField(sec)}><Plus size={14} /> Add field</Button></div>
              </Card>
            ))}
          </div>

          <Card className="h-fit xl:sticky xl:top-20">
            <CardHeader title="Live preview" subtitle="How the client will see the form" icon={<Eye size={16} />} />
            <div className="max-h-[70vh] space-y-5 overflow-y-auto p-5 scroll-thin">
              {sections.map((sec, i) => (
                <div key={sec}>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand">Step {i + 1} · {sec}</p>
                  <div className="space-y-3">
                    {draft.fields.filter((f) => f.section === sec).map((f) => (
                      <div key={f.id}>
                        <p className="mb-1 text-[13px] font-medium">{f.label} {f.required && <span className="text-red-500">*</span>}</p>
                        {f.type === "file" ? <div className="rounded-lg border border-dashed border-line bg-surface px-3 py-3 text-xs text-slate-500">Upload file (PDF / JPG / PNG)</div>
                          : f.type === "textarea" ? <Textarea disabled rows={2} />
                          : f.type === "select" ? <Select disabled><option>{(f.options ?? [])[0] ?? "Select…"}</option></Select>
                          : f.type === "checkbox" ? <div className="text-sm text-slate-500">☐ Yes, confirmed</div>
                          : <Input disabled type={f.type === "date" ? "date" : "text"} />}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {!sections.length && <p className="text-sm text-slate-500">Nothing to preview yet.</p>}
            </div>
          </Card>
        </div>
      )}

      {tab === "compliance" && draft.kind === "recurring" && (
        <Card className="max-w-2xl p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Frequency">
              <Select value={comp.frequency} onChange={(e) => set("compliance", { ...comp, frequency: e.target.value as typeof comp.frequency })}>
                <option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="annual">Annual</option>
              </Select>
            </Field>
            <Field label="Due day of month" help="Day of the following month the filing is due."><Input type="number" min={1} max={28} value={comp.dueDay} onChange={(e) => set("compliance", { ...comp, dueDay: Number(e.target.value) })} /></Field>
            {comp.frequency === "annual" && (
              <Field label="Due month"><Select value={comp.dueMonth ?? 7} onChange={(e) => set("compliance", { ...comp, dueMonth: Number(e.target.value) })}>{["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"].map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</Select></Field>
            )}
            <Field label="Reminder lead days" help="Reminders go out this many days before the due date (comma separated)." className="sm:col-span-2">
              <Input value={comp.leadDays.join(", ")} onChange={(e) => set("compliance", { ...comp, leadDays: e.target.value.split(",").map((x) => Number(x.trim())).filter((n) => !isNaN(n) && n > 0) })} />
            </Field>
          </div>
          <p className="mt-4 rounded-lg bg-brand-50 p-3 text-xs text-brand">Reminders go via Email, WhatsApp and in-app. Overdue filings trigger one extra penalty-risk reminder.</p>
        </Card>
      )}
    </>
  );
}
