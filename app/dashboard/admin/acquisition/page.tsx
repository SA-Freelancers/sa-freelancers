"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/app/lib/supabase";
import AdminLayout from "@/app/dashboard/admin/shared/components/AdminLayout";
import "./acquisition.css";

type LeadStatus =
  | "new"
  | "qualified"
  | "draft_ready"
  | "contacted"
  | "replied"
  | "interested"
  | "registered"
  | "not_interested"
  | "do_not_contact"
  | "archived";

type Lead = {
  id: string;
  company_name: string;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  website_url: string | null;
  source_url: string | null;
  source_platform: string | null;
  service_needed: string | null;
  location: string | null;
  country: string;
  lead_summary: string | null;
  notes: string | null;
  status: LeadStatus;
  discovered_at: string;
  created_at: string;
  created_by?: string | null;
};


type DiscoveryRun = {
  id: string;
  provider: string;
  search_scope: string | null;
  status: string;
  started_at: string;
  completed_at: string | null;
  searches_completed: number | null;
  results_reviewed: number | null;
  leads_found: number | null;
  leads_saved: number | null;
  error_message: string | null;
};

type AcquisitionApiResponse = {
  success?: boolean;
  error?: string;
  leads?: Lead[];
  runs?: DiscoveryRun[];
  result?: {
    resultsReviewed?: number;
    qualifiedSignals?: number;
    leadsSaved?: number;
    tenderQualifiedSignals?: number;
    tenderLeadsSaved?: number;
    duplicatesSkipped?: number;
  };
};

async function readAcquisitionResponse(
  response: Response
): Promise<AcquisitionApiResponse> {
  const body = await response.text();

  try {
    return JSON.parse(body) as AcquisitionApiResponse;
  } catch {
    const contentType = response.headers.get("content-type") || "unknown";
    const preview = body.slice(0, 180).replace(/\s+/g, " ");

    throw new Error(
      `Acquisition API returned a non-JSON response. HTTP ${response.status}. Content-Type: ${contentType}. Response: ${preview}`
    );
  }
}

type LeadForm = {
  company_name: string;
  contact_name: string;
  contact_email: string;
  website_url: string;
  source_url: string;
  source_platform: string;
  service_needed: string;
  location: string;
  lead_summary: string;
};

const emptyForm: LeadForm = {
  company_name: "",
  contact_name: "",
  contact_email: "",
  website_url: "",
  source_url: "",
  source_platform: "",
  service_needed: "",
  location: "",
  lead_summary: "",
};

const statuses: { value: LeadStatus; label: string }[] = [
  { value: "new", label: "New" },
  { value: "qualified", label: "Qualified" },
  { value: "draft_ready", label: "Draft ready" },
  { value: "contacted", label: "Contacted" },
  { value: "replied", label: "Replied" },
  { value: "interested", label: "Interested" },
  { value: "registered", label: "Registered" },
  { value: "not_interested", label: "Not interested" },
  { value: "do_not_contact", label: "Do not contact" },
  { value: "archived", label: "Archived" },
];

// Discovery stores tender records with this prefix in service_needed.
// Manual records and all other records remain in the business-prospect stream.
function isTenderLead(lead: Lead) {
  return (lead.service_needed ?? "").trim().toLowerCase().startsWith("tender / rfq");
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-ZA", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function ClientAcquisitionPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [discoveryRuns, setDiscoveryRuns] = useState<DiscoveryRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<LeadForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [discoveryRunning, setDiscoveryRunning] = useState(false);
  const [listView, setListView] = useState<"active" | "history">("active");
  const [now, setNow] = useState(() => Date.now());

  const loadLeads = useCallback(async () => {
    setLoading(true);
    setMessage("");

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      setAllowed(false);
      setLoading(false);
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("is_admin, suspended")
      .eq("id", user.id)
      .single();

    if (profileError || !profile?.is_admin || profile.suspended) {
      setAllowed(false);
      setLoading(false);
      return;
    }

    setAllowed(true);
    const { data: { session }, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !session?.access_token) {
      setMessage("Your login session could not be verified. Please sign in again.");
      setLeads([]);
      setLoading(false);
      return;
    }

    try {
      // Use the server-side admin endpoint so dashboard reads are not blocked
      // by browser-side Supabase RLS policies.
      const response = await fetch("/api/admin/acquisition/discover", {
        method: "GET",
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store",
      });
      const payload = await readAcquisitionResponse(response);
      if (!response.ok) {
        throw new Error(payload.error || "Unable to load acquisition records.");
      }
      setLeads((payload.leads ?? []) as Lead[]);
      setDiscoveryRuns((payload.runs ?? []) as DiscoveryRun[]);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to load acquisition records.");
      setLeads([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads]);

  // Re-check closing-date expiry once a minute using South African local time.
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const isManualLead = useCallback((lead: Lead) =>
    (lead.source_platform ?? "").trim().toLowerCase() === "manual", []);

  const isTenderLead = useCallback((lead: Lead) =>
    (lead.service_needed ?? "").toLowerCase().startsWith("tender / rfq"), []);

  const getVerifiedClosingDate = useCallback((lead: Lead): string | null => {
    const match = (lead.notes ?? "").match(/Closing date verified:\s*(\d{4}-\d{2}-\d{2})/i);
    return match?.[1] ?? null;
  }, []);

  const todayInSouthAfrica = useCallback(() => new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Johannesburg",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(now)), [now]);

  const isExpired = useCallback((lead: Lead) => {
    if (isManualLead(lead) || !isTenderLead(lead)) return false;
    const closingDate = getVerifiedClosingDate(lead);
    // An undated tender is pending manual verification, not expired.
    if (!closingDate) return false;
    return closingDate < todayInSouthAfrica();
  }, [isManualLead, isTenderLead, getVerifiedClosingDate, todayInSouthAfrica]);

  const isOpportunityOpen = useCallback((lead: Lead) => {
    // Business prospects do not have tender-style closing dates. Keep them
    // available for manual verification and outreach. Only formal tenders
    // require a verified future closing date.
    if (isManualLead(lead) || !isTenderLead(lead)) return true;
    const closingDate = getVerifiedClosingDate(lead);
    // Keep undated tenders visible in the review queue, but count them
    // separately from verified open opportunities.
    return !closingDate || closingDate >= todayInSouthAfrica();
  }, [isManualLead, isTenderLead, getVerifiedClosingDate, todayInSouthAfrica]);

  const isPendingTenderVerification = useCallback((lead: Lead) =>
    isTenderLead(lead) && !getVerifiedClosingDate(lead), [isTenderLead, getVerifiedClosingDate]);

  const isOutreachCompleted = useCallback((lead: Lead) =>
    ["contacted", "replied", "interested", "registered", "not_interested", "do_not_contact"].includes(lead.status), []);

  // Business prospects and undated tenders stay visible for manual review.
  // Verified tenders leave the active list after their closing date.
  // History is reserved exclusively for records where outreach was recorded.
  const activeLeads = useMemo(() => leads.filter((lead) =>
    isOpportunityOpen(lead) && !isExpired(lead) && !isOutreachCompleted(lead)
  ), [leads, isOpportunityOpen, isExpired, isOutreachCompleted]);
  const historyLeads = useMemo(() => leads.filter(isOutreachCompleted), [leads, isOutreachCompleted]);
  const visibleBase = listView === "active" ? activeLeads : historyLeads;

  const filteredLeads = useMemo(() => {
    const term = search.trim().toLowerCase();
    return visibleBase.filter((lead) => {
      const matchesStatus = statusFilter === "all" || lead.status === statusFilter;
      const searchable = [lead.company_name, lead.contact_name, lead.contact_email, lead.service_needed, lead.location].filter(Boolean).join(" ").toLowerCase();
      return matchesStatus && (!term || searchable.includes(term));
    });
  }, [visibleBase, search, statusFilter]);

  const businessLeads = useMemo(() => filteredLeads.filter((lead) => !isTenderLead(lead)), [filteredLeads]);
  const tenderLeads = useMemo(() => filteredLeads.filter(isTenderLead), [filteredLeads]);

  const counts = useMemo(() => ({
    total: leads.length,
    business: activeLeads.filter((lead) => !isTenderLead(lead)).length,
    tenders: activeLeads.filter((lead) => isTenderLead(lead) && !isPendingTenderVerification(lead)).length,
    pendingTenders: activeLeads.filter(isPendingTenderVerification).length,
    active: activeLeads.length,
    history: historyLeads.length,
    new: activeLeads.filter((lead) => lead.status === "new").length,
    inProgress: activeLeads.filter((lead) => ["qualified", "draft_ready"].includes(lead.status)).length,
    converted: leads.filter((lead) => lead.status === "registered").length,
  }), [leads, activeLeads, historyLeads, isTenderLead, isPendingTenderVerification]);

  async function addLead(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.company_name.trim()) return;
    setSaving(true);
    setMessage("");

    const { data: { user } } = await supabase.auth.getUser();
    const payload = {
      company_name: form.company_name.trim(),
      contact_name: form.contact_name.trim() || null,
      contact_email: form.contact_email.trim() || null,
      website_url: form.website_url.trim() || null,
      source_url: form.source_url.trim() || null,
      source_platform: form.source_platform.trim() || "Manual",
      service_needed: form.service_needed.trim() || null,
      location: form.location.trim() || null,
      lead_summary: form.lead_summary.trim() || null,
      created_by: user?.id ?? null,
    };

    const { error } = await supabase.from("prospect_leads").insert(payload);
    if (error) {
      setMessage(`Could not save this lead: ${error.message}`);
    } else {
      setForm(emptyForm);
      setShowForm(false);
      setMessage("Lead saved successfully.");
      await loadLeads();
    }
    setSaving(false);
  }

  async function runDiscovery() {
    setDiscoveryRunning(true);
    setMessage("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        setMessage("Your session has expired. Please sign in again.");
        return;
      }
      const response = await fetch("/api/admin/acquisition/discover", {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const payload = await readAcquisitionResponse(response);
      if (!response.ok) {
        await loadLeads();
        setMessage(payload.error || "Lead discovery could not be completed.");
        return;
      }
      
const result = payload.result;

if (!result) {
  throw new Error(
    payload.error || "Discovery returned an unexpected response. No result data was received."
  );
}

const businessSaved = Math.max(
  0,
  (result.leadsSaved ?? 0) - (result.tenderLeadsSaved ?? 0)
);

setMessage(
  `Discovery completed: ${result.resultsReviewed ?? 0} results reviewed. ` +
  `Business: ${result.qualifiedSignals ?? 0} signals, ${businessSaved} saved. ` +
  `Tenders: ${result.tenderQualifiedSignals ?? 0} signals, ` +
  `${result.tenderLeadsSaved ?? 0} saved. ` +
  `${result.duplicatesSkipped ?? 0} duplicates skipped.`
);

await loadLeads();

    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Lead discovery failed. Please try again.");
    } finally {
      setDiscoveryRunning(false);
    }
  }

  async function updateStatus(id: string, status: LeadStatus): Promise<boolean> {
    const { error } = await supabase.from("prospect_leads").update({ status }).eq("id", id);
    if (error) {
      setMessage(`Could not update lead: ${error.message}`);
      return false;
    }
    setLeads((current) => current.map((lead) => lead.id === id ? { ...lead, status } : lead));
    return true;
  }

  async function markEmailSent(lead: Lead) {
    const confirmed = window.confirm(`Have you manually sent the email to ${lead.company_name}? This will move the record out of Active prospects and into Outreach history.`);
    if (!confirmed) return;
    const updated = await updateStatus(lead.id, "contacted");
    if (updated) setMessage(`Marked ${lead.company_name} as contacted. It has been moved to Outreach history.`);
  }

  function renderLeadTable(rows: Lead[], emptyMessage: string) {
    if (loading) return <p className="admin-acq-empty">Loading records…</p>;
    if (rows.length === 0) return <div className="admin-acq-empty"><strong>{emptyMessage}</strong><span>Run discovery or adjust the search and status filters.</span></div>;

    return (
      <div className="admin-acq-table-wrap"><table className="admin-acq-table"><thead><tr><th>Business / organisation</th><th>Need / source</th><th>Contact</th><th>Discovered</th><th>Status / action</th></tr></thead><tbody>{rows.map((lead) => <tr key={lead.id}><td><strong>{lead.company_name}</strong><span>{lead.location || lead.country}</span>{lead.website_url && <a href={lead.website_url} target="_blank" rel="noreferrer">Website ↗</a>}</td><td><strong>{lead.service_needed || "Not specified"}</strong>{isTenderLead(lead) && isPendingTenderVerification(lead) && <span style={{ display: "block", color: "#f59e0b", marginTop: 4 }}>Pending verification — confirm closing date in official tender documents</span>}{lead.source_platform && <span>{lead.source_platform}</span>}{lead.source_url && <a href={lead.source_url} target="_blank" rel="noreferrer">View original source ↗</a>}</td><td>{lead.contact_name || "—"}<span>{lead.contact_email || "No public email captured"}</span></td><td>{formatDate(lead.discovered_at)}</td><td><select aria-label={`Status for ${lead.company_name}`} value={lead.status} onChange={(event) => void updateStatus(lead.id, event.target.value as LeadStatus)}>{statuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}</select>{listView === "active" && <button type="button" className="admin-acq-secondary" style={{ display: "block", marginTop: 8, whiteSpace: "nowrap" }} onClick={() => void markEmailSent(lead)}>Mark email sent</button>}{listView === "history" && isExpired(lead) && <span style={{ display: "block", marginTop: 6 }}>Opportunity closed / no longer eligible</span>}</td></tr>)}</tbody></table></div>
    );
  }

  if (!loading && !allowed) {
    return <AdminLayout title="Client Acquisition Centre" description="This area is restricted to active administrators."><section className="dark-card" style={{ padding: 24 }}>You do not have permission to view this page.</section></AdminLayout>;
  }

  return (
    <AdminLayout
      title="Client Acquisition Centre"
      description="Find, qualify and manage businesses that may need Freelance Hub SA talent."
      actions={<button type="button" className="admin-acq-primary" onClick={() => setShowForm((value) => !value)}>{showForm ? "Close form" : "+ Add potential client"}</button>}
    >
      <section className="admin-acq-intro dark-card">
        <div>
          <span className="admin-acq-eyebrow">CLIENT GROWTH WORKSPACE</span>
          <h2>Turn real business needs into new clients.</h2>
          <p>Search South African public web sources for recent business requests across six freelance categories. Search results are prospects to verify, not confirmed clients.</p>
        </div>
        <div className="admin-acq-target"><strong>10–20</strong><span>qualified prospects / day</span><small>Initial daily target</small></div>
      </section>

      <section className="dark-card admin-acq-discovery-panel">
        <div>
          <span className="admin-acq-eyebrow">SOUTH AFRICA · SIX SERVICE CATEGORIES</span>
          <h2>Discover potential clients</h2>
          <p>Run six category searches plus one official eTender search with Exa for recent signs that businesses need freelance support. Social platforms that prohibit automated collection are excluded.</p>
        </div>
        <button type="button" className="admin-acq-primary" onClick={() => void runDiscovery()} disabled={discoveryRunning}>
          {discoveryRunning ? "Searching public sources…" : "Run lead discovery"}
        </button>
      </section>

      {message && <div className="admin-acq-message" role="status">{message}</div>}

      <section className="admin-acq-stats">
        <article className="dark-card"><span>Business prospects</span><strong>{loading ? "—" : counts.business}</strong><small>Business needs for manual verification</small></article>
        <article className="dark-card"><span>Tender opportunities</span><strong>{loading ? "—" : counts.tenders}</strong><small>Verified future closing dates</small></article>
        <article className="dark-card"><span>Pending tender checks</span><strong>{loading ? "—" : counts.pendingTenders}</strong><small>Undated tenders awaiting manual review</small></article>
        <article className="dark-card"><span>Active records</span><strong>{loading ? "—" : counts.active}</strong><small>Available for manual review and outreach</small></article>
        <article className="dark-card"><span>Outreach history</span><strong>{loading ? "—" : counts.history}</strong><small>Only records with recorded outreach</small></article>
        <article className="dark-card"><span>In progress</span><strong>{loading ? "—" : counts.inProgress}</strong><small>Qualified through outreach</small></article>
        <article className="dark-card"><span>Registered clients</span><strong>{loading ? "—" : counts.converted}</strong><small>Converted on the platform</small></article>
      </section>

      <section className="dark-card admin-acq-leads-card" style={{ marginTop: 18 }}>
        <div className="admin-acq-section-heading">
          <div><h2>Exa discovery monitor</h2><p>Exa search activity and API health from the latest discovery attempts. This panel does not make any API calls itself.</p></div>
          <button className="admin-acq-secondary" type="button" onClick={() => void loadLeads()} disabled={loading}>Refresh monitor</button>
        </div>
        {(() => {
          const latest = discoveryRuns[0];
          const status = latest?.status === "completed" ? "Available — last run completed"
            : latest?.status === "partial" && /402|429|usage limit|out of credits|spending budget/i.test(latest.error_message ?? "") ? "Partial run — Exa usage allowance reached"
            : latest?.status === "partial" ? "Partial run — some searches failed"
            : latest?.status === "failed" && /402|429|usage limit|out of credits|spending budget/i.test(latest.error_message ?? "") ? "Usage allowance reached"
            : latest?.status === "failed" ? "Last discovery failed"
            : latest?.status === "running" ? "Discovery running"
            : "No discovery history yet";
          const statusColor = latest?.status === "completed" ? "#16a34a"
            : latest?.status === "failed" ? "#ef4444"
            : latest?.status === "partial" || latest?.status === "running" ? "#d97706" : "#94a3b8";
          return (<>
            <div className="admin-acq-stats" style={{ marginTop: 14 }}>
              <article className="dark-card"><span>Last discovery run</span><strong style={{ fontSize: 16 }}>{latest?.started_at ? formatDate(latest.started_at) : "—"}</strong><small>South Africa search scope</small></article>
              <article className="dark-card"><span>Searches completed</span><strong>{latest?.searches_completed ?? "—"}</strong><small>Successful Exa search requests</small></article>
              <article className="dark-card"><span>Results reviewed</span><strong>{latest?.results_reviewed ?? "—"}</strong><small>Public results screened</small></article>
              <article className="dark-card"><span>Prospects saved</span><strong>{latest?.leads_saved ?? "—"}</strong><small>Business and tender records</small></article>
            </div>
            <div style={{ marginTop: 14, padding: 14, borderRadius: 10, background: "rgba(15,23,42,.45)", border: "1px solid rgba(148,163,184,.22)" }}>
              <strong style={{ color: statusColor }}>● {status}</strong>
              {latest?.error_message && <p style={{ margin: "8px 0 0", overflowWrap: "anywhere" }}>{latest.error_message}</p>}
              {!latest && <p style={{ margin: "8px 0 0" }}>Run history will appear here after the first recorded attempt.</p>}
            </div>
            <div style={{ marginTop: 18 }}>
              <h3 style={{ marginBottom: 10 }}>Recent discovery history</h3>
              {discoveryRuns.length === 0 ? <p className="admin-acq-empty">No discovery runs have been recorded yet.</p> : <div className="admin-acq-table-wrap"><table className="admin-acq-table"><thead><tr><th>Date</th><th>Status</th><th>Searches</th><th>Reviewed</th><th>Saved</th><th>Details</th></tr></thead><tbody>{discoveryRuns.map((run) => <tr key={run.id}><td>{formatDate(run.started_at)}</td><td>{run.status}</td><td>{run.searches_completed ?? "—"}</td><td>{run.results_reviewed ?? "—"}</td><td>{run.leads_saved ?? 0}</td><td>{run.error_message || "—"}</td></tr>)}</tbody></table></div>}
            </div>
          </>);
        })()}
      </section>

      {showForm && (
        <section className="dark-card admin-acq-form-card">
          <div className="admin-acq-section-heading"><div><h2>Add a potential client</h2><p>Record a business and the public source where its need was identified.</p></div></div>
          <form className="admin-acq-form" onSubmit={addLead}>
            <label>Business / organisation name *<input required value={form.company_name} onChange={(event) => setForm({ ...form, company_name: event.target.value })} placeholder="e.g. ABC Engineering" /></label>
            <label>Contact person<input value={form.contact_name} onChange={(event) => setForm({ ...form, contact_name: event.target.value })} placeholder="Publicly listed contact" /></label>
            <label>Business email<input type="email" value={form.contact_email} onChange={(event) => setForm({ ...form, contact_email: event.target.value })} placeholder="name@company.co.za" /></label>
            <label>Website<input type="url" value={form.website_url} onChange={(event) => setForm({ ...form, website_url: event.target.value })} placeholder="https://" /></label>
            <label>Original source URL<input type="url" value={form.source_url} onChange={(event) => setForm({ ...form, source_url: event.target.value })} placeholder="Link to public job post or business enquiry" /></label>
            <label>Source platform<input value={form.source_platform} onChange={(event) => setForm({ ...form, source_platform: event.target.value })} placeholder="Company website, LinkedIn, public job board…" /></label>
            <label>Service needed<input value={form.service_needed} onChange={(event) => setForm({ ...form, service_needed: event.target.value })} placeholder="Web development, CAD drafting…" /></label>
            <label>Location<input value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} placeholder="City, province or country" /></label>
            <label className="admin-acq-full">Why this is a good prospect<textarea rows={3} value={form.lead_summary} onChange={(event) => setForm({ ...form, lead_summary: event.target.value })} placeholder="Summarise the public requirement and why Freelance Hub SA may be relevant." /></label>
            <div className="admin-acq-form-actions"><button className="admin-acq-primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Save potential client"}</button><button className="admin-acq-secondary" type="button" onClick={() => { setShowForm(false); setForm(emptyForm); }}>Cancel</button></div>
          </form>
        </section>
      )}

      <section className="dark-card admin-acq-leads-card">
        <div className="admin-acq-section-heading"><div><h2>{listView === "active" ? "Business prospects" : "Business outreach history"}</h2><p>{listView === "active" ? "Potential clients identified from public business-demand signals. Verify the organisation and requirement before outreach; no tender closing date is required." : "Only prospects where outreach was actually recorded appear here."}</p></div><div><strong>{loading ? "—" : businessLeads.length} records</strong> <button className="admin-acq-secondary" type="button" onClick={() => void loadLeads()} disabled={loading}>Refresh</button></div></div>
        <div style={{ display: "flex", gap: 8, margin: "14px 0", flexWrap: "wrap" }}>
          <button type="button" className={listView === "active" ? "admin-acq-primary" : "admin-acq-secondary"} onClick={() => setListView("active")}>Active prospects ({counts.active})</button>
          <button type="button" className={listView === "history" ? "admin-acq-primary" : "admin-acq-secondary"} onClick={() => setListView("history")}>Outreach history ({counts.history})</button>
        </div>
        <div className="admin-acq-filters">
          <input aria-label="Search business prospects and tenders" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search business, contact or service…" />
          <select aria-label="Filter by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">All statuses</option>{statuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}</select>
        </div>
        {renderLeadTable(businessLeads, "No business prospects found.")}
      </section>

      <section className="dark-card admin-acq-leads-card">
        <div className="admin-acq-section-heading"><div><h2>{listView === "active" ? "Tender opportunities and verification queue" : "Tender outreach history"}</h2><p>{listView === "active" ? "Verified tenders and undated notices awaiting manual closing-date verification. Confirm the official notice before outreach." : "Only tender opportunities where outreach was actually recorded appear here."}</p></div><strong>{loading ? "—" : tenderLeads.length} records</strong></div>
        {renderLeadTable(tenderLeads, "No tender opportunities found.")}
      </section>

      <section className="admin-acq-next dark-card"><div><h2>Discovery and outreach safeguards</h2><p>Business prospects and formal tender opportunities are tracked separately. Business prospects remain available for manual verification without a closing date. Undated tenders remain visible as pending verification and are not counted as verified open opportunities. Add the exact note “Closing date verified: YYYY-MM-DD” only after checking the official tender documents. Verified tenders leave Active prospects when that deadline passes. Mark “email sent” only after sending manually. No email is sent automatically.</p></div><span>Manual review required</span></section>
    </AdminLayout>
  );
}