"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CheckCircle2, Download, EyeOff, Lock, Play } from "lucide-react";
import { useStore } from "@/lib/store";
import { Badge, Button, Card, CardHeader, EmptyState, Field, FileChip, FilePicker, PageHeader, Textarea, useToast } from "@/components/ui";
import { TASK_STATUS, fmtDate } from "@/lib/utils";

export default function PartnerTask() {
  const { id } = useParams<{ id: string }>();
  const { db, user, setTaskStatus, addTaskOutput, completeTask } = useStore();
  const toast = useToast();
  const [note, setNote] = useState("");
  const task = db.tasks.find((t) => t.id === id && t.partnerId === user?.id);
  const partner = db.partners.find((p) => p.id === user?.id);
  if (!task || !partner)
    return <Card><EmptyState icon={<Lock size={22} />} title="Task not found" text="This task isn't assigned to you." action={<Link href="/partner" className="font-semibold text-brand">Back to tasks</Link>} /></Card>;

  const eng = db.engagements.find((e) => e.id === task.engagementId);
  const svc = db.services.find((s) => s.id === eng?.serviceId);
  const client = db.clients.find((c) => c.id === task.clientId);
  const docs = (svc?.fields ?? []).filter((f) => f.type === "file" && eng?.files[f.id]?.status === "approved");
  const done = task.status === "done";
  const needsOutput = partner.canUpload && task.outputs.length === 0;

  return (
    <>
      <PageHeader back={{ href: "/partner", label: "My tasks" }} title={task.title} subtitle={<span className="flex items-center gap-2">{svc?.name} · Due {fmtDate(task.dueOn)} <Badge tone={TASK_STATUS[task.status].tone}>{TASK_STATUS[task.status].label}</Badge></span>} />
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Instructions from admin" />
            <p className="p-5 text-sm leading-relaxed text-slate-700">{task.instructions}</p>
          </Card>

          <Card>
            <CardHeader title="Client documents" subtitle="Approved documents only" />
            {!partner.canViewDocs ? (
              <EmptyState icon={<EyeOff size={22} />} title="Document access is off" text="Ask the admin if you need to view client documents." />
            ) : docs.length === 0 ? (
              <EmptyState icon={<Lock size={22} />} title="No approved documents yet" />
            ) : (
              <div className="divide-y divide-line/70">
                {docs.map((f) => (
                  <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                    <div><p className="text-sm font-medium">{f.label}</p><FileChip name={eng!.files[f.id].name} sizeKb={eng!.files[f.id].sizeKb} /></div>
                    <Button size="sm" variant="secondary" onClick={() => toast("Download started (mock)")}><Download size={14} /> Download</Button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="Output documents" subtitle="e.g. acknowledgement, certificate, ITR-V" action={partner.canUpload && !done && <FilePicker label="Upload output" onPick={(f) => { addTaskOutput(task.id, f.name); toast("Output uploaded"); }} />} />
            <div className="space-y-2 p-5">
              {task.outputs.map((o) => <div key={o.name + o.at}><FileChip name={o.name} sizeKb={240} /></div>)}
              {!task.outputs.length && <p className="text-sm text-slate-500">{partner.canUpload ? "Nothing uploaded yet." : "You don't have upload access. Share output with the admin directly."}</p>}
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Client</p>
            <p className="mt-1 font-semibold">{client?.name}</p>
            <p className="text-sm text-slate-500">{client?.company}</p>
            {partner.canViewContact ? (
              <p className="mt-2 text-sm text-slate-600">{client?.email}<br />{client?.phone}</p>
            ) : (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-400"><EyeOff size={13} /> Contact details are hidden</p>
            )}
          </Card>

          <Card className="p-5">
            <p className="mb-3 text-sm font-semibold">Update status</p>
            {done ? (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-700"><CheckCircle2 size={18} /> Completed {task.note && `· ${task.note}`}</div>
            ) : (
              <div className="space-y-3">
                {task.status === "assigned" && <Button className="w-full" variant="secondary" onClick={() => { setTaskStatus(task.id, "in_progress"); toast("Task started"); }}><Play size={15} /> Start work</Button>}
                <Field label="Completion note (optional)"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
                <Button className="w-full" disabled={needsOutput} onClick={() => { completeTask(task.id, [], note || undefined); toast("Marked as done — admin notified"); }}><CheckCircle2 size={15} /> Mark as done</Button>
                {needsOutput && <p className="text-xs text-amber-600">Upload at least one output document to finish.</p>}
              </div>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
