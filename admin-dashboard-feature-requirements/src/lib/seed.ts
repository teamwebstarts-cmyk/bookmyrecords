import type {
  Activity,
  Category,
  ComplianceItem,
  DB,
  Engagement,
  EngagementStatus,
  FieldDef,
  FieldType,
  FileRec,
  Message,
  Payment,
  Reminder,
  Service,
  Task,
} from "./types";
import { addDays, monthLabel, parseISO, todayISO } from "./utils";

type Def = [string, string, FieldType, boolean?, string[]?];

function fields(sid: string, defs: Def[]): FieldDef[] {
  return defs.map(([section, label, type, required = true, options], i) => ({
    id: `${sid}_f${i + 1}`,
    section,
    label,
    type,
    required,
    options,
  }));
}

function svc(
  id: string,
  name: string,
  category: Category,
  kind: "one-time" | "recurring",
  description: string,
  price: number,
  tatDays: number,
  process: string[],
  defs: Def[],
  compliance?: Service["compliance"],
): Service {
  return {
    id,
    name,
    category,
    kind,
    description,
    price,
    tatDays,
    process,
    fields: fields(id, defs),
    compliance,
    active: true,
  };
}

export function makeSeed(): DB {
  const today = todayISO();
  const d = (n: number) => addDays(today, n);
  const ts = (days: number, hours = 0) =>
    new Date(Date.now() + days * 86400000 + hours * 3600000).toISOString();

  /* ---------------- Services ---------------- */
  const services: Service[] = [
    svc("s_hc", "Business Health Checkup", "Advisory", "one-time",
      "Free AI-assisted diagnostic across 6 pillars followed by a 30-minute advisor debrief.",
      0, 3,
      ["Documents collected", "AI diagnostic run", "Advisor review", "Report & debrief call"],
      [
        ["Company overview", "Business name", "text"],
        ["Company overview", "Sector / industry", "text"],
        ["Company overview", "Annual turnover (₹)", "number"],
        ["Company overview", "Number of employees", "number", false],
        ["Financial summaries", "Latest Profit & Loss statement", "file"],
        ["Financial summaries", "Latest Balance sheet", "file"],
        ["Financial summaries", "GST summary", "file", false],
      ]),
    svc("s_diag", "Business Health Diagnostic (Forensic Audit)", "Advisory", "one-time",
      "Intensive forensic review of ledgers, receivables and unit economics by senior consultants.",
      45000, 21,
      ["Data collection", "Ledger review", "Findings draft", "Roadmap presentation"],
      [
        ["Business context", "Biggest cash-flow concern", "textarea"],
        ["Business context", "Primary business model", "select", true, ["Trading", "Manufacturing", "Services", "Mixed"]],
        ["Books & data", "Ledger export (last 12 months)", "file"],
        ["Books & data", "Bank statements (all accounts)", "file"],
        ["Books & data", "Debtor ageing report", "file"],
        ["Books & data", "Inventory valuation sheet", "file", false],
      ]),
    svc("s_pvt", "Private Limited Company Registration", "Registration", "one-time",
      "End-to-end incorporation: DSC, DIN, name approval, MOA/AOA, PAN/TAN and bank account support.",
      16000, 14,
      ["Documents collected", "DSC & DIN", "Name approval (SPICe+)", "Incorporation filing", "Certificate, PAN & TAN", "Handover"],
      [
        ["Director details", "Director full name", "text"],
        ["Director details", "Date of birth", "date"],
        ["Director details", "Director PAN card", "file"],
        ["Director details", "Director Aadhaar card", "file"],
        ["Director details", "Passport size photo", "file"],
        ["Company details", "Proposed company name – option 1", "text"],
        ["Company details", "Proposed company name – option 2", "text"],
        ["Company details", "Main objects of the company", "textarea"],
        ["Company details", "Authorised capital (₹)", "number"],
        ["Registered office", "Office address proof (rent agreement / sale deed)", "file"],
        ["Registered office", "Electricity bill (not older than 2 months)", "file"],
        ["Registered office", "NOC from owner", "file", false],
      ]),
    svc("s_gst", "GST Registration", "Registration", "one-time",
      "New GSTIN application, ARN tracking and query resolution.",
      3000, 7,
      ["Documents collected", "Application filed (ARN)", "Query resolution", "GSTIN issued"],
      [
        ["Applicant details", "Legal name of business", "text"],
        ["Applicant details", "Constitution of business", "select", true, ["Proprietorship", "Partnership", "LLP", "Private Limited"]],
        ["Applicant details", "Business PAN card", "file"],
        ["Applicant details", "Proprietor / director photo", "file"],
        ["Business place", "Principal place of business address", "textarea"],
        ["Business place", "Address proof", "file"],
        ["Bank details", "Cancelled cheque / bank statement", "file"],
      ]),
    svc("s_msme", "MSME / Udyam Registration", "Registration", "one-time",
      "Udyam certificate for small businesses with NIC code mapping.",
      1500, 3,
      ["Documents collected", "Udyam filing", "Certificate issued"],
      [
        ["Owner details", "Owner Aadhaar number", "text"],
        ["Owner details", "Aadhaar card copy", "file"],
        ["Owner details", "PAN card copy", "file"],
        ["Enterprise details", "Date of commencement", "date"],
        ["Enterprise details", "NIC activity / code", "text"],
        ["Enterprise details", "Investment in plant & machinery (₹)", "number", false],
        ["Enterprise details", "Annual turnover (₹)", "number", false],
      ]),
    svc("s_gstret", "GST Return Filing (Monthly)", "Taxation", "recurring",
      "Monthly GSTR-1 & GSTR-3B preparation and filing with reconciliation.",
      18000, 5,
      ["Data received", "Reconciliation", "Return filed", "Acknowledgement shared"],
      [
        ["Monthly data", "Sales register / invoices", "file"],
        ["Monthly data", "Purchase register / bills", "file"],
        ["Monthly data", "Bank statement", "file", false],
        ["Monthly summary", "Total sales this month (₹)", "number"],
        ["Monthly summary", "Total purchases this month (₹)", "number"],
      ],
      { frequency: "monthly", dueDay: 5, leadDays: [7, 3, 1] }),
    svc("s_acct", "Accounting Outsourcing", "Accounting", "recurring",
      "Bookkeeping, bank reconciliation, invoicing and monthly MIS.",
      36000, 5,
      ["Onboarding & ledger setup", "Monthly bookkeeping", "Bank reconciliation", "MIS report"],
      [
        ["Accounting setup", "Accounting software in use", "select", true, ["Tally", "Zoho Books", "Busy", "Excel", "None"]],
        ["Accounting setup", "Opening trial balance", "file", false],
        ["Monthly data", "Bank statements", "file"],
        ["Monthly data", "Expense vouchers / bills", "file"],
        ["Monthly data", "Sales invoices", "file"],
        ["Monthly data", "Payroll sheet", "file", false],
      ],
      { frequency: "monthly", dueDay: 10, leadDays: [7, 3, 1] }),
    svc("s_itr", "Income Tax Return Filing", "Taxation", "recurring",
      "Annual ITR preparation, tax planning notes and e-filing.",
      4500, 7,
      ["Documents collected", "Computation", "Client approval", "E-filing & ITR-V"],
      [
        ["Personal details", "PAN number", "text"],
        ["Personal details", "Residential status", "select", true, ["Resident", "NRI", "RNOR"]],
        ["Income documents", "Form 16 / income statement", "file", false],
        ["Income documents", "Bank interest certificates", "file", false],
        ["Income documents", "Investment proofs (80C etc.)", "file", false],
        ["Income documents", "Form 26AS / AIS", "file"],
      ],
      { frequency: "annual", dueDay: 31, dueMonth: 7, leadDays: [14, 7, 1] }),
    svc("s_tm", "Trademark Registration", "IPR", "one-time",
      "Search, class selection, application, objection handling.",
      9500, 30,
      ["Documents collected", "Search & class selection", "Application filed", "Examination & objections", "Registration"],
      [
        ["Brand details", "Brand name / wordmark", "text"],
        ["Brand details", "Trademark class", "text"],
        ["Brand details", "Used since (date)", "date", false],
        ["Brand details", "Logo file", "file"],
        ["Applicant", "Applicant ID proof", "file"],
        ["Applicant", "Signed power of attorney", "file"],
      ]),
    svc("s_loan", "Loan & Finance Assistance", "Finance", "one-time",
      "Eligibility check, CMA/project report and lender submission.",
      12000, 21,
      ["Requirement discussion", "Document collection", "CMA / project report", "Lender submission", "Sanction & disbursal"],
      [
        ["Requirement", "Type of loan", "select", true, ["Working capital", "Term loan", "MSME loan", "Mortgage"]],
        ["Requirement", "Loan amount required (₹)", "number"],
        ["Financial documents", "12-month bank statement", "file"],
        ["Financial documents", "Last 3 years ITR & computation", "file"],
        ["Financial documents", "Projected financials / CMA data", "file", false],
      ]),
  ];
  const S = (id: string) => services.find((s) => s.id === id)!;

  /* ---------------- People ---------------- */
  const clients: DB["clients"] = [
    { id: "c1", name: "Aarti Jethania", email: "aarti@bmr.demo", phone: "+91 98260 11001", company: "Jethania Ventures Pvt Ltd", businessType: "Private Limited Company", city: "Indore", notes: "Bought company registration + GST + MSME bundle over phone. Prefers WhatsApp.", portalAccess: true, createdAt: ts(-12) },
    { id: "c2", name: "Nirbhay Hiwse", email: "nirbhay@bmr.demo", phone: "+91 98930 22002", company: "Hiwse Labs", businessType: "Proprietorship", city: "Jabalpur", notes: "Took the free health checkup. Good candidate for accounting.", portalAccess: true, createdAt: ts(-30) },
    { id: "c3", name: "Suresh Agarwal", email: "suresh@bmr.demo", phone: "+91 94250 33003", company: "Agarwal Traders Pvt Ltd", businessType: "Private Limited Company", city: "Jabalpur", gstin: "23AAACA1234F1Z5", pan: "AAACA1234F", notes: "Long-term client. GST + accounting.", portalAccess: true, createdAt: ts(-210) },
    { id: "c4", name: "Rajesh Deshmukh", email: "rajesh@bmr.demo", phone: "+91 98270 44004", company: "Precision Tech Engineering", businessType: "Private Limited Company", city: "Indore", notes: "Manufacturing plant. Diagnostic + loan discussion.", portalAccess: true, createdAt: ts(-20) },
    { id: "c5", name: "Mohit Jain", email: "mohit@bmr.demo", phone: "+91 98260 55005", company: "MJ Electronics", businessType: "Proprietorship", city: "Bhopal", pan: "BXJPJ4321K", notes: "Tax planning client.", portalAccess: true, createdAt: ts(-90) },
    { id: "c6", name: "Kavita Patel", email: "kavita@bmr.demo", phone: "+91 98930 66006", company: "KP Digital Agency", businessType: "Freelancer / Consultant", city: "Indore", notes: "Hourly accounting model, 15 hrs/month.", portalAccess: true, createdAt: ts(-140) },
    { id: "c7", name: "Abhishek Singh", email: "abhishek@bmr.demo", phone: "+91 94250 77007", company: "TechSync LLP", businessType: "LLP", city: "Jabalpur", notes: "Brand protection after LLP incorporation.", portalAccess: true, createdAt: ts(-45) },
    { id: "c8", name: "Vikram Nair", email: "vikram@bmr.demo", phone: "+971 50 123 8008", company: "Individual (NRI)", businessType: "NRI", city: "Dubai, UAE", notes: "Access paused until payment of balance.", portalAccess: false, createdAt: ts(-60) },
  ];

  const partners: DB["partners"] = [
    { id: "p1", name: "Priya Mehta", email: "priya@bmr.demo", phone: "+91 98260 90001", role: "CA", active: true, canUpload: true, canViewDocs: true, canViewContact: true },
    { id: "p2", name: "Ravi Joshi", email: "ravi@bmr.demo", phone: "+91 98260 90002", role: "CS", active: true, canUpload: true, canViewDocs: true, canViewContact: false },
    { id: "p3", name: "Meera Shah", email: "meera@bmr.demo", phone: "+91 98260 90003", role: "Accountant", active: true, canUpload: true, canViewDocs: true, canViewContact: false },
    { id: "p4", name: "Neha Khatri", email: "neha@bmr.demo", phone: "+91 98260 90004", role: "Consultant", active: false, canUpload: false, canViewDocs: true, canViewContact: false },
  ];

  /* ---------------- Engagements ---------------- */
  const sample = (f: FieldDef, i: number): string => {
    switch (f.type) {
      case "number": return String(250000 + i * 175000);
      case "date": return d(-400 - i * 30);
      case "select": return f.options?.[0] ?? "";
      case "checkbox": return "true";
      case "textarea": return "Details shared as discussed on call with the advisor.";
      default: return f.label.toLowerCase().includes("name") ? "Jethania Ventures" : "As per records";
    }
  };
  const fileRec = (f: FieldDef, status: FileRec["status"], by: FileRec["by"] = "client", days = -3): FileRec => ({
    name: f.label.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 28) + ".pdf",
    sizeKb: 180 + ((f.label.length * 37) % 700),
    by,
    at: ts(days),
    status,
  });
  type Fill = "all" | "partial" | "none" | "review";
  function fill(s: Service, mode: Fill) {
    const formData: Record<string, string> = {};
    const files: Record<string, FileRec> = {};
    s.fields.forEach((f, i) => {
      if (mode === "none") return;
      if (mode === "partial" && i % 3 === 2) return;
      if (f.type === "file") files[f.id] = fileRec(f, mode === "review" ? "pending" : "approved", "client", -5);
      else formData[f.id] = sample(f, i);
    });
    return { formData, files };
  }
  const tl = (items: [number, string, string][]) =>
    items.map(([days, text, actor], i) => ({ id: `tl${i}${days}${text.length}`, at: ts(days), text, actor }));

  const engs: Engagement[] = [];
  const addEng = (
    id: string, clientId: string, sid: string, status: EngagementStatus, stage: number,
    amount: number, startedDays: number, mode: Fill, submitted: boolean,
    partnerId?: string, events: [number, string, string][] = [], notes = "",
  ) => {
    const { formData, files } = fill(S(sid), mode);
    engs.push({
      id, clientId, serviceId: sid, status, stage, partnerId, startedOn: d(startedDays), amount,
      formData, files, formSubmitted: submitted, notes,
      timeline: tl([[startedDays, `Service assigned · ${S(sid).name}`, "Admin"], ...events]),
    });
  };

  addEng("e1", "c1", "s_pvt", "in_progress", 2, 16000, -10, "all", true, "p2",
    [[-8, "Client submitted documents", "Aarti Jethania"], [-7, "All required documents approved", "Admin"], [-5, "Assigned to Ravi Joshi (CS)", "Admin"], [-3, "DSC & DIN completed", "Ravi Joshi"]],
    "Name option 1 likely to be approved; DSC done.");
  addEng("e2", "c1", "s_gst", "docs_pending", 0, 3000, -4, "partial", false, undefined,
    [[-2, "Client uploaded Business PAN card", "Aarti Jethania"]]);
  addEng("e3", "c1", "s_msme", "docs_pending", 0, 1500, -4, "none", false);
  addEng("e4", "c2", "s_hc", "completed", 4, 0, -28, "all", true, undefined,
    [[-26, "Documents approved", "Admin"], [-24, "AI diagnostic report generated", "System"], [-22, "Debrief call completed", "Admin"]]);
  addEng("e5", "c3", "s_gstret", "in_progress", 2, 18000, -200, "all", true, "p1",
    [[-190, "Monthly data workflow set up", "Admin"]]);
  addEng("e6", "c3", "s_acct", "in_progress", 2, 36000, -200, "all", true, "p3");
  addEng("e7", "c4", "s_diag", "docs_review", 0, 45000, -9, "review", true, undefined,
    [[-3, "Client submitted all documents for review", "Rajesh Deshmukh"]]);
  addEng("e8", "c5", "s_itr", "in_progress", 1, 4500, -15, "all", true, "p1",
    [[-12, "Documents approved", "Admin"]]);
  addEng("e9", "c6", "s_acct", "in_progress", 2, 24000, -130, "all", true, "p3");
  addEng("e10", "c7", "s_tm", "docs_review", 0, 9500, -6, "review", true, undefined,
    [[-2, "Client submitted logo & ID proofs", "Abhishek Singh"]]);
  addEng("e11", "c6", "s_gstret", "in_progress", 1, 15000, -120, "all", true, "p1");
  addEng("e12", "c4", "s_loan", "docs_pending", 0, 12000, -5, "partial", false);
  addEng("e13", "c8", "s_itr", "on_hold", 0, 6500, -40, "partial", false);

  // rejected sample on e2
  const e2 = engs.find((e) => e.id === "e2")!;
  const firstFile = S("s_gst").fields.find((f) => f.type === "file" && e2.files[f.id]);
  if (firstFile) {
    e2.files[firstFile.id] = { ...e2.files[firstFile.id], status: "rejected", note: "Image is blurry — please upload a clear colour scan of the PAN card.", at: ts(-1) };
    e2.timeline.push({ id: "tl_rej", at: ts(-1), text: `Rejected: ${firstFile.label}`, actor: "Admin" });
  }

  /* ---------------- Payments ---------------- */
  const payments: Payment[] = [];
  const pay = (id: string, eid: string, amount: number, status: Payment["status"], method: Payment["method"], days: number, ref?: string, note?: string) => {
    const e = engs.find((x) => x.id === eid)!;
    payments.push({
      id, clientId: e.clientId, engagementId: eid, amount, status, method, createdAt: ts(days),
      paidOn: status === "paid" ? d(days) : undefined, ref,
      link: status === "pending" ? `https://pay.bookmyrecords.in/l/${id}` : undefined, note,
    });
  };
  pay("pm1", "e1", 10000, "paid", "UPI", -10, "UPI8812001", "Advance on call");
  pay("pm2", "e1", 6000, "pending", "Payment link", -10);
  pay("pm3", "e2", 3000, "paid", "Payment link", -4, "PL-22091");
  pay("pm4", "e3", 1500, "paid", "Payment link", -4, "PL-22092");
  pay("pm5", "e5", 18000, "paid", "Bank transfer", -200, "NEFT-77120");
  pay("pm6", "e6", 36000, "paid", "Bank transfer", -200, "NEFT-77121");
  pay("pm7", "e7", 20000, "paid", "UPI", -9, "UPI8813400", "50% advance");
  pay("pm8", "e7", 25000, "pending", "Payment link", -9);
  pay("pm9", "e8", 4500, "paid", "UPI", -15, "UPI8814402");
  pay("pm10", "e9", 24000, "paid", "Bank transfer", -130, "NEFT-71002");
  pay("pm11", "e10", 9500, "paid", "Card", -6, "CARD-1128");
  pay("pm12", "e11", 15000, "paid", "UPI", -120, "UPI8700221");
  pay("pm13", "e12", 4000, "paid", "UPI", -5, "UPI8814999");
  pay("pm14", "e12", 8000, "pending", "Payment link", -5);
  pay("pm15", "e13", 6500, "pending", "Payment link", -40);

  /* ---------------- Compliance ---------------- */
  const compliance: ComplianceItem[] = [];
  const mDate = (offset: number) => monthLabel(new Date(new Date().getFullYear(), new Date().getMonth() + offset, 1));
  const cp = (id: string, eid: string, due: number, period: string, status: ComplianceItem["status"], partnerId?: string, ack?: string) => {
    const e = engs.find((x) => x.id === eid)!;
    compliance.push({
      id, clientId: e.clientId, engagementId: eid, serviceId: e.serviceId, period, dueOn: d(due), status,
      partnerId, filedOn: status === "filed" ? d(due - 1) : undefined, ackRef: ack,
    });
  };
  cp("cp1", "e5", -38, mDate(-3), "filed", "p1", "ARN AA2309250001");
  cp("cp2", "e5", 3, mDate(-1), "docs_requested", "p1");
  cp("cp3", "e5", 33, mDate(0), "upcoming", "p1");
  cp("cp4", "e6", -24, mDate(-2), "filed", "p3", "MIS-0925");
  cp("cp5", "e6", 6, mDate(-1), "in_progress", "p3");
  cp("cp6", "e6", 36, mDate(0), "upcoming", "p3");
  cp("cp7", "e11", -2, mDate(-1), "in_progress", "p1");
  cp("cp8", "e11", 28, mDate(0), "upcoming", "p1");
  cp("cp9", "e9", 12, mDate(-1), "upcoming", "p3");
  cp("cp10", "e8", 45, "FY 2024-25", "upcoming", "p1");
  cp("cp11", "e11", -33, mDate(-2), "filed", "p1", "ARN AA2308250042");

  /* ---------------- Reminders ---------------- */
  const reminders: Reminder[] = [
    { id: "r1", complianceId: "cp2", clientId: "c3", at: ts(-4), channel: "Email", leadDays: 7, message: `GST return for ${mDate(-1)} is due in 7 days. Please upload your sales & purchase data.` },
    { id: "r2", complianceId: "cp2", clientId: "c3", at: ts(-4), channel: "WhatsApp", leadDays: 7, message: `Reminder: GST data for ${mDate(-1)} needed within a week.` },
    { id: "r3", complianceId: "cp7", clientId: "c6", at: ts(-9), channel: "In-app", leadDays: 7, message: `GST return for ${mDate(-1)} is due in 7 days.` },
  ];

  /* ---------------- Tasks ---------------- */
  const tasks: Task[] = [
    { id: "t1", partnerId: "p2", clientId: "c1", engagementId: "e1", title: "Name approval via SPICe+", instructions: "Submit name option 1; if rejected, retry with option 2. Upload SRN receipt as output.", dueOn: d(3), status: "in_progress", outputs: [], createdAt: ts(-5) },
    { id: "t2", partnerId: "p1", clientId: "c3", engagementId: "e5", complianceId: "cp2", title: `File GSTR-1 & 3B · ${mDate(-1)}`, instructions: "Reconcile with purchase register. Upload filed acknowledgement.", dueOn: d(3), status: "assigned", outputs: [], createdAt: ts(-1) },
    { id: "t3", partnerId: "p1", clientId: "c6", engagementId: "e11", complianceId: "cp7", title: `File GSTR-3B · ${mDate(-1)} (overdue)`, instructions: "Priority — late fee risk. File today and share ARN.", dueOn: d(-1), status: "assigned", outputs: [], createdAt: ts(-2) },
    { id: "t4", partnerId: "p3", clientId: "c3", engagementId: "e6", complianceId: "cp5", title: `Monthly MIS · ${mDate(-1)}`, instructions: "Complete bank reconciliation and share MIS pack.", dueOn: d(6), status: "in_progress", outputs: [], createdAt: ts(-3) },
    { id: "t5", partnerId: "p1", clientId: "c5", engagementId: "e8", title: "Prepare ITR computation", instructions: "Compute tax under both regimes and share the recommendation note.", dueOn: d(10), status: "done", outputs: [{ name: "itr-computation-draft.pdf", at: ts(-1) }], createdAt: ts(-10), doneAt: ts(-1) },
  ];

  /* ---------------- Messages ---------------- */
  const msg = (id: string, clientId: string, from: "admin" | "client", sender: string, text: string, days: number, hours: number, unread = false): Message => ({
    id, clientId, from, sender, text, at: ts(days, hours), readByAdmin: from === "admin" || !unread, readByClient: from === "client" || !unread,
  });
  const messages: Message[] = [
    msg("m1", "c1", "admin", "BookMyRecords Team", "Welcome Aarti! Your Company Registration, GST and MSME services are now live in the portal. Please complete the document forms.", -4, 0),
    msg("m2", "c1", "client", "Aarti Jethania", "Thanks! For GST, can I upload the electricity bill as address proof?", -3, 2),
    msg("m3", "c1", "admin", "BookMyRecords Team", "Yes, a bill not older than 2 months works. Also please re-upload a clear PAN scan.", -1, 1),
    msg("m4", "c3", "client", "Suresh Agarwal", "Sales register for this month will be uploaded by tomorrow.", 0, -3, true),
    msg("m5", "c4", "client", "Rajesh Deshmukh", "Submitted all documents for the diagnostic. When can we expect the first call?", 0, -1, true),
  ];

  /* ---------------- Activity ---------------- */
  const activity: Activity[] = [
    { id: "a1", at: ts(0, -1), text: "Rajesh Deshmukh sent a new message", clientId: "c4" },
    { id: "a2", at: ts(-1, -2), text: "Rejected PAN card for GST Registration (Aarti Jethania)", clientId: "c1" },
    { id: "a3", at: ts(-2), text: "Abhishek Singh submitted documents for Trademark Registration", clientId: "c7" },
    { id: "a4", at: ts(-3), text: "Rajesh Deshmukh submitted documents for Business Health Diagnostic", clientId: "c4" },
    { id: "a5", at: ts(-4), text: "Assigned 3 services to Aarti Jethania", clientId: "c1" },
    { id: "a6", at: ts(-5), text: "Ravi Joshi (CS) assigned to Private Limited Registration", clientId: "c1" },
  ];

  void parseISO;
  return {
    admins: [{ id: "a1", name: "Saket Rathore", email: "admin@bmr.demo" }],
    clients, partners, services, engagements: engs, payments, compliance, reminders, tasks, messages, activity,
  };
}
