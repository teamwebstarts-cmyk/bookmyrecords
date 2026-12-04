"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { makeSeed } from "./seed";
import type {
  Client,
  ComplianceItem,
  DB,
  Engagement,
  EngagementStatus,
  Partner,
  Payment,
  Reminder,
  Role,
  Service,
  Session,
  Task,
  TimelineEvent,
} from "./types";
import {
  addDays,
  diffDays,
  fileFields,
  genCompliance,
  todayISO,
  uid,
} from "./utils";

const KEY = "bmr-portal-data-v1";
const SKEY = "bmr-portal-session-v1";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

export interface AssignInput {
  clientId: string;
  serviceId: string;
  amount: number;
  paidNow: number;
  method: Payment["method"];
  startedOn: string;
  partnerId?: string;
  instructions?: string;
}

export interface Store {
  ready: boolean;
  db: DB;
  session: Session | null;
  user: { id: string; name: string; email: string; role: Role } | null;
  lookupEmail: (
    email: string,
  ) => { role: Role; userId: string; name: string; blocked?: string } | null;
  login: (role: Role, userId: string) => void;
  logout: () => void;
  resetDemo: () => void;

  addClient: (c: Omit<Client, "id" | "createdAt">) => Result<{ id: string }>;
  updateClient: (id: string, patch: Partial<Client>) => Result;
  deleteClient: (id: string) => void;

  addService: (s: Omit<Service, "id">) => string;
  updateService: (id: string, patch: Partial<Service>) => void;
  deleteService: (id: string) => Result;
  duplicateService: (id: string) => void;

  assignService: (i: AssignInput) => string;
  updateEngagement: (id: string, patch: Partial<Engagement>) => void;
  setEngStatus: (id: string, status: EngagementStatus) => void;
  setStage: (id: string, stage: number) => void;
  deleteEngagement: (id: string) => void;
  saveFormData: (id: string, values: Record<string, string>) => void;
  submitForm: (id: string, values: Record<string, string>) => void;
  uploadFile: (
    id: string,
    fieldId: string,
    file: { name: string; sizeKb: number },
  ) => void;
  removeFile: (id: string, fieldId: string) => void;
  reviewFile: (
    id: string,
    fieldId: string,
    status: "approved" | "rejected",
    note?: string,
  ) => void;

  addPayment: (p: Omit<Payment, "id" | "createdAt">) => void;
  markPaid: (id: string, ref?: string) => void;
  deletePayment: (id: string) => void;

  addPartner: (p: Omit<Partner, "id">) => Result;
  updatePartner: (id: string, patch: Partial<Partner>) => Result;
  deletePartner: (id: string) => Result;

  createTask: (t: Omit<Task, "id" | "createdAt" | "outputs" | "status">) => void;
  setTaskStatus: (id: string, status: Task["status"]) => void;
  completeTask: (id: string, outputs: string[], note?: string) => void;
  deleteTask: (id: string) => void;
  addTaskOutput: (id: string, name: string) => void;

  updateCompliance: (id: string, patch: Partial<ComplianceItem>) => void;
  markFiled: (id: string, ackRef?: string) => void;
  requestDocs: (id: string) => void;
  sendReminder: (id: string) => void;
  runReminderSweep: () => number;
  deleteCompliance: (id: string) => void;

  sendMessage: (clientId: string, from: "admin" | "client", text: string) => void;
  markThreadRead: (clientId: string, side: "admin" | "client") => void;
}

const Ctx = createContext<Store | null>(null);

export function useStore() {
  const c = useContext(Ctx);
  if (!c) throw new Error("StoreProvider missing");
  return c;
}

const evt = (text: string, actor: string): TimelineEvent => ({
  id: uid("tl"),
  at: new Date().toISOString(),
  text,
  actor,
});

function withLog(db: DB, text: string, clientId?: string): DB {
  return {
    ...db,
    activity: [
      { id: uid("a"), at: new Date().toISOString(), text, clientId },
      ...db.activity,
    ].slice(0, 60),
  };
}

function mapEng(
  db: DB,
  id: string,
  fn: (e: Engagement, s: Service | undefined) => Engagement,
): DB {
  return {
    ...db,
    engagements: db.engagements.map((e) =>
      e.id === id
        ? fn(
            e,
            db.services.find((s) => s.id === e.serviceId),
          )
        : e,
    ),
  };
}

/** Automatic status rules after form / document changes. */
function settle(e: Engagement, s: Service | undefined, actor: string): Engagement {
  if (!s) return e;
  if (e.status !== "docs_pending" && e.status !== "docs_review") return e;
  const req = fileFields(s).filter((f) => f.required);
  const anyRejected = Object.values(e.files).some((f) => f.status === "rejected");
  const allUploaded = req.every((f) => e.files[f.id]);
  const allApproved = req.every((f) => e.files[f.id]?.status === "approved");
  let status: EngagementStatus = e.status;
  let text = "";
  let stage = e.stage;
  if (anyRejected) status = "docs_pending";
  else if (e.formSubmitted && allApproved) {
    status = "in_progress";
    stage = Math.max(stage, 1);
    text = "All required documents approved — work started";
  } else if (e.formSubmitted && allUploaded) {
    status = "docs_review";
    if (e.status !== "docs_review") text = "Documents sent for review";
  }
  if (status === e.status) return e;
  return {
    ...e,
    status,
    stage,
    timeline: text ? [...e.timeline, evt(text, actor)] : e.timeline,
  };
}

export function computeSweep(db: DB): Reminder[] {
  const today = todayISO();
  const out: Reminder[] = [];
  for (const c of db.compliance) {
    if (c.status === "filed") continue;
    const svc = db.services.find((s) => s.id === c.serviceId);
    const days = diffDays(c.dueOn, today);
    const sent = (l: number) =>
      db.reminders.some((r) => r.complianceId === c.id && r.leadDays === l);
    let lead: number | null = null;
    let message = "";
    const name = svc?.name ?? "Filing";
    if (days < 0) {
      if (!sent(-1)) {
        lead = -1;
        message = `${name} (${c.period}) is overdue by ${Math.abs(days)} day(s). Late fees may apply — please share the pending data immediately.`;
      }
    } else {
      const leads = [...(svc?.compliance?.leadDays ?? [7, 3, 1]), 0].sort((a, b) => a - b);
      const L = leads.find((l) => l >= days);
      if (L !== undefined && !sent(L)) {
        lead = L;
        message =
          days === 0
            ? `${name} (${c.period}) is due today.`
            : `${name} (${c.period}) is due in ${days} day(s). Please upload your documents to avoid penalties.`;
      }
    }
    if (lead === null) continue;
    (["Email", "WhatsApp", "In-app"] as const).forEach((channel) =>
      out.push({
        id: uid("r"),
        complianceId: c.id,
        clientId: c.clientId,
        at: new Date().toISOString(),
        channel,
        leadDays: lead as number,
        message,
      }),
    );
  }
  return out;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<DB | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const dbRef = useRef<DB | null>(null);
  const sessRef = useRef<Session | null>(null);

  useEffect(() => {
    let active = true;
    let sess: Session | null = null;
    try {
      const raw = localStorage.getItem(SKEY);
      if (raw) sess = JSON.parse(raw) as Session;
    } catch {
      sess = null;
    }
    setSession(sess);

    fetch("/api/portal/db", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("HTTP " + res.status))))
      .then((payload: { ok?: boolean; db?: DB }) => {
        if (!active) return;
        const data = payload?.db && Array.isArray(payload.db.clients) ? payload.db : makeSeed();
        dbRef.current = data;
        setDb(data);
      })
      .catch(() => {
        if (!active) return;
        let fallback: DB | null = null;
        try {
          const raw = localStorage.getItem(KEY);
          if (raw) fallback = JSON.parse(raw) as DB;
        } catch {
          fallback = null;
        }
        const data = fallback || makeSeed();
        dbRef.current = data;
        setDb(data);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    dbRef.current = db;
    if (db) {
      try {
        localStorage.setItem(KEY, JSON.stringify(db));
      } catch {
        /* ignore quota errors */
      }
    }
  }, [db]);
  useEffect(() => {
    sessRef.current = session;
  }, [session]);

  const syncToServer = useCallback((nextDb: DB) => {
    fetch("/api/portal/db", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ db: nextDb }),
    }).catch((err) => {
      console.error("[Portal Sync] Failed to persist to server:", err);
    });
  }, []);

  const mutate = useCallback(
    (fn: (d: DB) => DB) => {
      setDb((p) => {
        if (!p) return p;
        const n = fn(p);
        dbRef.current = n;
        syncToServer(n);
        return n;
      });
    },
    [syncToServer],
  );

  const actor = () => {
    const s = sessRef.current;
    const d = dbRef.current;
    if (!s || !d) return "System";
    if (s.role === "admin") return "Admin";
    if (s.role === "client") return d.clients.find((c) => c.id === s.userId)?.name ?? "Client";
    return d.partners.find((p) => p.id === s.userId)?.name ?? "Partner";
  };

  const emailTaken = (email: string, except?: string) => {
    const d = dbRef.current!;
    const e = email.trim().toLowerCase();
    return [...d.admins, ...d.clients, ...d.partners].some(
      (u) => u.email.toLowerCase() === e && u.id !== except,
    );
  };

  const store = useMemo<Store | null>(() => {
    if (!db) return null;
    const user = (() => {
      if (!session) return null;
      if (session.role === "admin") {
        const a = db.admins.find((x) => x.id === session.userId);
        return a ? { ...a, role: "admin" as Role } : null;
      }
      if (session.role === "client") {
        const a = db.clients.find((x) => x.id === session.userId);
        return a ? { id: a.id, name: a.name, email: a.email, role: "client" as Role } : null;
      }
      const a = db.partners.find((x) => x.id === session.userId);
      return a ? { id: a.id, name: a.name, email: a.email, role: "partner" as Role } : null;
    })();

    const s: Store = {
      ready: true,
      db,
      session,
      user,
      lookupEmail: (email) => {
        const e = email.trim().toLowerCase();
        const a = db.admins.find((x) => x.email.toLowerCase() === e);
        if (a) return { role: "admin", userId: a.id, name: a.name };
        const c = db.clients.find((x) => x.email.toLowerCase() === e);
        if (c)
          return {
            role: "client",
            userId: c.id,
            name: c.name,
            blocked: c.portalAccess
              ? undefined
              : "Your portal access is currently paused. Please contact your advisor.",
          };
        const p = db.partners.find((x) => x.email.toLowerCase() === e);
        if (p)
          return {
            role: "partner",
            userId: p.id,
            name: p.name,
            blocked: p.active ? undefined : "This partner account is deactivated.",
          };
        return null;
      },
      login: (role, userId) => {
        const sess = { role, userId };
        localStorage.setItem(SKEY, JSON.stringify(sess));
        setSession(sess);
      },
      logout: () => {
        localStorage.removeItem(SKEY);
        setSession(null);
      },
      resetDemo: () => {
        const fresh = makeSeed();
        dbRef.current = fresh;
        setDb(fresh);
        fetch("/api/portal/reset", { method: "POST" }).catch(() => {});
      },

      /* ---------- clients ---------- */
      addClient: (c) => {
        if (emailTaken(c.email)) return { ok: false, error: "This email is already used by another user." };
        const id = uid("c");
        mutate((d) =>
          withLog(
            { ...d, clients: [{ ...c, id, email: c.email.trim(), createdAt: new Date().toISOString() }, ...d.clients] },
            `New client added: ${c.name}`,
            id,
          ),
        );
        return { ok: true, id };
      },
      updateClient: (id, patch) => {
        if (patch.email && emailTaken(patch.email, id))
          return { ok: false, error: "This email is already used by another user." };
        mutate((d) => ({ ...d, clients: d.clients.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
        return { ok: true };
      },
      deleteClient: (id) =>
        mutate((d) => {
          const engIds = d.engagements.filter((e) => e.clientId === id).map((e) => e.id);
          const compIds = d.compliance.filter((c) => c.clientId === id).map((c) => c.id);
          return {
            ...d,
            clients: d.clients.filter((c) => c.id !== id),
            engagements: d.engagements.filter((e) => !engIds.includes(e.id)),
            payments: d.payments.filter((p) => p.clientId !== id),
            compliance: d.compliance.filter((c) => c.clientId !== id),
            reminders: d.reminders.filter((r) => !compIds.includes(r.complianceId)),
            tasks: d.tasks.filter((t) => t.clientId !== id),
            messages: d.messages.filter((m) => m.clientId !== id),
          };
        }),

      /* ---------- services ---------- */
      addService: (sv) => {
        const id = uid("s");
        mutate((d) => ({ ...d, services: [{ ...sv, id }, ...d.services] }));
        return id;
      },
      updateService: (id, patch) =>
        mutate((d) => ({ ...d, services: d.services.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
      deleteService: (id) => {
        const d = dbRef.current!;
        const n = d.engagements.filter((e) => e.serviceId === id).length;
        if (n > 0)
          return { ok: false, error: `${n} client engagement(s) use this service. Deactivate it instead.` };
        mutate((x) => ({ ...x, services: x.services.filter((v) => v.id !== id) }));
        return { ok: true };
      },
      duplicateService: (id) =>
        mutate((d) => {
          const src = d.services.find((x) => x.id === id);
          if (!src) return d;
          const nid = uid("s");
          const copy: Service = {
            ...src,
            id: nid,
            name: `${src.name} (Copy)`,
            fields: src.fields.map((f, i) => ({ ...f, id: `${nid}_f${i + 1}` })),
            active: false,
          };
          return { ...d, services: [copy, ...d.services] };
        }),

      /* ---------- engagements ---------- */
      assignService: (i) => {
        const eid = uid("e");
        mutate((d) => {
          const svc = d.services.find((x) => x.id === i.serviceId);
          const cl = d.clients.find((x) => x.id === i.clientId);
          if (!svc || !cl) return d;
          const needsDocs = fileFields(svc).length > 0;
          const eng: Engagement = {
            id: eid,
            clientId: i.clientId,
            serviceId: i.serviceId,
            status: needsDocs ? "docs_pending" : "in_progress",
            stage: needsDocs ? 0 : 1,
            partnerId: i.partnerId || undefined,
            startedOn: i.startedOn,
            amount: i.amount,
            formData: {},
            files: {},
            formSubmitted: false,
            notes: "",
            timeline: [
              evt(`Service assigned · ${svc.name}`, "Admin"),
              evt("Welcome email with document checklist sent to client", "System"),
            ],
          };
          const payments: Payment[] = [];
          if (i.paidNow > 0)
            payments.push({
              id: uid("pm"),
              clientId: i.clientId,
              engagementId: eid,
              amount: Math.min(i.paidNow, i.amount),
              method: i.method,
              status: "paid",
              createdAt: new Date().toISOString(),
              paidOn: todayISO(),
              ref: "Recorded at assignment",
            });
          const bal = i.amount - i.paidNow;
          if (bal > 0) {
            const pid = uid("pm");
            payments.push({
              id: pid,
              clientId: i.clientId,
              engagementId: eid,
              amount: bal,
              method: "Payment link",
              status: "pending",
              createdAt: new Date().toISOString(),
              link: `https://pay.bookmyrecords.in/l/${pid.slice(-8)}`,
            });
          }
          const comp = genCompliance(eng, svc);
          const tasks: Task[] = i.partnerId
            ? [
                {
                  id: uid("t"),
                  partnerId: i.partnerId,
                  clientId: i.clientId,
                  engagementId: eid,
                  title: `${svc.name} · ${cl.name}`,
                  instructions: i.instructions || "Please handle this engagement as per the checklist.",
                  dueOn: addDays(i.startedOn, svc.tatDays),
                  status: "assigned",
                  outputs: [],
                  createdAt: new Date().toISOString(),
                },
              ]
            : [];
          if (i.partnerId) eng.timeline.push(evt("Partner assigned", "Admin"));
          return withLog(
            {
              ...d,
              engagements: [eng, ...d.engagements],
              payments: [...payments, ...d.payments],
              compliance: [...d.compliance, ...comp],
              tasks: [...tasks, ...d.tasks],
            },
            `Assigned ${svc.name} to ${cl.name}`,
            cl.id,
          );
        });
        return eid;
      },
      updateEngagement: (id, patch) =>
        mutate((d) => mapEng(d, id, (e) => ({ ...e, ...patch }))),
      setEngStatus: (id, status) =>
        mutate((d) =>
          mapEng(d, id, (e, sv) => ({
            ...e,
            status,
            stage: status === "completed" ? sv?.process.length ?? e.stage : e.stage,
            timeline: [...e.timeline, evt(`Status changed to ${status.replace("_", " ")}`, actor())],
          })),
        ),
      setStage: (id, stage) =>
        mutate((d) =>
          mapEng(d, id, (e, sv) => {
            const total = sv?.process.length ?? 1;
            const st = Math.max(0, Math.min(total, stage));
            const done = st >= total;
            return {
              ...e,
              stage: st,
              status: done ? "completed" : e.status === "completed" || e.status === "docs_pending" ? (e.status === "docs_pending" ? e.status : "in_progress") : e.status,
              timeline: [
                ...e.timeline,
                evt(
                  done ? "Service completed" : `Moved to step: ${sv?.process[st] ?? st}`,
                  actor(),
                ),
              ],
            };
          }),
        ),
      deleteEngagement: (id) =>
        mutate((d) => {
          const compIds = d.compliance.filter((c) => c.engagementId === id).map((c) => c.id);
          return {
            ...d,
            engagements: d.engagements.filter((e) => e.id !== id),
            payments: d.payments.filter((p) => p.engagementId !== id),
            compliance: d.compliance.filter((c) => c.engagementId !== id),
            reminders: d.reminders.filter((r) => !compIds.includes(r.complianceId)),
            tasks: d.tasks.filter((t) => t.engagementId !== id),
          };
        }),
      saveFormData: (id, values) =>
        mutate((d) => mapEng(d, id, (e) => ({ ...e, formData: { ...e.formData, ...values } }))),
      submitForm: (id, values) =>
        mutate((d) => {
          const who = actor();
          const next = mapEng(d, id, (e, sv) =>
            settle(
              {
                ...e,
                formData: { ...e.formData, ...values },
                formSubmitted: true,
                timeline: [...e.timeline, evt("Form submitted", who)],
              },
              sv,
              who,
            ),
          );
          const e = next.engagements.find((x) => x.id === id);
          return withLog(next, `${who} submitted the form`, e?.clientId);
        }),
      uploadFile: (id, fieldId, file) =>
        mutate((d) => {
          const who = actor();
          const isAdmin = sessRef.current?.role === "admin";
          return mapEng(d, id, (e, sv) => {
            const label = sv?.fields.find((f) => f.id === fieldId)?.label ?? "Document";
            return settle(
              {
                ...e,
                files: {
                  ...e.files,
                  [fieldId]: {
                    name: file.name,
                    sizeKb: file.sizeKb,
                    by: isAdmin ? "admin" : "client",
                    at: new Date().toISOString(),
                    status: isAdmin ? "approved" : "pending",
                  },
                },
                timeline: [
                  ...e.timeline,
                  evt(`Uploaded: ${label}${isAdmin ? " (on behalf of client)" : ""}`, who),
                ],
              },
              sv,
              who,
            );
          });
        }),
      removeFile: (id, fieldId) =>
        mutate((d) =>
          mapEng(d, id, (e) => {
            const files = { ...e.files };
            delete files[fieldId];
            return { ...e, files };
          }),
        ),
      reviewFile: (id, fieldId, status, note) =>
        mutate((d) => {
          const who = actor();
          return mapEng(d, id, (e, sv) => {
            const f = e.files[fieldId];
            if (!f) return e;
            const label = sv?.fields.find((x) => x.id === fieldId)?.label ?? "Document";
            return settle(
              {
                ...e,
                files: { ...e.files, [fieldId]: { ...f, status, note: status === "rejected" ? note : undefined } },
                timeline: [
                  ...e.timeline,
                  evt(
                    status === "approved" ? `Approved: ${label}` : `Rejected: ${label}${note ? ` — ${note}` : ""}`,
                    who,
                  ),
                ],
              },
              sv,
              who,
            );
          });
        }),

      /* ---------- payments ---------- */
      addPayment: (p) =>
        mutate((d) => ({
          ...d,
          payments: [
            {
              ...p,
              id: uid("pm"),
              createdAt: new Date().toISOString(),
              link:
                p.status === "pending"
                  ? p.link ?? `https://pay.bookmyrecords.in/l/${uid("x").slice(-8)}`
                  : undefined,
              paidOn: p.status === "paid" ? p.paidOn ?? todayISO() : undefined,
            },
            ...d.payments,
          ],
        })),
      markPaid: (id, ref) =>
        mutate((d) => ({
          ...d,
          payments: d.payments.map((p) =>
            p.id === id ? { ...p, status: "paid", paidOn: todayISO(), ref: ref || p.ref || "Manual entry", link: undefined } : p,
          ),
        })),
      deletePayment: (id) => mutate((d) => ({ ...d, payments: d.payments.filter((p) => p.id !== id) })),

      /* ---------- partners & tasks ---------- */
      addPartner: (p) => {
        if (emailTaken(p.email)) return { ok: false, error: "This email is already used by another user." };
        mutate((d) => ({ ...d, partners: [...d.partners, { ...p, id: uid("p") }] }));
        return { ok: true };
      },
      updatePartner: (id, patch) => {
        if (patch.email && emailTaken(patch.email, id))
          return { ok: false, error: "This email is already used by another user." };
        mutate((d) => ({ ...d, partners: d.partners.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
        return { ok: true };
      },
      deletePartner: (id) => {
        const d = dbRef.current!;
        const open = d.tasks.filter((t) => t.partnerId === id && t.status !== "done").length;
        if (open > 0) return { ok: false, error: `${open} open task(s) assigned. Reassign them first.` };
        mutate((x) => ({
          ...x,
          partners: x.partners.filter((p) => p.id !== id),
          tasks: x.tasks.filter((t) => t.partnerId !== id),
          engagements: x.engagements.map((e) => (e.partnerId === id ? { ...e, partnerId: undefined } : e)),
          compliance: x.compliance.map((c) => (c.partnerId === id ? { ...c, partnerId: undefined } : c)),
        }));
        return { ok: true };
      },
      createTask: (t) =>
        mutate((d) =>
          withLog(
            {
              ...d,
              tasks: [{ ...t, id: uid("t"), status: "assigned", outputs: [], createdAt: new Date().toISOString() }, ...d.tasks],
              engagements: d.engagements.map((e) =>
                e.id === t.engagementId
                  ? { ...e, partnerId: t.partnerId, timeline: [...e.timeline, evt(`Task assigned: ${t.title}`, "Admin")] }
                  : e,
              ),
            },
            `Task assigned: ${t.title}`,
            t.clientId,
          ),
        ),
      setTaskStatus: (id, status) =>
        mutate((d) => ({ ...d, tasks: d.tasks.map((t) => (t.id === id ? { ...t, status } : t)) })),
      addTaskOutput: (id, name) =>
        mutate((d) => ({
          ...d,
          tasks: d.tasks.map((t) =>
            t.id === id ? { ...t, outputs: [...t.outputs, { name, at: new Date().toISOString() }] } : t,
          ),
        })),
      completeTask: (id, outputs, note) =>
        mutate((d) => {
          const t = d.tasks.find((x) => x.id === id);
          if (!t) return d;
          const who = actor();
          const nd: DB = {
            ...d,
            tasks: d.tasks.map((x) =>
              x.id === id
                ? {
                    ...x,
                    status: "done",
                    note,
                    doneAt: new Date().toISOString(),
                    outputs: [...x.outputs, ...outputs.map((n) => ({ name: n, at: new Date().toISOString() }))],
                  }
                : x,
            ),
            compliance: t.complianceId
              ? d.compliance.map((c) =>
                  c.id === t.complianceId ? { ...c, status: "filed", filedOn: todayISO() } : c,
                )
              : d.compliance,
            engagements: d.engagements.map((e) =>
              e.id === t.engagementId
                ? { ...e, timeline: [...e.timeline, evt(`Task completed: ${t.title}`, who)] }
                : e,
            ),
          };
          return withLog(nd, `${who} completed task: ${t.title}`, t.clientId);
        }),
      deleteTask: (id) => mutate((d) => ({ ...d, tasks: d.tasks.filter((t) => t.id !== id) })),

      /* ---------- compliance ---------- */
      updateCompliance: (id, patch) =>
        mutate((d) => ({ ...d, compliance: d.compliance.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),
      markFiled: (id, ackRef) =>
        mutate((d) => ({
          ...d,
          compliance: d.compliance.map((c) =>
            c.id === id ? { ...c, status: "filed", filedOn: todayISO(), ackRef: ackRef || c.ackRef } : c,
          ),
        })),
      requestDocs: (id) =>
        mutate((d) => {
          const c = d.compliance.find((x) => x.id === id);
          if (!c) return d;
          const svc = d.services.find((x) => x.id === c.serviceId);
          return {
            ...d,
            compliance: d.compliance.map((x) => (x.id === id ? { ...x, status: "docs_requested" } : x)),
            reminders: [
              {
                id: uid("r"),
                complianceId: id,
                clientId: c.clientId,
                at: new Date().toISOString(),
                channel: "In-app",
                leadDays: 99,
                message: `Documents requested for ${svc?.name ?? "filing"} (${c.period}). Please upload them in your portal.`,
              },
              ...d.reminders,
            ],
          };
        }),
      sendReminder: (id) =>
        mutate((d) => {
          const c = d.compliance.find((x) => x.id === id);
          if (!c) return d;
          const svc = d.services.find((x) => x.id === c.serviceId);
          const message = `Reminder: ${svc?.name ?? "Filing"} (${c.period}) is due on ${c.dueOn}.`;
          return {
            ...d,
            reminders: [
              ...(["Email", "WhatsApp", "In-app"] as const).map((channel) => ({
                id: uid("r"),
                complianceId: id,
                clientId: c.clientId,
                at: new Date().toISOString(),
                channel,
                leadDays: 99,
                message,
              })),
              ...d.reminders,
            ],
          };
        }),
      runReminderSweep: () => {
        const list = computeSweep(dbRef.current!);
        if (list.length)
          mutate((d) => withLog({ ...d, reminders: [...list, ...d.reminders] }, `Reminder sweep sent ${list.length} notification(s)`));
        return list.length;
      },
      deleteCompliance: (id) =>
        mutate((d) => ({
          ...d,
          compliance: d.compliance.filter((c) => c.id !== id),
          reminders: d.reminders.filter((r) => r.complianceId !== id),
        })),

      /* ---------- messages ---------- */
      sendMessage: (clientId, from, text) =>
        mutate((d) => {
          const cl = d.clients.find((c) => c.id === clientId);
          return {
            ...d,
            messages: [
              ...d.messages,
              {
                id: uid("m"),
                clientId,
                from,
                sender: from === "admin" ? "BookMyRecords Team" : cl?.name ?? "Client",
                text,
                at: new Date().toISOString(),
                readByAdmin: from === "admin",
                readByClient: from === "client",
              },
            ],
          };
        }),
      markThreadRead: (clientId, side) =>
        mutate((d) => {
          const needs = d.messages.some(
            (m) => m.clientId === clientId && (side === "admin" ? !m.readByAdmin : !m.readByClient),
          );
          if (!needs) return d;
          return {
            ...d,
            messages: d.messages.map((m) =>
              m.clientId === clientId
                ? side === "admin"
                  ? { ...m, readByAdmin: true }
                  : { ...m, readByClient: true }
                : m,
            ),
          };
        }),
    };
    return s;
  }, [db, session, mutate]);

  if (!store) {
    return (
      <div className="grid min-h-screen place-items-center bg-surface">
        <div className="flex items-center gap-3 text-sm text-slate-500">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          Loading BookMyRecords…
        </div>
      </div>
    );
  }
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}
