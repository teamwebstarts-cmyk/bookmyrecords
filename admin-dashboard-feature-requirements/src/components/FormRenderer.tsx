"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Send, TriangleAlert } from "lucide-react";
import { useStore } from "@/lib/store";
import { Badge, Button, Field, FileChip, FilePicker, Input, Select, Textarea, useToast } from "./ui";
import { DocBadge } from "./shared";
import type { Engagement, FieldDef, Service } from "@/lib/types";
import { cn, sectionsOf } from "@/lib/utils";

/** Multi-step document form used by the client (and by admin "fill on behalf"). */
export function FormRenderer({
  service,
  engagement,
  onDone,
}: {
  service: Service;
  engagement: Engagement;
  onDone?: () => void;
}) {
  const { saveFormData, submitForm, uploadFile, removeFile, session } = useStore();
  const toast = useToast();
  const isAdmin = session?.role === "admin";
  const sections = useMemo(() => sectionsOf(service.fields), [service.fields]);
  const steps = [...sections, "Review & submit"];
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<Record<string, string>>(engagement.formData);
  const [showErrors, setShowErrors] = useState(false);

  const rejected = Object.values(engagement.files).some((f) => f.status === "rejected");
  const locked = engagement.formSubmitted && !rejected;
  const completed = engagement.status === "completed";

  const isFilled = (f: FieldDef) =>
    f.type === "file" ? !!engagement.files[f.id] : f.type === "checkbox" ? values[f.id] === "true" : !!values[f.id]?.trim();
  const missing = service.fields.filter((f) => f.required && !isFilled(f));
  const sectionMissing = (s: string) => missing.filter((f) => f.section === s).length;

  const set = (id: string, v: string) => setValues((p) => ({ ...p, [id]: v }));

  const renderField = (f: FieldDef) => {
    const err = showErrors && f.required && !isFilled(f) ? "This field is required" : undefined;
    const fileRec = engagement.files[f.id];
    const fileLocked = locked || (engagement.formSubmitted && fileRec?.status !== "rejected") || completed;
    if (f.type === "file") {
      return (
        <div key={f.id} className={cn("rounded-xl border p-4", err ? "border-red-300 bg-red-50/40" : fileRec?.status === "rejected" ? "border-red-300 bg-red-50/40" : "border-dashed border-line bg-surface/60")}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[13px] font-medium text-ink">
                {f.label} {f.required ? <span className="text-red-500">*</span> : <span className="text-xs font-normal text-slate-400">(optional)</span>}
              </p>
              {f.help && <p className="text-xs text-slate-500">{f.help}</p>}
            </div>
            {fileRec && <DocBadge status={fileRec.status} />}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {fileRec ? (
              <>
                <FileChip name={fileRec.name} sizeKb={fileRec.sizeKb} />
                {!fileLocked && (
                  <>
                    <FilePicker replace onPick={(file) => uploadFile(engagement.id, f.id, file)} />
                    <Button size="sm" variant="ghost" onClick={() => removeFile(engagement.id, f.id)}>Remove</Button>
                  </>
                )}
                {fileRec.status === "rejected" && <FilePicker replace onPick={(file) => uploadFile(engagement.id, f.id, file)} />}
              </>
            ) : (
              <FilePicker disabled={fileLocked} onPick={(file) => uploadFile(engagement.id, f.id, file)} label="Upload file" />
            )}
            <span className="text-xs text-slate-400">{fileRec ? "" : "PDF, JPG or PNG · up to 10 MB"}</span>
          </div>
          {fileRec?.status === "rejected" && fileRec.note && (
            <p className="mt-2 flex items-start gap-1.5 text-xs font-medium text-red-600">
              <TriangleAlert size={14} className="mt-px shrink-0" /> {fileRec.note}
            </p>
          )}
          {err && <p className="mt-2 text-xs font-medium text-red-600">{err}</p>}
        </div>
      );
    }
    const dis = locked || completed;
    return (
      <Field key={f.id} label={f.label} required={f.required} help={f.help} error={err}>
        {f.type === "textarea" ? (
          <Textarea disabled={dis} value={values[f.id] ?? ""} onChange={(e) => set(f.id, e.target.value)} />
        ) : f.type === "select" ? (
          <Select disabled={dis} value={values[f.id] ?? ""} onChange={(e) => set(f.id, e.target.value)}>
            <option value="">Select…</option>
            {(f.options ?? []).map((o) => (
              <option key={o}>{o}</option>
            ))}
          </Select>
        ) : f.type === "checkbox" ? (
          <span className="flex items-center gap-2 rounded-[10px] border border-line px-3 py-2.5">
            <input type="checkbox" disabled={dis} checked={values[f.id] === "true"} onChange={(e) => set(f.id, e.target.checked ? "true" : "")} className="h-4 w-4 accent-[#0b5ed7]" />
            <span className="text-sm text-slate-600">Yes, confirmed</span>
          </span>
        ) : (
          <Input disabled={dis} type={f.type === "number" ? "number" : f.type === "date" ? "date" : "text"} value={values[f.id] ?? ""} onChange={(e) => set(f.id, e.target.value)} />
        )}
      </Field>
    );
  };

  const isReview = step === sections.length;
  const goto = (n: number) => {
    if (!locked) saveFormData(engagement.id, values);
    setStep(n);
    setShowErrors(false);
  };

  const submit = () => {
    if (missing.length) {
      setShowErrors(true);
      toast(`${missing.length} required item(s) missing`, "error");
      return;
    }
    submitForm(engagement.id, values);
    toast(isAdmin ? "Form submitted on behalf of client" : "Submitted! Our team will review your documents.");
    onDone?.();
  };

  if (!service.fields.length)
    return <p className="text-sm text-slate-500">No documents are required for this service.</p>;

  return (
    <div>
      {/* Stepper */}
      <ol className="mb-6 flex items-center gap-2 overflow-x-auto pb-1 scroll-thin">
        {steps.map((s, i) => {
          const done = i < sections.length && sectionMissing(s) === 0;
          return (
            <li key={s} className="flex items-center gap-2">
              <button
                onClick={() => goto(i)}
                className={cn(
                  "flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition",
                  step === i ? "bg-brand text-white" : done ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500 hover:bg-slate-200",
                )}
              >
                <span className={cn("grid h-5 w-5 place-items-center rounded-full text-[11px]", step === i ? "bg-white/20" : done ? "bg-emerald-600 text-white" : "bg-white")}>
                  {done && step !== i ? <Check size={11} /> : i + 1}
                </span>
                {s}
              </button>
              {i < steps.length - 1 && <span className="h-px w-5 bg-line" />}
            </li>
          );
        })}
      </ol>

      {locked && (
        <div className="mb-4 flex items-start gap-2.5 rounded-xl bg-blue-50 p-3.5 text-sm text-blue-800">
          <CheckCircle2 size={18} className="mt-px shrink-0" />
          <span>Form submitted. {completed ? "This service is completed." : "Fields are locked while our team reviews. We'll notify you if anything needs changes."}</span>
        </div>
      )}
      {rejected && (
        <div className="mb-4 flex items-start gap-2.5 rounded-xl bg-red-50 p-3.5 text-sm text-red-700">
          <TriangleAlert size={18} className="mt-px shrink-0" />
          <span>Some documents were rejected. Please re-upload the highlighted items and the review will restart.</span>
        </div>
      )}

      {!isReview ? (
        <div className="animate-fade space-y-4">
          <h3 className="font-display text-xl text-navy">{sections[step]}</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            {service.fields
              .filter((f) => f.section === sections[step])
              .map((f) => (
                <div key={f.id} className={cn(f.type === "file" || f.type === "textarea" ? "sm:col-span-2" : "")}>
                  {renderField(f)}
                </div>
              ))}
          </div>
        </div>
      ) : (
        <div className="animate-fade space-y-4">
          <h3 className="font-display text-xl text-navy">Review & submit</h3>
          {missing.length > 0 ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <p className="mb-2 text-sm font-semibold text-amber-800">{missing.length} required item(s) still missing</p>
              <ul className="space-y-1 text-sm text-amber-800">
                {missing.map((f) => (
                  <li key={f.id} className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                    {f.label} <Badge tone="warning">{f.section}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-700">
              <CheckCircle2 size={18} /> Everything required is filled. You can submit now.
            </div>
          )}
          <div className="divide-y divide-line/70 rounded-xl border border-line">
            {service.fields.map((f) => (
              <div key={f.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <span className="text-slate-600">{f.label}</span>
                <span className="max-w-[50%] truncate text-right font-medium text-ink">
                  {f.type === "file" ? (engagement.files[f.id]?.name ?? <span className="text-slate-400">—</span>) : values[f.id] || <span className="text-slate-400">—</span>}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-6 flex items-center justify-between">
        <Button variant="secondary" disabled={step === 0} onClick={() => goto(step - 1)}>
          <ArrowLeft size={16} /> Back
        </Button>
        {isReview ? (
          <Button onClick={submit} disabled={locked || completed}>
            <Send size={16} /> {rejected ? "Resubmit" : "Submit documents"}
          </Button>
        ) : (
          <Button
            onClick={() => {
              goto(step + 1);
              if (!locked) toast("Progress saved");
            }}
          >
            Save & continue <ArrowRight size={16} />
          </Button>
        )}
      </div>
    </div>
  );
}
