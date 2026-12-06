"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  ListChecks,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { Badge, Card, EmptyState, PageHeader, Pills, SearchInput } from "@/components/ui";
import { TASK_STATUS, fmtDate, todayISO } from "@/lib/utils";

export default function PartnerHome() {
  const { db, user } = useStore();
  const [f, setF] = useState<"open" | "done" | "all">("open");
  const [q, setQ] = useState("");

  const today = todayISO();
  const mine = useMemo(
    () => (user ? db.tasks.filter((t) => t.partnerId === user.id) : []),
    [db.tasks, user],
  );

  const assignedCount = mine.filter((t) => t.status === "assigned").length;
  const inProgressCount = mine.filter((t) => t.status === "in_progress").length;
  const doneCount = mine.filter((t) => t.status === "done").length;
  const overdueCount = mine.filter((t) => t.status !== "done" && t.dueOn < today).length;

  const list = useMemo(() => {
    return mine
      .filter((t) => (f === "all" ? true : f === "done" ? t.status === "done" : t.status !== "done"))
      .filter((t) => {
        if (!q) return true;
        const eng = db.engagements.find((e) => e.id === t.engagementId);
        const svc = db.services.find((x) => x.id === eng?.serviceId);
        const cl = db.clients.find((x) => x.id === eng?.clientId);
        return `${t.title} ${svc?.name ?? ""} ${cl?.name ?? ""}`.toLowerCase().includes(q.toLowerCase());
      })
      .sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  }, [mine, f, q, db.engagements, db.services, db.clients]);

  if (!user) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Hello, ${user.name.split(" ")[0]}`}
        subtitle="Track your assigned client filings, update execution progress, and upload deliverables on time."
      />

      {/* 4-Column Balanced KPI Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Assigned</span>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand">
              <ListChecks size={18} />
            </span>
          </div>
          <div className="mt-3 font-display text-3xl text-ink">{assignedCount}</div>
          <p className="mt-1 text-xs text-slate-500">Ready to start</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">In Progress</span>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-violet-50 text-violet-700">
              <Clock size={18} />
            </span>
          </div>
          <div className="mt-3 font-display text-3xl text-ink">{inProgressCount}</div>
          <p className="mt-1 text-xs text-slate-500">Currently active</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Overdue</span>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-red-50 text-red-600">
              <AlertTriangle size={18} />
            </span>
          </div>
          <div className="mt-3 font-display text-3xl text-red-600">{overdueCount}</div>
          <p className="mt-1 text-xs text-slate-500">Needs immediate action</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Completed</span>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
              <CheckCircle2 size={18} />
            </span>
          </div>
          <div className="mt-3 font-display text-3xl text-ink">{doneCount}</div>
          <p className="mt-1 text-xs text-slate-500">Delivered filings</p>
        </Card>
      </div>

      {/* Unified Task Queue Card */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 p-4">
          <Pills
            value={f}
            onChange={setF}
            options={[
              { id: "open", label: "Open", count: mine.filter((t) => t.status !== "done").length },
              { id: "done", label: "Done", count: doneCount },
              { id: "all", label: "All", count: mine.length },
            ]}
          />
          <SearchInput value={q} onChange={setQ} placeholder="Search task, service, or client…" />
        </div>

        {list.length === 0 ? (
          <EmptyState
            icon={<ListChecks size={22} />}
            title="No tasks found"
            text="New assignments from the Book My Records admin will appear here."
          />
        ) : (
          <div className="divide-y divide-line/70">
            {list.map((t) => {
              const eng = db.engagements.find((e) => e.id === t.engagementId);
              const svc = db.services.find((x) => x.id === eng?.serviceId);
              const cl = db.clients.find((x) => x.id === eng?.clientId);
              const late = t.status !== "done" && t.dueOn < today;

              return (
                <Link
                  key={t.id}
                  href={`/partner/tasks/${t.id}`}
                  className="group flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition hover:bg-surface/70"
                >
                  <div className="flex items-start gap-3.5">
                    <span
                      className={`mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                        late
                          ? "bg-red-50 text-red-600"
                          : t.status === "done"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-brand-50 text-brand"
                      }`}
                    >
                      {late ? (
                        <AlertTriangle size={18} />
                      ) : t.status === "done" ? (
                        <CheckCircle2 size={18} />
                      ) : (
                        <CalendarClock size={18} />
                      )}
                    </span>
                    <div>
                      <p className="font-semibold text-ink transition group-hover:text-brand">
                        {t.title}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        {cl?.name && (
                          <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                            <Building2 size={12} className="text-slate-400" /> {cl.name}
                          </span>
                        )}
                        {svc?.name && <span>{svc.name}</span>}
                        <span>
                          Due:{" "}
                          <strong className={late ? "text-red-600" : "text-ink"}>
                            {fmtDate(t.dueOn)}
                          </strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {late && <Badge tone="danger">Overdue</Badge>}
                    <Badge tone={TASK_STATUS[t.status].tone}>{TASK_STATUS[t.status].label}</Badge>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2.5 py-1.5 text-xs font-semibold text-brand transition group-hover:bg-brand group-hover:text-white">
                      Open <ArrowRight size={13} />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
