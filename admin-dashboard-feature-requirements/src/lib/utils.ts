import type {
  ComplianceItem,
  ComplianceStatus,
  Engagement,
  EngagementStatus,
  FieldDef,
  Service,
} from "./types";

export function cn(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

let counter = 0;
export function uid(prefix: string) {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random()
    .toString(36)
    .slice(2, 5)}`;
}

const pad = (n: number) => String(n).padStart(2, "0");
export function toISO(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function parseISO(s: string) {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}
export function todayISO() {
  return toISO(new Date());
}
export function addDays(iso: string, n: number) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}
export function diffDays(a: string, b: string) {
  return Math.round((parseISO(a).getTime() - parseISO(b).getTime()) / 86400000);
}
export function fmtDate(s?: string) {
  if (!s) return "—";
  return parseISO(s).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}
export function fmtDateTime(s?: string) {
  if (!s) return "—";
  return new Date(s).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
export function timeAgo(s: string) {
  const mins = Math.round((Date.now() - new Date(s).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return `${d}d ago`;
}
export function inr(n: number) {
  return "₹" + Math.round(n).toLocaleString("en-IN");
}
export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join("");
}
const MONTHS = [
  "Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec",
];
export function monthLabel(d: Date) {
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export type Tone =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "gold"
  | "purple";

export const ENG_STATUS: Record<
  EngagementStatus,
  { label: string; client: string; tone: Tone }
> = {
  docs_pending: { label: "Documents pending", client: "Action required", tone: "warning" },
  docs_review: { label: "Documents in review", client: "Under review", tone: "info" },
  in_progress: { label: "In progress", client: "Started", tone: "purple" },
  on_hold: { label: "On hold", client: "On hold", tone: "neutral" },
  completed: { label: "Completed", client: "Completed", tone: "success" },
};

export const DOC_STATUS = {
  none: { label: "Not uploaded", tone: "neutral" as Tone },
  pending: { label: "Pending review", tone: "warning" as Tone },
  approved: { label: "Approved", tone: "success" as Tone },
  rejected: { label: "Rejected", tone: "danger" as Tone },
};

export const COMP_STATUS: Record<
  ComplianceStatus | "overdue",
  { label: string; tone: Tone }
> = {
  upcoming: { label: "Upcoming", tone: "info" },
  docs_requested: { label: "Docs requested", tone: "warning" },
  in_progress: { label: "In progress", tone: "purple" },
  filed: { label: "Filed", tone: "success" },
  overdue: { label: "Overdue", tone: "danger" },
};

export const TASK_STATUS = {
  assigned: { label: "Assigned", tone: "info" as Tone },
  in_progress: { label: "In progress", tone: "purple" as Tone },
  done: { label: "Done", tone: "success" as Tone },
};

export function compStatus(
  c: ComplianceItem,
  today = todayISO(),
): ComplianceStatus | "overdue" {
  if (c.status !== "filed" && c.dueOn < today) return "overdue";
  return c.status;
}

export function fileFields(s?: Service) {
  return (s?.fields ?? []).filter((f) => f.type === "file");
}
export function sectionsOf(fields: FieldDef[]) {
  const out: string[] = [];
  fields.forEach((f) => {
    if (!out.includes(f.section)) out.push(f.section);
  });
  return out;
}

export function docProgress(e: Engagement, s?: Service) {
  const ff = fileFields(s).filter((f) => f.required);
  const done = ff.filter((f) => e.files[f.id]).length;
  const approved = ff.filter((f) => e.files[f.id]?.status === "approved").length;
  return { total: ff.length, uploaded: done, approved };
}

export function engProgress(e: Engagement, s?: Service) {
  if (!s) return 0;
  if (e.status === "completed") return 100;
  const steps = s.process.length || 1;
  return Math.round((Math.min(e.stage, steps) / steps) * 100);
}

/** Generate upcoming compliance periods for a recurring service. */
export function genCompliance(
  e: Engagement,
  s: Service,
  today = todayISO(),
): ComplianceItem[] {
  const r = s.compliance;
  if (!r) return [];
  const base = parseISO(today);
  const dd = Math.min(r.dueDay, 28);
  const out: ComplianceItem[] = [];
  const mk = (due: Date, period: string) =>
    out.push({
      id: uid("cp"),
      clientId: e.clientId,
      engagementId: e.id,
      serviceId: s.id,
      period,
      dueOn: toISO(due),
      status: "upcoming",
      partnerId: e.partnerId,
    });
  if (r.frequency === "monthly") {
    let d = new Date(base.getFullYear(), base.getMonth(), dd, 12);
    if (d < base) d = new Date(base.getFullYear(), base.getMonth() + 1, dd, 12);
    for (let i = 0; i < 3; i++) {
      const due = new Date(d.getFullYear(), d.getMonth() + i, dd, 12);
      mk(due, monthLabel(new Date(due.getFullYear(), due.getMonth() - 1, 1)));
    }
  } else if (r.frequency === "quarterly") {
    const qMonths = [0, 3, 6, 9];
    let y = base.getFullYear();
    let count = 0;
    while (count < 2) {
      for (const m of qMonths) {
        const due = new Date(y, m, dd, 12);
        if (due >= base && count < 2) {
          const start = new Date(y, m - 3, 1);
          const end = new Date(y, m - 1, 1);
          mk(due, `${monthLabel(start)} – ${monthLabel(end)}`);
          count++;
        }
      }
      y++;
    }
  } else {
    const m = (r.dueMonth ?? 7) - 1;
    const day = (y: number) => Math.min(r.dueDay, new Date(y, m + 1, 0).getDate());
    let due = new Date(base.getFullYear(), m, day(base.getFullYear()), 12);
    if (due < base) due = new Date(base.getFullYear() + 1, m, day(base.getFullYear() + 1), 12);
    mk(due, `FY ${due.getFullYear() - 1}-${String(due.getFullYear()).slice(2)}`);
  }
  return out;
}

export const FORM_TEMPLATES: Record<
  string,
  { label: string; fields: Omit<FieldDef, "id">[] }
> = {
  kyc: {
    label: "Basic KYC",
    fields: [
      { section: "KYC details", label: "Full name (as per PAN)", type: "text", required: true },
      { section: "KYC details", label: "Date of birth", type: "date", required: true },
      { section: "KYC details", label: "PAN card", type: "file", required: true },
      { section: "KYC details", label: "Aadhaar card", type: "file", required: true },
      { section: "KYC details", label: "Passport size photo", type: "file", required: true },
    ],
  },
  business: {
    label: "Business details",
    fields: [
      { section: "Business details", label: "Business name", type: "text", required: true },
      { section: "Business details", label: "Registered address", type: "textarea", required: true },
      { section: "Business details", label: "Nature of business", type: "text", required: true },
      { section: "Business details", label: "Address proof (rent agreement / electricity bill)", type: "file", required: true },
    ],
  },
  bank: {
    label: "Bank & financial docs",
    fields: [
      { section: "Bank & financials", label: "Cancelled cheque / bank proof", type: "file", required: true },
      { section: "Bank & financials", label: "Last 12 months bank statement", type: "file", required: false },
      { section: "Bank & financials", label: "Annual turnover (₹)", type: "number", required: false },
    ],
  },
};
