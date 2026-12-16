"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/app/lib/supabase";
import AdminLayout from "@/app/dashboard/admin/shared/components/AdminLayout";
import "../admin/acquisition/acquisition.css";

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
};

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

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-ZA", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function ClientAcquisitionPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<LeadForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [discoveryRunning, setDiscoveryRunning] = useState(false);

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
    const { data, error } = await supabase
      .from("prospect_leads")
      .select("id, company_name, contact_name, contact_email, contact_phone, website_url, source_url, source_platform, service_needed, location, country, lead_summary, notes, status, discovered_at, created_at")
      .order("discovered_at", { ascending: false })
      .limit(500);

    if (error) {
      setMessage(error.message.includes("prospect_leads") || error.code === "42P01"
        ? "The acquisition database has not been installed yet. Run the SQL migration supplied with this update in Supabase."
        : `Unable to load leads: ${error.message}`);
      setLeads([]);
    } else {
      setLeads((data ?? []) as Lead[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads]);

  const filteredLeads = useMemo(() => {
    const term = search.trim().toLowerCase();
    return leads.filter((lead) => {
      const matchesStatus = statusFilter === "all" || lead.status === statusFilter;
      const searchable = [lead.company_name, lead.contact_name, lead.contact_email, lead.service_needed, lead.location].filter(Boolean).join(" ").toLowerCase();
      return matchesStatus && (!term || searchable.includes(term));
    });
  }, [leads, search, statusFilter]);

  const counts = useMemo(() => ({
    total: leads.length,
    new: leads.filter((lead) => lead.status === "new").length,
    inProgress: leads.filter((lead) => ["qualified", "draft_ready", "contacted", "replied", "interested"].includes(lead.status)).length,
    converted: leads.filter((lead) => lead.status === "registered").length,
  }), [leads]);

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
      const data = await response.json();

console.log("DISCOVERY RESPONSE:", data);

if (!response.ok) {
  throw new Error(data.error || "Discovery failed");
}
      const payload = await response.json();
      if (!response.ok) {
        setMessage(payload.error || "Lead discovery could not be completed.");
        return;
      }
      const result = payload.result;
      setMessage(`Discovery completed: reviewed ${result.resultsReviewed} public search results, identified ${result.qualifiedSignals} possible demand signals, saved ${result.leadsSaved} new prospects and skipped ${result.duplicatesSkipped} duplicates.`);
      await loadLeads();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Lead discovery failed. Please try again.");
    } finally {
      setDiscoveryRunning(false);
    }
  }

  async function updateStatus(id: string, status: LeadStatus) {
    const { error } = await supabase.from("prospect_leads").update({ status }).eq("id", id);
    if (error) {
      setMessage(`Could not update lead: ${error.message}`);
    } else {
      setLeads((current) => current.map((lead) => lead.id === id ? { ...lead, status } : lead));
    }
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
          <p>Search public web results from the past week for signs that businesses need freelance support. Social platforms that prohibit automated collection are excluded.</p>
        </div>
        <button type="button" className="admin-acq-primary" onClick={() => void runDiscovery()} disabled={discoveryRunning}>
          {discoveryRunning ? "Searching public sources…" : "Run lead discovery"}
        </button>
      </section>

      {message && <div className="admin-acq-message" role="status">{message}</div>}

      <section className="admin-acq-stats">
        <article className="dark-card"><span>Total prospects</span><strong>{loading ? "—" : counts.total}</strong><small>Saved in your pipeline</small></article>
        <article className="dark-card"><span>New leads</span><strong>{loading ? "—" : counts.new}</strong><small>Not yet qualified</small></article>
        <article className="dark-card"><span>In progress</span><strong>{loading ? "—" : counts.inProgress}</strong><small>Qualified through outreach</small></article>
        <article className="dark-card"><span>Registered clients</span><strong>{loading ? "—" : counts.converted}</strong><small>Converted on the platform</small></article>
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
        <div className="admin-acq-section-heading"><div><h2>Potential clients</h2><p>Review the source, need and outreach stage for each prospect.</p></div><button className="admin-acq-secondary" type="button" onClick={() => void loadLeads()} disabled={loading}>Refresh</button></div>
        <div className="admin-acq-filters">
          <input aria-label="Search prospects" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search business, contact or service…" />
          <select aria-label="Filter by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">All statuses</option>{statuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}</select>
        </div>
        {loading ? <p className="admin-acq-empty">Loading prospects…</p> : filteredLeads.length === 0 ? <div className="admin-acq-empty"><strong>No prospects found yet.</strong><span>Add your first potential client, or connect the discovery provider in the next stage.</span></div> : (
          <div className="admin-acq-table-wrap"><table className="admin-acq-table"><thead><tr><th>Business</th><th>Need / source</th><th>Contact</th><th>Discovered</th><th>Status</th></tr></thead><tbody>{filteredLeads.map((lead) => <tr key={lead.id}><td><strong>{lead.company_name}</strong><span>{lead.location || lead.country}</span>{lead.website_url && <a href={lead.website_url} target="_blank" rel="noreferrer">Website ↗</a>}</td><td><strong>{lead.service_needed || "Not specified"}</strong>{lead.source_platform && <span>{lead.source_platform}</span>}{lead.source_url && <a href={lead.source_url} target="_blank" rel="noreferrer">View original source ↗</a>}</td><td>{lead.contact_name || "—"}<span>{lead.contact_email || "No public email captured"}</span></td><td>{formatDate(lead.discovered_at)}</td><td><select aria-label={`Status for ${lead.company_name}`} value={lead.status} onChange={(event) => void updateStatus(lead.id, event.target.value as LeadStatus)}>{statuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}</select></td></tr>)}</tbody></table></div>
        )}
      </section>

      <section className="admin-acq-next dark-card"><div><h2>Discovery and outreach safeguards</h2><p>Search results are saved with their original source links. Verify that each request is current and that the organisation is correctly identified before collecting a business contact or preparing outreach. No email is sent automatically.</p></div><span>Manual review required</span></section>
    </AdminLayout>
  );
}
