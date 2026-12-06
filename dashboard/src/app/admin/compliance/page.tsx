"use client";

import { useMemo, useState } from "react";
import { BellRing, CalendarClock, Check, FileQuestion, Send, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Pills, SearchInput, Select, Table, Tabs, Td, Th, useToast } from "@/components/ui";
import { CompBadge, DueChip } from "@/components/shared";
import { compStatus, diffDays, fmtDate, fmtDateTime, todayISO } from "@/lib/utils";

export default function CompliancePage() {
  const { db, markFiled, requestDocs, sendReminder, runReminderSweep, updateCompliance, deleteCompliance } = useStore();
  const toast = useToast();
  const [tab, setTab] = useState<"list" | "log">("list");
  const [f, setF] = useState<"open" | "week" | "overdue" | "filed" | "all">("open");
  const [q, setQ] = useState("");
  const [file, setFile] = useState<string | null>(null);
  const [ack, setAck] = useState("");
  const today = todayISO();

  const open = db.compliance.filter((c) => c.status !== "filed");
  const counts = {
    open: open.length,
    week: open.filter((c) => diffDays(c.dueOn, today) >= 0 && diffDays(c.dueOn, today) <= 7).length,
    overdue: open.filter((c) => compStatus(c) === "overdue").length,
    filed: db.compliance.length - open.length,
  };

  const rows = useMemo(
    () =>
      db.compliance
        .filter((c) => {
          const d = diffDays(c.dueOn, today);
          const ok = f === "all" || (f === "open" && c.status !== "filed") || (f === "week" && c.status !== "filed" && d >= 0 && d <= 7) || (f === "overdue" && compStatus(c) === "overdue") || (f === "filed" && c.status === "filed");
          const cl = db.clients.find((x) => x.id === c.clientId);
          const sv = db.services.find((x) => x.id === c.serviceId);
          return ok && (!q || `${cl?.name} ${sv?.name} ${c.period}`.toLowerCase().includes(q.toLowerCase()));
        })
        .sort((a, b) => a.dueOn.localeCompare(b.dueOn)),
    [db, f, q, today],
  );

  return (
    <>
      <PageHeader
        title="Compliance"
        subtitle="Filing deadlines for clients who bought recurring services — with automatic reminders."
        actions={<Button onClick={() => { const n = runReminderSweep(); toast(n ? `${n} reminder(s) sent` : "No new reminders needed"); }}><BellRing size={16} /> Run reminder sweep</Button>}
      />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: "list", label: "Filings", count: db.compliance.length }, { id: "log", label: "Reminder log", count: db.reminders.length }]} />

      {tab === "list" ? (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 p-4">
            <Pills value={f} onChange={setF} options={[
              { id: "open", label: "Open", count: counts.open },
              { id: "week", label: "Due this week", count: counts.week },
              { id: "overdue", label: "Overdue", count: counts.overdue },
              { id: "filed", label: "Filed", count: counts.filed },
              { id: "all", label: "All" },
            ]} />
            <SearchInput value={q} onChange={setQ} placeholder="Search client or filing…" />
          </div>
          {rows.length === 0 ? (
            <EmptyState icon={<CalendarClock size={22} />} title="No filings here" text="Assign a recurring service to a client to generate deadlines." />
          ) : (
            <Table>
              <thead><tr><Th>Client</Th><Th>Filing</Th><Th>Due</Th><Th>Status</Th><Th>Partner</Th><Th className="text-right">Actions</Th></tr></thead>
              <tbody>
                {rows.map((c) => {
                  const cl = db.clients.find((x) => x.id === c.clientId);
                  const sv = db.services.find((x) => x.id === c.serviceId);
                  return (
                    <tr key={c.id} className="hover:bg-surface/60">
                      <Td><p className="font-semibold">{cl?.name}</p><p className="text-xs text-slate-500">{cl?.company}</p></Td>
                      <Td><p className="font-medium">{sv?.name}</p><p className="text-xs text-slate-500">{c.period}{c.ackRef ? ` · ${c.ackRef}` : ""}</p></Td>
                      <Td>{fmtDate(c.dueOn)}<br /><DueChip dueOn={c.dueOn} filed={c.status === "filed"} /></Td>
                      <Td><CompBadge item={c} /></Td>
                      <Td>
                        <Select className="!w-36 !py-1.5 text-xs" value={c.partnerId ?? ""} onChange={(e) => { updateCompliance(c.id, { partnerId: e.target.value || undefined }); toast("Partner updated"); }}>
                          <option value="">Unassigned</option>
                          {db.partners.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </Select>
                      </Td>
                      <Td className="text-right">
                        <div className="flex justify-end gap-1">
                          {c.status !== "filed" && (
                            <>
                              <Button size="sm" variant="ghost" title="Request documents" onClick={() => { requestDocs(c.id); toast("Documents requested from client"); }}><FileQuestion size={15} /></Button>
                              <Button size="sm" variant="ghost" title="Send reminder" onClick={() => { sendReminder(c.id); toast("Reminder sent (Email, WhatsApp, in-app)"); }}><Send size={15} /></Button>
                              {c.status === "docs_requested" && <Button size="sm" variant="ghost" onClick={() => updateCompliance(c.id, { status: "in_progress" })}>Start</Button>}
                              <Button size="sm" variant="secondary" onClick={() => { setFile(c.id); setAck(""); }}><Check size={14} /> Filed</Button>
                            </>
                          )}
                          <Button size="sm" variant="ghost" className="hover:!text-red-600" title="Delete" onClick={() => deleteCompliance(c.id)}><Trash2 size={14} /></Button>
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>
      ) : (
        <Card>
          {db.reminders.length === 0 ? <EmptyState icon={<BellRing size={22} />} title="No reminders sent yet" /> : (
            <Table>
              <thead><tr><Th>When</Th><Th>Client</Th><Th>Channel</Th><Th>Message</Th></tr></thead>
              <tbody>
                {db.reminders.slice().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 80).map((r) => (
                  <tr key={r.id}>
                    <Td className="whitespace-nowrap text-xs text-slate-500">{fmtDateTime(r.at)}</Td>
                    <Td className="font-medium">{db.clients.find((c) => c.id === r.clientId)?.name}</Td>
                    <Td><Badge tone={r.channel === "Email" ? "info" : r.channel === "WhatsApp" ? "success" : "purple"}>{r.channel}</Badge>{r.leadDays === -1 ? <Badge tone="danger" className="ml-1">overdue</Badge> : r.leadDays === 99 ? <Badge className="ml-1">manual</Badge> : <Badge className="ml-1">{r.leadDays}d</Badge>}</Td>
                    <Td className="text-sm text-slate-600">{r.message}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      )}

      <Modal open={!!file} onClose={() => setFile(null)} size="sm" title="Mark as filed" footer={<><Button variant="secondary" onClick={() => setFile(null)}>Cancel</Button><Button onClick={() => { if (file) { markFiled(file, ack || undefined); toast("Marked as filed"); } setFile(null); }}>Confirm</Button></>}>
        <Field label="Acknowledgement / ARN number" help="Optional — shared with the client."><Input value={ack} onChange={(e) => setAck(e.target.value)} /></Field>
      </Modal>
    </>
  );
}
