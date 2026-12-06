"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BriefcaseBusiness,
  CalendarClock,
  FileCheck2,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { Button, Card, CardHeader, EmptyState, PageHeader, StatCard, useToast } from "@/components/ui";
import { AssignServiceModal, ClientFormModal } from "@/components/admin-modals";
import { CompBadge, DueChip } from "@/components/shared";
import { compStatus, diffDays, fmtDate, inr, timeAgo, todayISO } from "@/lib/utils";

export default function AdminDashboard() {
  const { db, runReminderSweep } = useStore();
  const router = useRouter();
  const toast = useToast();
  const [addOpen, setAddOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const today = todayISO();

  const activeClients = db.clients.filter((c) => c.portalAccess).length;
  const activeEngs = db.engagements.filter((e) => e.status !== "completed").length;
  const pendingDocs = db.engagements
    .map((e) => ({ e, n: Object.values(e.files).filter((f) => f.status === "pending").length }))
    .filter((x) => x.n > 0);
  const docsCount = pendingDocs.reduce((n, x) => n + x.n, 0);
  const open = db.compliance.filter((c) => c.status !== "filed");
  const due7 = open.filter((c) => diffDays(c.dueOn, today) >= 0 && diffDays(c.dueOn, today) <= 7);
  const overdue = open.filter((c) => compStatus(c) === "overdue");
  const outstanding = db.payments.filter((p) => p.status === "pending").reduce((n, p) => n + p.amount, 0);
  const unread = db.messages.filter((m) => !m.readByAdmin);
  const unpaid = db.payments.filter((p) => p.status === "pending");

  const attention: { icon: React.ReactNode; text: string; href: string; tone: string }[] = [
    ...overdue.map((c) => {
      const cl = db.clients.find((x) => x.id === c.clientId);
      const sv = db.services.find((x) => x.id === c.serviceId);
      return { icon: <AlertTriangle size={16} />, text: `${sv?.name} · ${c.period} for ${cl?.name} is overdue`, href: "/admin/compliance", tone: "bg-red-50 text-red-600" };
    }),
    ...pendingDocs.map(({ e, n }) => {
      const cl = db.clients.find((x) => x.id === e.clientId);
      const sv = db.services.find((x) => x.id === e.serviceId);
      return { icon: <FileCheck2 size={16} />, text: `${n} document(s) to review · ${sv?.name} (${cl?.name})`, href: `/admin/engagements/${e.id}`, tone: "bg-amber-50 text-amber-600" };
    }),
    ...unread.slice(0, 3).map((m) => ({
      icon: <MessageSquare size={16} />,
      text: `New message from ${m.sender}: “${m.text.slice(0, 50)}${m.text.length > 50 ? "…" : ""}”`,
      href: "/admin/messages",
      tone: "bg-blue-50 text-blue-600",
    })),
    ...unpaid.slice(0, 3).map((p) => {
      const cl = db.clients.find((x) => x.id === p.clientId);
      return { icon: <Wallet size={16} />, text: `${inr(p.amount)} balance pending from ${cl?.name}`, href: "/admin/payments", tone: "bg-violet-50 text-violet-600" };
    }),
  ];

  const upcoming = [...open].sort((a, b) => a.dueOn.localeCompare(b.dueOn)).slice(0, 6);

  const sweep = () => {
    const n = runReminderSweep();
    toast(n ? `${n} reminder(s) sent to clients` : "All reminders are already up to date");
  };

  return (
    <>
      <PageHeader
        title="Good day, Saket"
        subtitle="Here's what needs your attention today."
        actions={
          <>
            <Button variant="secondary" onClick={() => setAddOpen(true)}><UserPlus size={16} /> Add client</Button>
            <Button onClick={() => setAssignOpen(true)}><Plus size={16} /> Assign service</Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Active clients" value={activeClients} icon={<Users size={16} />} href="/admin/clients" hint={`${db.clients.length} total`} />
        <StatCard label="Running services" value={activeEngs} icon={<BriefcaseBusiness size={16} />} href="/admin/engagements" tone="violet" hint={`${db.engagements.length} assigned`} />
        <StatCard label="Docs to review" value={docsCount} icon={<FileCheck2 size={16} />} href="/admin/documents" tone="gold" hint="Awaiting approval" />
        <StatCard label="Due in 7 days" value={due7.length} icon={<CalendarClock size={16} />} href="/admin/compliance" tone="green" hint="Compliance filings" />
        <StatCard label="Overdue" value={overdue.length} icon={<AlertTriangle size={16} />} href="/admin/compliance" tone="red" hint="Penalty risk" />
        <StatCard label="Outstanding" value={inr(outstanding)} icon={<Wallet size={16} />} href="/admin/payments" tone="gold" hint={`${unpaid.length} pending`} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Needs attention" subtitle="Most urgent first" icon={<AlertTriangle size={16} />} />
          {attention.length === 0 ? (
            <EmptyState icon={<Sparkles size={22} />} title="You're all caught up" text="No overdue filings, pending reviews or unpaid balances." />
          ) : (
            <ul className="divide-y divide-line/70">
              {attention.slice(0, 9).map((a, i) => (
                <li key={i}>
                  <Link href={a.href} className="flex items-center gap-3 px-5 py-3 transition hover:bg-surface">
                    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${a.tone}`}>{a.icon}</span>
                    <span className="text-sm text-ink">{a.text}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div
          className="relative overflow-hidden rounded-[14px] bg-[#071d4b] p-5 text-white shadow-card"
          style={{
            backgroundColor: "#071d4b",
            backgroundImage:
              "radial-gradient(rgba(255, 255, 255, 0.12) 1px, transparent 1px), radial-gradient(120% 140% at 0% 0%, #1d54c9 0%, #0b3a99 42%, #071d4b 100%)",
            backgroundSize: "18px 18px, 100% 100%",
          }}
        >
          <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-cyan/25 blur-3xl" />
          <div className="relative">
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-cyan">
              <Sparkles size={14} className="text-gold" /> AI daily brief
            </div>
            <ul className="space-y-3 text-sm leading-relaxed text-blue-50">
              <li>• <b className="text-gold">{due7.length}</b> filing(s) due this week{overdue.length ? <> and <b className="text-red-300">{overdue.length}</b> already overdue.</> : "."}</li>
              <li>• <b className="text-gold">{docsCount}</b> uploaded document(s) from {pendingDocs.length} client(s) are waiting for your review.</li>
              <li>• {inr(outstanding)} is pending collection across {unpaid.length} payment link(s).</li>
              <li>• {db.clients.filter((c) => !db.engagements.some((e) => e.clientId === c.id)).length} client(s) have no service assigned yet.</li>
            </ul>
            <Button variant="gold" className="mt-5 w-full" onClick={sweep}><Send size={15} /> Run reminder sweep</Button>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Upcoming compliance" icon={<CalendarClock size={16} />} action={<Link href="/admin/compliance" className="text-xs font-semibold text-brand hover:underline">View all</Link>} />
          <div className="divide-y divide-line/70">
            {upcoming.map((c) => {
              const cl = db.clients.find((x) => x.id === c.clientId);
              const sv = db.services.find((x) => x.id === c.serviceId);
              return (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                  <div>
                    <p className="text-sm font-medium text-ink">{sv?.name} · {c.period}</p>
                    <p className="text-xs text-slate-500">{cl?.name} · due {fmtDate(c.dueOn)}</p>
                  </div>
                  <div className="flex items-center gap-3"><DueChip dueOn={c.dueOn} /><CompBadge item={c} /></div>
                </div>
              );
            })}
            {!upcoming.length && <EmptyState icon={<CalendarClock size={22} />} title="No upcoming filings" />}
          </div>
        </Card>
        <Card>
          <CardHeader title="Recent activity" />
          <ul className="space-y-4 px-5 py-4">
            {db.activity.slice(0, 7).map((a) => (
              <li key={a.id} className="flex gap-3">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand ring-4 ring-brand-50" />
                <div>
                  <p className="text-sm text-ink">{a.text}</p>
                  <p className="text-xs text-slate-400">{timeAgo(a.at)}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <ClientFormModal open={addOpen} onClose={() => setAddOpen(false)} onSaved={(id) => router.push(`/admin/clients/${id}`)} />
      <AssignServiceModal open={assignOpen} onClose={() => setAssignOpen(false)} onAssigned={(id) => router.push(`/admin/engagements/${id}`)} />
    </>
  );
}
