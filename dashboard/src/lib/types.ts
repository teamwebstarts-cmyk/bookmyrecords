export type Role = "admin" | "client" | "partner";

export type FieldType =
  | "text"
  | "textarea"
  | "number"
  | "date"
  | "select"
  | "checkbox"
  | "file";

export interface FieldDef {
  id: string;
  label: string;
  type: FieldType;
  required: boolean;
  section: string;
  options?: string[];
  help?: string;
}

export type Category =
  | "Registration"
  | "Accounting"
  | "Taxation"
  | "IPR"
  | "Finance"
  | "Advisory";

export interface ComplianceRule {
  frequency: "monthly" | "quarterly" | "annual";
  dueDay: number;
  dueMonth?: number; // annual only (1-12)
  leadDays: number[];
}

export interface Service {
  id: string;
  name: string;
  category: Category;
  kind: "one-time" | "recurring";
  description: string;
  price: number;
  tatDays: number;
  process: string[];
  fields: FieldDef[];
  compliance?: ComplianceRule;
  active: boolean;
}

export interface Admin {
  id: string;
  name: string;
  email: string;
}

export interface Client {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  businessType: string;
  city: string;
  gstin?: string;
  pan?: string;
  notes: string;
  portalAccess: boolean;
  createdAt: string;
}

export interface Partner {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: "CA" | "CS" | "Accountant" | "Consultant";
  active: boolean;
  canUpload: boolean;
  canViewDocs: boolean;
  canViewContact: boolean;
}

export type EngagementStatus =
  | "docs_pending"
  | "docs_review"
  | "in_progress"
  | "on_hold"
  | "completed";

export interface FileRec {
  name: string;
  sizeKb: number;
  by: "admin" | "client";
  at: string;
  status: "pending" | "approved" | "rejected";
  note?: string;
}

export interface TimelineEvent {
  id: string;
  at: string;
  text: string;
  actor: string;
}

export interface Engagement {
  id: string;
  clientId: string;
  serviceId: string;
  status: EngagementStatus;
  stage: number;
  partnerId?: string;
  startedOn: string;
  amount: number;
  formData: Record<string, string>;
  files: Record<string, FileRec>;
  formSubmitted: boolean;
  timeline: TimelineEvent[];
  notes: string;
}

export interface Payment {
  id: string;
  clientId: string;
  engagementId: string;
  amount: number;
  method: "UPI" | "Bank transfer" | "Payment link" | "Cash" | "Card";
  status: "paid" | "pending";
  ref?: string;
  link?: string;
  createdAt: string;
  paidOn?: string;
  note?: string;
}

export type ComplianceStatus =
  | "upcoming"
  | "docs_requested"
  | "in_progress"
  | "filed";

export interface ComplianceItem {
  id: string;
  clientId: string;
  engagementId: string;
  serviceId: string;
  period: string;
  dueOn: string;
  status: ComplianceStatus;
  partnerId?: string;
  filedOn?: string;
  ackRef?: string;
}

export interface Reminder {
  id: string;
  complianceId: string;
  clientId: string;
  at: string;
  channel: "Email" | "WhatsApp" | "In-app";
  message: string;
  leadDays: number;
}

export interface Task {
  id: string;
  partnerId: string;
  clientId: string;
  engagementId: string;
  complianceId?: string;
  title: string;
  instructions: string;
  dueOn: string;
  status: "assigned" | "in_progress" | "done";
  outputs: { name: string; at: string }[];
  createdAt: string;
  doneAt?: string;
  note?: string;
}

export interface Message {
  id: string;
  clientId: string;
  from: "admin" | "client";
  sender: string;
  text: string;
  at: string;
  readByAdmin: boolean;
  readByClient: boolean;
}

export interface Activity {
  id: string;
  at: string;
  text: string;
  clientId?: string;
}

export interface DB {
  admins: Admin[];
  clients: Client[];
  partners: Partner[];
  services: Service[];
  engagements: Engagement[];
  payments: Payment[];
  compliance: ComplianceItem[];
  reminders: Reminder[];
  tasks: Task[];
  messages: Message[];
  activity: Activity[];
}

export interface Session {
  role: Role;
  userId: string;
}
