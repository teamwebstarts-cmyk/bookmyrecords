"use client";

import Link from "next/link";
import { AlertCircle, ArrowRight, BellRing, CalendarClock, FileText, MessageCircle, Phone, Sparkles } from "lucide-react";
import { useStore } from "@/lib/store";
import { Badge, Card, CardHeader, EmptyState, ProgressBar } from "@/components/ui";
import { DueChip, EngBadge } from "@/components/shared";
import { docProgress, engProgress, fmtDate, fmtDateTime } from "@/lib/utils";
import type { Engagement } from "@/lib/types";

export default function ClientHome() {
  const { db, user } = useStore();
  if (!user) return null;
  const engs = db.engagements.filter((e) => e.clientId === user.id);
  const comps = db.compliance.filter((c) => c.clientId === user.id && c.status !== "filed").sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  const reminders = db.reminders.filter((r) => r.clientId === user.id && r.channel === "In-app").sort((a, b) => b.at.localeCompare(a.at)).slice(0, 4);
  const svc = (id: string) => db.services.find((s) => s.id === id);

  type Action = { e: Engagement; text: string; tone: "danger" | "warning" };
  const actions = engs.flatMap((e): Action[] => {
    const s = svc(e.serviceId);
    if (!s) return [];
    const rejected = Object.entries(e.files).filter(([, f]) => f.status === "rejected");
    if (rejected.length) return [{ e, text: `${rejected.length} document(s) rejected for ${s.name} — please re-upload`, tone: "danger" as const }];
    if (e.status === "docs_pending") {
      const dp = docProgress(e, s);
      return [{ e, text: `${s.name}: ${dp.total - dp.uploaded} required document(s) still needed`, tone: "warning" as const }];
    }
    return [];
  });

  return (
    <>
      <div
        className="relative mb-6 overflow-hidden rounded-2xl bg-[#071d4b] p-6 text-white shadow-card sm:p-8"
        style={{
          backgroundColor: "#071d4b",
          backgroundImage:
            "radial-gradient(rgba(255, 255, 255, 0.12) 1px, transparent 1px), radial-gradient(120% 140% at 0% 0%, #1d54c9 0%, #0b3a99 42%, #071d4b 100%)",
          backgroundSize: "18px 18px, 100% 100%",
        }}
      >
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-cyan/25 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-6">
          <div>
            <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-cyan"><Sparkles size={14} className="text-gold" /> Welcome back</p>
            <h1 className="text-4xl">Hello, {user.name.split(" ")[0]}</h1>
            <p className="mt-2 max-w-md text-sm text-blue-100/80">
              {engs.length ? `You have ${engs.length} service${engs.length > 1 ? "s" : ""} with us. Track progress, upload documents and chat with your advisor here.` : "Your advisor will add your purchased services here shortly."}
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/15 backdrop-blur">
            <p className="text-xs text-blue-100/70">Your advisory desk</p>
            <p className="font-semibold">Book My Records Team</p>
            <div className="mt-3 flex gap-2">
              <a href="tel:+919669693315" className="inline-flex items-center gap-1.5 rounded-lg bg-gold px-3 py-2 text-xs font-semibold text-navy"><Phone size={14} /> Call</a>
              <Link href="/client/messages" className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-2 text-xs font-semibold hover:bg-white/25"><MessageCircle size={14} /> Chat</Link>
            </div>
          </div>
        </div>
      </div>

      {actions.length > 0 && (
        <div className="mb-6 space-y-2">
          {actions.map((a) => (
            <Link key={a.e.id} href={`/client/services/${a.e.id}`} className={`flex items-center gap-3 rounded-xl border p-3.5 text-sm font-medium transition hover:shadow-md ${a.tone === "danger" ? "border-red-200 bg-red-50 text-red-700" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
              <AlertCircle size={18} /> <span className="flex-1">{a.text}</span> <span className="flex items-center gap-1 text-xs font-bold">Fix now <ArrowRight size={14} /></span>
            </Link>
          ))}
        </div>
      )}

      <h2 className="mb-3 text-2xl text-navy">My services</h2>
      {engs.length === 0 ? (
        <Card><EmptyState icon={<FileText size={22} />} title="No services yet" text="Once your advisor adds a purchased service, it will appear here as a card." /></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {engs.map((e) => {
            const s = svc(e.serviceId)!;
            const dp = docProgress(e, s);
            return (
              <Link key={e.id} href={`/client/services/${e.id}`}>
                <Card className="h-full p-5 transition hover:-translate-y-1 hover:border-brand/40 hover:shadow-lg">
                  <div className="flex items-start justify-between gap-2">
                    <Badge tone="info">{s.category}</Badge>
                    <EngBadge status={e.status} client />
                  </div>
                  <p className="mt-3 text-[17px] font-semibold leading-snug text-ink">{s.name}</p>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-500">{s.description}</p>
                  <div className="mt-5">
                    <div className="mb-1.5 flex justify-between text-xs text-slate-500">
                      <span>{e.status === "completed" ? "Completed" : s.process[Math.min(e.stage, s.process.length - 1)]}</span>
                      <b className="text-ink">{engProgress(e, s)}%</b>
                    </div>
                    <ProgressBar value={engProgress(e, s)} />
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-line/70 pt-3 text-xs">
                    <span className="text-slate-500">{dp.total ? `${dp.uploaded}/${dp.total} documents` : "No documents needed"}</span>
                    <span className="flex items-center gap-1 font-semibold text-brand">{e.status === "docs_pending" ? "Continue form" : "View details"} <ArrowRight size={13} /></span>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Upcoming filings" icon={<CalendarClock size={16} />} action={<Link href="/client/compliance" className="text-xs font-semibold text-brand">View all</Link>} />
          <div className="divide-y divide-line/70">
            {comps.slice(0, 4).map((c) => (
              <div key={c.id} className="flex items-center justify-between px-5 py-3">
                <div><p className="text-sm font-medium">{svc(c.serviceId)?.name}</p><p className="text-xs text-slate-500">{c.period} · due {fmtDate(c.dueOn)}</p></div>
                <DueChip dueOn={c.dueOn} />
              </div>
            ))}
            {!comps.length && <EmptyState icon={<CalendarClock size={20} />} title="No upcoming filings" text="Compliance deadlines appear here if you have a filing service." />}
          </div>
        </Card>
        <Card>
          <CardHeader title="Reminders & updates" icon={<BellRing size={16} />} />
          <div className="divide-y divide-line/70">
            {reminders.map((r) => (
              <div key={r.id} className="px-5 py-3"><p className="text-sm text-ink">{r.message}</p><p className="mt-0.5 text-xs text-slate-400">{fmtDateTime(r.at)}</p></div>
            ))}
            {!reminders.length && <EmptyState icon={<BellRing size={20} />} title="Nothing new" text="We'll remind you before every due date." />}
          </div>
        </Card>
      </div>
    </>
  );
}
