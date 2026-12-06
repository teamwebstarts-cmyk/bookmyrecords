"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  Eye,
  FileBarChart2,
  FlaskConical,
  Play,
  RefreshCw,
  Save,
  Sliders,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Pills,
  SearchInput,
  Select,
  Table,
  Td,
  Textarea,
  Th,
  useToast,
} from "@/components/ui";

interface LeadRecord {
  id?: string;
  report_id?: string;
  created_at?: string;
  status?: string;
  submission?: {
    company_name?: string;
    contact_name?: string;
    contact_email?: string;
    contact_phone?: string;
    industry?: string;
    turnover_band?: string;
    business_type?: string;
  };
  scores?: {
    overall_score?: number;
    [key: string]: number | undefined;
  };
  booking?: {
    start_time?: string;
    booked_at?: string;
    attendee_email?: string;
    meeting_url?: string;
  };
  pdf?: {
    stored?: boolean;
    url?: string;
  };
  report?: {
    meta?: {
      company_name?: string;
      industry?: string;
      turnover_band?: string;
    };
    scores?: {
      overall_score?: number;
      [key: string]: number | undefined;
    };
    executive_summary?: string;
    summary?: string;
    key_findings?: string[];
    risks?: string[];
    top_risks?: string[];
    recommendations?: Array<string | { title?: string; description?: string; priority?: string }>;
  };
}

interface AiConfigState {
  provider: string;
  baseUrl: string;
  model: string;
  hasApiKey: boolean;
  apiKeyMasked: string;
  apiKeyInput: string;
  mockMode: boolean;
  temperature: number;
  maxTokens: number;
  reportStyle: string;
  systemPrompt: string;
  trainingGuidelines: string;
  updatedAt: string | null;
}

interface TestReportResult {
  mode: string;
  provider: string;
  model: string;
  reportStyle: string;
  durationMs: number;
  report: {
    overall_score?: number;
    category_scores?: Record<string, number>;
    executive_summary?: string;
    key_findings?: string[];
    top_risks?: string[];
    recommendations?: Array<string | { title?: string; description?: string; priority?: string }>;
  };
}

const PROVIDER_PRESETS: Record<string, { baseUrl: string; model: string }> = {
  deepseek: { baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat" },
  groq: { baseUrl: "https://api.groq.com/openai/v1", model: "openai/gpt-oss-120b" },
  openai: { baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
  custom: { baseUrl: "", model: "" },
};

function getScoreTone(score: number | null): "success" | "warning" | "danger" | "neutral" {
  if (score === null) return "neutral";
  if (score >= 70) return "success";
  if (score >= 50) return "warning";
  return "danger";
}

function getScoreLabel(score: number | null): string {
  if (score === null) return "Pending";
  if (score >= 70) return "Healthy";
  if (score >= 50) return "Moderate";
  return "High Risk";
}

function getAdminHeaders() {
  const token =
    (typeof window !== "undefined" && localStorage.getItem("bmr_admin_token")) || "admin123";
  return {
    "Content-Type": "application/json",
    "x-admin-token": token,
    Authorization: `Bearer ${token}`,
  };
}

export default function AiReportsPage() {
  const toast = useToast();
  const [tab, setTab] = useState<"reports" | "config" | "test">("reports");

  // Tab 1: Submitted Reports
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "booked" | "not_booked" | "high_risk" | "healthy">("all");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<LeadRecord | null>(null);

  // Tab 2: Server-side AI Configuration & Prompt Studio
  const [cfg, setCfg] = useState<AiConfigState | null>(null);
  const [cfgLoading, setCfgLoading] = useState(false);
  const [cfgSaving, setCfgSaving] = useState(false);

  // Tab 3: Test Report Generator
  const [testInput, setTestInput] = useState({
    company_name: "Shreeji Precision Components Pvt Ltd",
    industry: "Manufacturing & Engineering",
    turnover_band: "₹5 Cr – ₹25 Cr",
    gst_filing: "Occasionally delayed",
    bookkeeping: "Quarterly in Tally, un-reconciled",
    cash_flow: "Tight receivables (75+ days)",
    notes: "Planning working-capital CC limit expansion and monthly MIS.",
  });
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestReportResult | null>(null);
  const [testError, setTestError] = useState<string | null>(null);

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/leads", { headers: getAdminHeaders() });
      if (!res.ok) throw new Error(`Unable to load AI reports (HTTP ${res.status})`);
      const data = await res.json();
      setLeads(Array.isArray(data.leads) ? data.leads : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to connect to AI Reports API");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchConfig = useCallback(async () => {
    setCfgLoading(true);
    try {
      const res = await fetch("/api/admin/ai-config", { headers: getAdminHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.config) {
        setCfg({ ...data.config, apiKeyInput: "" });
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not load AI config");
    } finally {
      setCfgLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchLeads();
    fetchConfig();
  }, [fetchLeads, fetchConfig]);

  const saveConfig = async () => {
    if (!cfg) return;
    setCfgSaving(true);
    try {
      const res = await fetch("/api/admin/ai-config", {
        method: "PUT",
        headers: getAdminHeaders(),
        body: JSON.stringify({
          provider: cfg.provider,
          baseUrl: cfg.baseUrl,
          model: cfg.model,
          apiKey: cfg.apiKeyInput || undefined,
          mockMode: cfg.mockMode,
          temperature: Number(cfg.temperature),
          maxTokens: Number(cfg.maxTokens),
          reportStyle: cfg.reportStyle,
          systemPrompt: cfg.systemPrompt,
          trainingGuidelines: cfg.trainingGuidelines,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Failed to save configuration");
      setCfg({ ...data.config, apiKeyInput: "" });
      toast("AI configuration saved to server");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Save failed");
    } finally {
      setCfgSaving(false);
    }
  };

  const runTestReport = async () => {
    setTesting(true);
    setTestError(null);
    try {
      const res = await fetch("/api/admin/ai-config/test", {
        method: "POST",
        headers: getAdminHeaders(),
        body: JSON.stringify(testInput),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.message || data.error || "Test failed");
      setTestResult(data);
      toast(`Test report generated in ${data.durationMs}ms`);
    } catch (err) {
      setTestError(err instanceof Error ? err.message : "Failed to generate test report");
    } finally {
      setTesting(false);
    }
  };

  const enriched = useMemo(() => {
    return leads.map((l, idx) => {
      const sub = l.submission || {};
      const meta = l.report?.meta || {};
      const scores = l.scores || l.report?.scores || {};
      const booking = l.booking || {};
      const id = l.id || l.report_id || `lead-${idx}`;
      const company = sub.company_name || meta.company_name || "Unnamed Business";
      const contact = sub.contact_name || "N/A";
      const email = sub.contact_email || "N/A";
      const phone = sub.contact_phone || "N/A";
      const industry = sub.industry || meta.industry || "General";
      const turnover = sub.turnover_band || meta.turnover_band || "—";
      const rawScore = scores.overall_score;
      const score = typeof rawScore === "number" && !Number.isNaN(rawScore) ? Math.round(rawScore) : null;
      const isBooked = !!(booking.start_time || booking.booked_at || l.status === "booked");
      const pdfUrl =
        l.pdf?.stored && (l.id || l.report_id)
          ? l.pdf.url || `/api/checkup/report/${l.id || l.report_id}/pdf`
          : null;
      return {
        raw: l,
        id,
        company,
        contact,
        email,
        phone,
        industry,
        turnover,
        score,
        isBooked,
        pdfUrl,
        bookingTime: booking.start_time || booking.booked_at || null,
        createdAt: l.created_at || null,
        hasReport: !!l.report,
      };
    });
  }, [leads]);

  const stats = useMemo(() => {
    const total = enriched.length;
    const reports = enriched.filter((r) => r.hasReport).length;
    const booked = enriched.filter((r) => r.isBooked).length;
    const scored = enriched.filter((r) => r.score !== null);
    const avgScore =
      scored.length > 0
        ? Math.round(scored.reduce((sum, r) => sum + (r.score ?? 0), 0) / scored.length)
        : null;
    return { total, reports, booked, avgScore };
  }, [enriched]);

  const rows = useMemo(() => {
    return enriched.filter((r) => {
      if (filter === "booked" && !r.isBooked) return false;
      if (filter === "not_booked" && r.isBooked) return false;
      if (filter === "high_risk" && (r.score === null || r.score >= 50)) return false;
      if (filter === "healthy" && (r.score === null || r.score < 70)) return false;
      if (q) {
        const hay = `${r.company} ${r.contact} ${r.email} ${r.phone} ${r.industry}`.toLowerCase();
        if (!hay.includes(q.toLowerCase())) return false;
      }
      return true;
    });
  }, [enriched, filter, q]);

  const selectedScores = selected?.scores || selected?.report?.scores || {};
  const selectedRecs = selected?.report?.recommendations || [];
  const selectedRisks = selected?.report?.top_risks || selected?.report?.risks || [];
  const selectedFindings = selected?.report?.key_findings || [];
  const selectedPdfUrl =
    selected?.pdf?.stored && (selected.id || selected.report_id)
      ? selected.pdf.url || `/api/checkup/report/${selected.id || selected.report_id}/pdf`
      : null;

  const selectedOverall =
    typeof selectedScores.overall_score === "number" ? Math.round(selectedScores.overall_score) : null;
  const selectedNextActions: string[] = [];
  if (selectedOverall === null) {
    selectedNextActions.push("Health score is still pending — re-run the checkup before proposing next steps.");
  } else if (selectedOverall < 50) {
    selectedNextActions.push(
      `Treat the ${selectedOverall}/100 health score as urgent — book a diagnostic call within 48 hours.`,
    );
  } else if (selectedOverall < 70) {
    selectedNextActions.push(
      `Turn the ${selectedOverall}/100 score into a focused improvement plan for the next weekly check-in.`,
    );
  } else {
    selectedNextActions.push(
      `Use the ${selectedOverall}/100 score as a benchmark — agree one growth initiative with the client this quarter.`,
    );
  }
  if (selectedRecs.length > 0) {
    selectedNextActions.push(
      `Close on the top ${Math.min(2, selectedRecs.length)} recommendation(s) with a clear owner and deadline.`,
    );
  }
  if (selectedRisks.length + selectedFindings.length > 0) {
    selectedNextActions.push(
      `Re-verify the ${selectedRisks.length + selectedFindings.length} flagged risk/finding item(s) at the next review.`,
    );
  }
  selectedNextActions.push(
    selected?.booking?.start_time || selected?.booking?.booked_at
      ? "Send a pre-meeting brief so the consultation opens with this report's numbers."
      : "Share the Cal.com booking link to convert this report into a consultation.",
  );

  return (
    <>
      <PageHeader
        title="AI Business Health Reports"
        subtitle="Manage AI diagnostic submissions, configure server-side AI models & prompts, and test report generation."
        actions={
          <div className="flex items-center gap-2">
            {cfg && (
              <Badge tone={cfg.mockMode ? "warning" : "success"}>
                <Cpu size={12} /> {cfg.mockMode ? "Mock Preview" : `Live: ${cfg.model}`}
              </Badge>
            )}
            <Button variant="secondary" onClick={fetchLeads} disabled={loading}>
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
            </Button>
          </div>
        }
      />

      {/* Top Section Tabs */}
      <div className="mb-6 flex flex-wrap gap-2">
        <Button
          variant={tab === "reports" ? "primary" : "secondary"}
          onClick={() => setTab("reports")}
        >
          <FileBarChart2 size={15} /> Submitted Reports ({enriched.length})
        </Button>
        <Button
          variant={tab === "config" ? "primary" : "secondary"}
          onClick={() => setTab("config")}
        >
          <Sliders size={15} /> AI Model & Prompt Studio
        </Button>
        <Button
          variant={tab === "test" ? "primary" : "secondary"}
          onClick={() => setTab("test")}
        >
          <FlaskConical size={15} /> Test Report Generator
        </Button>
      </div>

      {/* TAB 1: SUBMITTED REPORTS */}
      {tab === "reports" && (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Total Submissions
                </span>
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand">
                  <Sparkles size={18} />
                </span>
              </div>
              <div className="mt-3 font-display text-3xl text-ink">{stats.total}</div>
              <p className="mt-1 text-xs text-slate-500">AI health checkups received</p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Reports Generated
                </span>
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-violet-50 text-violet-700">
                  <FileBarChart2 size={18} />
                </span>
              </div>
              <div className="mt-3 font-display text-3xl text-ink">{stats.reports}</div>
              <p className="mt-1 text-xs text-slate-500">Full AI diagnostics & PDFs</p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Consultations Booked
                </span>
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                  <CalendarCheck2 size={18} />
                </span>
              </div>
              <div className="mt-3 font-display text-3xl text-ink">{stats.booked}</div>
              <p className="mt-1 text-xs text-slate-500">Confirmed advisory slots</p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Avg Health Score
                </span>
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber-50 text-amber-700">
                  <TrendingUp size={18} />
                </span>
              </div>
              <div className="mt-3 font-display text-3xl text-ink">
                {stats.avgScore !== null ? `${stats.avgScore}/100` : "—"}
              </div>
              <p className="mt-1 text-xs text-slate-500">Across scored businesses</p>
            </Card>
          </div>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 p-4">
              <Pills
                value={filter}
                onChange={setFilter}
                options={[
                  { id: "all", label: "All", count: enriched.length },
                  { id: "booked", label: "Booked", count: enriched.filter((r) => r.isBooked).length },
                  { id: "not_booked", label: "Not booked", count: enriched.filter((r) => !r.isBooked).length },
                  {
                    id: "high_risk",
                    label: "High risk",
                    count: enriched.filter((r) => r.score !== null && r.score < 50).length,
                  },
                  {
                    id: "healthy",
                    label: "Healthy",
                    count: enriched.filter((r) => r.score !== null && r.score >= 70).length,
                  },
                ]}
              />
              <SearchInput value={q} onChange={setQ} placeholder="Search company, contact, industry…" />
            </div>

            {error ? (
              <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
                <span className="grid h-12 w-12 place-items-center rounded-full bg-red-50 text-red-600">
                  <AlertTriangle size={22} />
                </span>
                <div>
                  <p className="font-semibold text-ink">Could not load AI Reports</p>
                  <p className="mt-1 text-sm text-slate-500">{error}</p>
                </div>
                <Button variant="secondary" onClick={fetchLeads}>
                  Try again
                </Button>
              </div>
            ) : loading ? (
              <div className="py-14 text-center text-sm text-slate-500">
                Loading AI Business Health Reports…
              </div>
            ) : rows.length === 0 ? (
              <EmptyState
                icon={<Sparkles size={22} />}
                title="No AI reports found"
                text="Submissions from the Business Health Checkup will appear here automatically."
              />
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Business & Industry</Th>
                    <Th>Contact</Th>
                    <Th>AI Health Score</Th>
                    <Th>Consultation</Th>
                    <Th>Submitted</Th>
                    <Th className="text-right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="hover:bg-surface/60">
                      <Td>
                        <p className="font-semibold text-ink">{r.company}</p>
                        <p className="text-xs text-slate-500">
                          {r.industry} · {r.turnover}
                        </p>
                      </Td>
                      <Td>
                        <p className="font-medium text-ink">{r.contact}</p>
                        <p className="text-xs text-slate-500">
                          {r.email}
                          {r.phone !== "N/A" ? ` · ${r.phone}` : ""}
                        </p>
                      </Td>
                      <Td>
                        <Badge tone={getScoreTone(r.score)}>
                          {r.score !== null ? `${r.score}/100 · ${getScoreLabel(r.score)}` : "Pending"}
                        </Badge>
                      </Td>
                      <Td>
                        {r.isBooked ? (
                          <div>
                            <Badge tone="success">
                              <CalendarCheck2 size={12} /> Booked
                            </Badge>
                            {r.bookingTime && (
                              <p className="mt-1 text-[11px] text-slate-500">
                                {new Date(r.bookingTime).toLocaleString("en-IN", {
                                  dateStyle: "short",
                                  timeStyle: "short",
                                })}
                              </p>
                            )}
                          </div>
                        ) : (
                          <Badge tone="neutral">
                            <Clock size={12} /> Not booked
                          </Badge>
                        )}
                      </Td>
                      <Td className="text-xs text-slate-500">
                        {r.createdAt
                          ? new Date(r.createdAt).toLocaleDateString("en-IN", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })
                          : "Recent"}
                      </Td>
                      <Td className="text-right">
                        <div className="flex justify-end gap-1.5">
                          <Button size="sm" variant="secondary" onClick={() => setSelected(r.raw)}>
                            <Eye size={14} /> View
                          </Button>
                          {r.pdfUrl && (
                            <a
                              href={r.pdfUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center gap-1.5 rounded-[10px] bg-brand px-3 py-1.5 text-[13px] font-medium text-white shadow-sm transition hover:bg-brand-dark"
                            >
                              <Download size={14} /> PDF
                            </a>
                          )}
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </>
      )}

      {/* TAB 2: SERVER-SIDE AI MODEL & PROMPT STUDIO */}
      {tab === "config" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader
              title="Server-Side AI Model & Prompt Configuration"
              subtitle="All settings are stored securely on the server and applied to every Business Health Report."
              icon={<Sliders size={16} />}
            />
            {cfgLoading || !cfg ? (
              <div className="p-8 text-center text-sm text-slate-500">Loading server AI configuration…</div>
            ) : (
              <div className="space-y-5 p-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="AI Provider">
                    <Select
                      value={cfg.provider}
                      onChange={(e) => {
                        const provider = e.target.value;
                        const preset = PROVIDER_PRESETS[provider];
                        setCfg({
                          ...cfg,
                          provider,
                          baseUrl: preset?.baseUrl || cfg.baseUrl,
                          model: preset?.model || cfg.model,
                        });
                      }}
                    >
                      <option value="deepseek">DeepSeek (OpenAI-compatible)</option>
                      <option value="groq">Groq Cloud</option>
                      <option value="openai">OpenAI</option>
                      <option value="custom">Custom OpenAI-Compatible Endpoint</option>
                    </Select>
                  </Field>

                  <Field label="Model Name">
                    <Input
                      value={cfg.model}
                      onChange={(e) => setCfg({ ...cfg, model: e.target.value })}
                      placeholder="e.g. deepseek-chat, gpt-4o-mini, llama-3.3-70b"
                    />
                  </Field>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="API Base URL">
                    <Input
                      value={cfg.baseUrl}
                      onChange={(e) => setCfg({ ...cfg, baseUrl: e.target.value })}
                      placeholder="https://api.deepseek.com/v1"
                    />
                  </Field>

                  <Field
                    label="API Key (stored on server)"
                    help={cfg.hasApiKey ? `Current key: ${cfg.apiKeyMasked}` : "No key configured yet"}
                  >
                    <Input
                      type="password"
                      value={cfg.apiKeyInput}
                      onChange={(e) => setCfg({ ...cfg, apiKeyInput: e.target.value })}
                      placeholder={cfg.hasApiKey ? "Leave blank to keep existing key" : "sk-..."}
                    />
                  </Field>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Report Style / Depth">
                    <Select
                      value={cfg.reportStyle}
                      onChange={(e) => setCfg({ ...cfg, reportStyle: e.target.value })}
                    >
                      <option value="detailed">Detailed Diagnostic</option>
                      <option value="executive">Executive Summary</option>
                      <option value="compliance_focused">Compliance & Tax Focused</option>
                      <option value="growth_focused">Growth & Virtual CFO Focused</option>
                    </Select>
                  </Field>

                  <Field label="Temperature (0 – 1)">
                    <Input
                      type="number"
                      step="0.05"
                      min="0"
                      max="1"
                      value={cfg.temperature}
                      onChange={(e) => setCfg({ ...cfg, temperature: parseFloat(e.target.value) || 0 })}
                    />
                  </Field>

                  <Field label="Max Tokens">
                    <Input
                      type="number"
                      step="256"
                      min="512"
                      max="16384"
                      value={cfg.maxTokens}
                      onChange={(e) => setCfg({ ...cfg, maxTokens: parseInt(e.target.value, 10) || 4096 })}
                    />
                  </Field>
                </div>

                <Field
                  label="System Prompt (Server-Side Prompt Engineering)"
                  help="Defines the AI persona, JSON output structure, and core diagnostic rules."
                >
                  <Textarea
                    rows={5}
                    value={cfg.systemPrompt}
                    onChange={(e) => setCfg({ ...cfg, systemPrompt: e.target.value })}
                  />
                </Field>

                <Field
                  label="Custom Training & Advisory Guidelines"
                  help="Add domain rules, Indian GST/TDS/ROC priorities, tone, or Book My Records service mapping."
                >
                  <Textarea
                    rows={5}
                    value={cfg.trainingGuidelines}
                    onChange={(e) => setCfg({ ...cfg, trainingGuidelines: e.target.value })}
                  />
                </Field>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                  <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-ink">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[#0b5ed7]"
                      checked={cfg.mockMode}
                      onChange={(e) => setCfg({ ...cfg, mockMode: e.target.checked })}
                    />
                    Enable Synthetic Mock Mode (test without consuming live API credits)
                  </label>

                  <div className="flex gap-2">
                    <Button variant="secondary" onClick={() => setTab("test")}>
                      <FlaskConical size={15} /> Test Output
                    </Button>
                    <Button onClick={saveConfig} disabled={cfgSaving}>
                      <Save size={15} /> {cfgSaving ? "Saving…" : "Save to Server"}
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="Server Status" icon={<Cpu size={16} />} />
            <div className="space-y-4 p-5 text-sm">
              <div className="rounded-xl border border-line bg-surface p-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Active Mode
                </div>
                <div className="mt-1.5 flex items-center gap-2 font-semibold text-ink">
                  <CheckCircle2 size={16} className={cfg?.mockMode ? "text-amber-500" : "text-emerald-600"} />
                  {cfg?.mockMode ? "Synthetic Preview Mode" : "Live AI Provider"}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Config file: <code className="text-brand">storage/ai-config.json</code>
                </p>
              </div>
              <div className="space-y-2 text-xs text-slate-600">
                <p>• API keys never leave the server (masked in UI).</p>
                <p>• Changes immediately govern all new `/checkup` submissions and test reports.</p>
                <p>• Switch between DeepSeek, Groq, OpenAI, or any custom OpenAI-compatible model anytime.</p>
              </div>
              {cfg?.updatedAt && (
                <p className="text-xs text-slate-400">
                  Last updated: {new Date(cfg.updatedAt).toLocaleString("en-IN")}
                </p>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 3: TEST REPORT GENERATOR */}
      {tab === "test" && (
        <div className="grid gap-6 lg:grid-cols-5">
          <Card className="lg:col-span-2">
            <CardHeader
              title="Test Input Profile"
              subtitle="Run a test diagnostic using your saved server-side AI model & prompt."
              icon={<FlaskConical size={16} />}
            />
            <div className="space-y-3.5 p-5">
              <Field label="Company Name">
                <Input
                  value={testInput.company_name}
                  onChange={(e) => setTestInput({ ...testInput, company_name: e.target.value })}
                />
              </Field>
              <Field label="Industry">
                <Input
                  value={testInput.industry}
                  onChange={(e) => setTestInput({ ...testInput, industry: e.target.value })}
                />
              </Field>
              <Field label="Annual Turnover Band">
                <Input
                  value={testInput.turnover_band}
                  onChange={(e) => setTestInput({ ...testInput, turnover_band: e.target.value })}
                />
              </Field>
              <Field label="GST & Compliance Status">
                <Input
                  value={testInput.gst_filing}
                  onChange={(e) => setTestInput({ ...testInput, gst_filing: e.target.value })}
                />
              </Field>
              <Field label="Bookkeeping & Accounting">
                <Input
                  value={testInput.bookkeeping}
                  onChange={(e) => setTestInput({ ...testInput, bookkeeping: e.target.value })}
                />
              </Field>
              <Field label="Cash Flow / Working Capital">
                <Input
                  value={testInput.cash_flow}
                  onChange={(e) => setTestInput({ ...testInput, cash_flow: e.target.value })}
                />
              </Field>
              <Field label="Founder Notes">
                <Textarea
                  rows={2}
                  value={testInput.notes}
                  onChange={(e) => setTestInput({ ...testInput, notes: e.target.value })}
                />
              </Field>
              <Button className="w-full" onClick={runTestReport} disabled={testing}>
                <Play size={15} /> {testing ? "Generating Test Report…" : "Generate Test Report"}
              </Button>
            </div>
          </Card>

          <Card className="lg:col-span-3">
            <CardHeader
              title="Generated Report Preview"
              subtitle={
                testResult
                  ? `${testResult.mode} · ${testResult.model} · ${testResult.durationMs}ms`
                  : "Click 'Generate Test Report' to inspect the live output."
              }
              icon={<Sparkles size={16} />}
            />
            <div className="p-5">
              {testError && (
                <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  {testError}
                </div>
              )}
              {!testResult ? (
                <EmptyState
                  icon={<FlaskConical size={24} />}
                  title="No test run yet"
                  text="Configure your model & prompt in the AI Studio tab, then run a test report here to verify quality."
                />
              ) : (
                <div className="space-y-5 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={testResult.mode === "live_ai" ? "success" : "info"}>
                      {testResult.mode === "live_ai" ? "Live AI Output" : "Synthetic Preview"}
                    </Badge>
                    <Badge tone="neutral">Model: {testResult.model}</Badge>
                    <Badge tone="neutral">Style: {testResult.reportStyle}</Badge>
                    {typeof testResult.report.overall_score === "number" && (
                      <Badge tone={getScoreTone(testResult.report.overall_score)}>
                        Overall Score: {Math.round(testResult.report.overall_score)}/100
                      </Badge>
                    )}
                  </div>

                  {testResult.report.executive_summary && (
                    <div>
                      <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Executive Summary
                      </h4>
                      <p className="rounded-xl border border-line bg-surface p-4 leading-relaxed text-slate-700">
                        {testResult.report.executive_summary}
                      </p>
                    </div>
                  )}

                  {testResult.report.top_risks && testResult.report.top_risks.length > 0 && (
                    <div>
                      <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Top Risks Identified
                      </h4>
                      <ul className="space-y-1.5 rounded-xl border border-line bg-white p-4">
                        {testResult.report.top_risks.map((risk, i) => (
                          <li key={i} className="flex items-start gap-2 text-slate-700">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" />
                            <span>{risk}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {testResult.report.recommendations && testResult.report.recommendations.length > 0 && (
                    <div>
                      <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Recommendations
                      </h4>
                      <div className="space-y-2">
                        {testResult.report.recommendations.map((rec, i) => (
                          <div key={i} className="rounded-xl border border-line bg-surface p-3.5">
                            {typeof rec === "string" ? (
                              <p>{rec}</p>
                            ) : (
                              <>
                                <div className="flex items-center justify-between gap-2">
                                  <p className="font-semibold text-ink">{rec.title}</p>
                                  {rec.priority && <Badge tone="info">{rec.priority}</Badge>}
                                </div>
                                {rec.description && (
                                  <p className="mt-1 text-slate-600">{rec.description}</p>
                                )}
                              </>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* AI Report Detail Modal */}
      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={
          selected?.submission?.company_name ||
          selected?.report?.meta?.company_name ||
          "AI Health Report"
        }
        subtitle={`${selected?.submission?.contact_name || "Client"} · ${
          selected?.submission?.industry || selected?.report?.meta?.industry || "Business Health Diagnostic"
        }`}
        size="lg"
      >
        {selected && (
          <div className="space-y-5 text-sm">
            {Object.keys(selectedScores).length > 0 && (
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Diagnostic Scores
                </h4>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {Object.entries(selectedScores).map(([key, val]) => {
                    if (typeof val !== "number") return null;
                    const rounded = Math.round(val);
                    return (
                      <div key={key} className="rounded-xl border border-line bg-surface p-3">
                        <div className="text-xs capitalize text-slate-500">
                          {key.replace(/_/g, " ")}
                        </div>
                        <div className="mt-1 flex items-center justify-between">
                          <span className="font-display text-xl text-ink">{rounded}/100</span>
                          <Badge tone={getScoreTone(rounded)}>{getScoreLabel(rounded)}</Badge>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {(selected.report?.executive_summary || selected.report?.summary) && (
              <div>
                <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Executive Summary
                </h4>
                <p className="rounded-xl border border-line bg-white p-4 leading-relaxed text-slate-700">
                  {selected.report?.executive_summary || selected.report?.summary}
                </p>
              </div>
            )}

            {(selectedRisks.length > 0 || selectedFindings.length > 0) && (
              <div>
                <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Key Risks & Findings
                </h4>
                <ul className="space-y-1.5 rounded-xl border border-line bg-white p-4">
                  {[...selectedRisks, ...selectedFindings].map((item, i) => (
                    <li key={i} className="flex items-start gap-2 text-slate-700">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {selectedRecs.length > 0 && (
              <div>
                <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  AI Recommendations
                </h4>
                <div className="space-y-2">
                  {selectedRecs.map((rec, i) => (
                    <div key={i} className="rounded-xl border border-line bg-surface p-3.5">
                      {typeof rec === "string" ? (
                        <p className="text-slate-700">{rec}</p>
                      ) : (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-semibold text-ink">{rec.title || `Action ${i + 1}`}</p>
                            {rec.priority && <Badge tone="info">{rec.priority}</Badge>}
                          </div>
                          {rec.description && (
                            <p className="mt-1 text-slate-600">{rec.description}</p>
                          )}
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Next best actions
              </h4>
              <ol className="list-decimal space-y-1.5 rounded-xl border border-brand-100 bg-brand-50/70 p-4 pl-8 text-slate-700 marker:font-semibold marker:text-brand">
                {selectedNextActions.map((action, i) => (
                  <li key={i}>{action}</li>
                ))}
              </ol>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-line pt-4">
              {selectedPdfUrl && (
                <a
                  href={selectedPdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-[10px] bg-brand px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-dark"
                >
                  <Download size={15} /> Download Full PDF Report
                </a>
              )}
              <Button variant="secondary" onClick={() => setSelected(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
