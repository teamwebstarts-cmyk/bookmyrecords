"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Mail, Pencil, Phone, Trash2, UserPlus, UsersRound } from "lucide-react";
import { useStore } from "@/lib/store";
import { Avatar, Badge, Button, Card, CardHeader, ConfirmModal, EmptyState, Field, Input, Modal, PageHeader, Select, Table, Td, Th, Toggle, useToast } from "@/components/ui";
import type { Partner } from "@/lib/types";
import { TASK_STATUS, fmtDate } from "@/lib/utils";

const empty: Omit<Partner, "id"> = { name: "", email: "", phone: "", role: "CA", active: true, canUpload: true, canViewDocs: true, canViewContact: false };

export default function TeamPage() {
  const { db, addPartner, updatePartner, deletePartner, deleteTask } = useStore();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<Partner | undefined>();
  const [f, setF] = useState(empty);
  const [err, setErr] = useState("");
  const [del, setDel] = useState<Partner | undefined>();

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setF(edit ? { ...edit } : empty);
      setErr("");
    }
  }, [open, edit]);

  const save = () => {
    if (!f.name.trim() || !/^\S+@\S+\.\S+$/.test(f.email)) return setErr("Name and a valid email are required.");
    const r = edit ? updatePartner(edit.id, f) : addPartner(f);
    if (!r.ok) return setErr(r.error);
    toast(edit ? "Partner updated" : "Partner added — they can log in with their email");
    setOpen(false);
  };

  return (
    <>
      <PageHeader
        title="Team & partners"
        subtitle="CAs, CS and accountants get a limited portal — they only see the work assigned to them."
        actions={<Button onClick={() => { setEdit(undefined); setOpen(true); }}><UserPlus size={16} /> Add partner</Button>}
      />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {db.partners.map((p) => {
          const open = db.tasks.filter((t) => t.partnerId === p.id && t.status !== "done").length;
          return (
            <Card key={p.id} className={`p-5 ${p.active ? "" : "opacity-70"}`}>
              <div className="flex items-start gap-3">
                <Avatar name={p.name} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">{p.name}</p>
                  <div className="mt-1 flex gap-1.5"><Badge tone="info">{p.role}</Badge>{p.active ? <Badge tone="success">Active</Badge> : <Badge>Inactive</Badge>}</div>
                </div>
                <div className="text-right"><p className="font-display text-2xl text-navy">{open}</p><p className="text-[11px] text-slate-500">open tasks</p></div>
              </div>
              <div className="mt-4 space-y-1 text-xs text-slate-500">
                <p className="flex items-center gap-2"><Mail size={13} /> {p.email}</p>
                <p className="flex items-center gap-2"><Phone size={13} /> {p.phone}</p>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {p.canViewDocs && <Badge>View docs</Badge>}
                {p.canUpload && <Badge>Upload output</Badge>}
                {p.canViewContact && <Badge>See contact</Badge>}
              </div>
              <div className="mt-4 flex gap-1.5 border-t border-line/70 pt-3">
                <Button size="sm" variant="secondary" className="flex-1" onClick={() => { setEdit(p); setOpen(true); }}><Pencil size={14} /> Edit</Button>
                <Button size="sm" variant="ghost" onClick={() => { updatePartner(p.id, { active: !p.active }); toast(p.active ? "Partner deactivated" : "Partner activated"); }}>{p.active ? "Deactivate" : "Activate"}</Button>
                <Button size="sm" variant="ghost" className="hover:!text-red-600" onClick={() => setDel(p)}><Trash2 size={14} /></Button>
              </div>
            </Card>
          );
        })}
      </div>

      <Card className="mt-6">
        <CardHeader title="All tasks" subtitle="Work delegated to partners" icon={<UsersRound size={16} />} />
        {db.tasks.length === 0 ? <EmptyState icon={<UsersRound size={22} />} title="No tasks yet" text="Assign a partner while assigning a service, or from an engagement page." /> : (
          <Table>
            <thead><tr><Th>Task</Th><Th>Partner</Th><Th>Client</Th><Th>Due</Th><Th>Status</Th><Th>Output</Th><Th /></tr></thead>
            <tbody>
              {db.tasks.map((t) => (
                <tr key={t.id} className="hover:bg-surface/60">
                  <Td><Link href={`/admin/engagements/${t.engagementId}`} className="font-medium hover:text-brand">{t.title}</Link></Td>
                  <Td>{db.partners.find((p) => p.id === t.partnerId)?.name}</Td>
                  <Td>{db.clients.find((c) => c.id === t.clientId)?.name}</Td>
                  <Td className={t.status !== "done" && t.dueOn < new Date().toISOString().slice(0, 10) ? "font-semibold text-red-600" : ""}>{fmtDate(t.dueOn)}</Td>
                  <Td><Badge tone={TASK_STATUS[t.status].tone}>{TASK_STATUS[t.status].label}</Badge></Td>
                  <Td className="text-xs text-slate-500">{t.outputs.length ? t.outputs.map((o) => o.name).join(", ") : "—"}</Td>
                  <Td className="text-right"><Button size="sm" variant="ghost" className="hover:!text-red-600" onClick={() => deleteTask(t.id)}><Trash2 size={14} /></Button></Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title={edit ? "Edit partner" : "Add partner"} subtitle="Partners log in with their email and see only assigned tasks." footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={save}>{edit ? "Save" : "Add partner"}</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" required><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Role"><Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Partner["role"] })}>{["CA", "CS", "Accountant", "Consultant"].map((r) => <option key={r}>{r}</option>)}</Select></Field>
          <Field label="Email (login ID)" required><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Phone"><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
          <div className="space-y-3 rounded-xl bg-surface p-4 sm:col-span-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Access</p>
            <Toggle checked={f.canViewDocs} onChange={(v) => setF({ ...f, canViewDocs: v })} label="Can view client documents (assigned work only)" />
            <Toggle checked={f.canUpload} onChange={(v) => setF({ ...f, canUpload: v })} label="Can upload output documents" />
            <Toggle checked={f.canViewContact} onChange={(v) => setF({ ...f, canViewContact: v })} label="Can see client phone & email" />
          </div>
        </div>
        {err && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{err}</p>}
      </Modal>
      <ConfirmModal open={!!del} onClose={() => setDel(undefined)} title="Delete partner?" message={<>Remove <b>{del?.name}</b>? Partners with open tasks can&apos;t be deleted — reassign those first.</>} onConfirm={() => { if (!del) return; const r = deletePartner(del.id); toast(r.ok ? "Partner deleted" : r.error, r.ok ? "success" : "error"); }} />
    </>
  );
}
