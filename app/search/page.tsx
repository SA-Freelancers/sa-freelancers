"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/app/lib/supabase";
import EmptyState from "../components/EmptyState";
import LoadingSkeleton from "@/app/components/LoadingSkeleton";
import MarketplaceHero from "@/app/components/MarketplaceHero";

type Job = {
  id: string;
  title?: string;
  description?: string;
  category?: string;
  budget?: number | string;
  created_at?: string;
  location?: string;
  featured?: boolean;
  urgent?: boolean;
  high_paying?: boolean;
  status?: "open" | "closed" | "expired";
  is_demo?: boolean;
  demo_expires_at?: string | null;
  application_count: number;
};

export default function SearchPage() {
  const searchParams = useSearchParams();
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState(
    searchParams.get("category") || ""
  );
  const [minBudget, setMinBudget] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [activeSearch, setActiveSearch] = useState("");

  useEffect(() => {
    void checkAccess();
  }, []);

  useEffect(() => {
    const category = searchParams.get("category");
    if (category) {
      setSelectedCategory(category);
    }
  }, [searchParams]);

  const checkAccess = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setLoading(false);
      return;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profile?.role !== "freelancer") {
      setAllowed(false);
      setLoading(false);
      return;
    }

    setAllowed(true);
    await loadJobs();
    setLoading(false);
  };

  const loadJobs = async () => {
    const now = Date.now();
    const thirtyDaysAgo = new Date(
      now - 30 * 24 * 60 * 60 * 1000
    ).toISOString();

    const { data, error } = await supabase
      .from("jobs")
      .select("*")
      .eq("status", "open")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Job loading error:", error);
      setMessage("Unable to load jobs. Please refresh and try again.");
      setJobs([]);
      return;
    }

    const availableJobs = (data || []).filter((job) => {
      if (job.is_demo === true) {
        return (
          !!job.demo_expires_at &&
          new Date(job.demo_expires_at).getTime() > now
        );
      }

      return !!job.created_at && job.created_at >= thirtyDaysAgo;
    }) as Omit<Job, "application_count">[];

    if (!availableJobs.length) {
      setJobs([]);
      return;
    }

    const jobIds = availableJobs.map((job) => job.id);

    const { data: countRows, error: countError } = await supabase.rpc(
      "get_job_application_counts",
      { p_job_ids: jobIds }
    );

    if (countError) {
      console.error("Applicant count loading error:", countError);
      setMessage(
        "Jobs loaded, but applicant counts could not be retrieved. Please refresh."
      );
      setJobs(
        availableJobs.map((job) => ({
          ...job,
          application_count: 0,
        }))
      );
      return;
    }

    const countsByJobId = new Map<string, number>(
      (countRows || []).map(
        (row: {
          job_id: string;
          application_count: number | string;
        }) => [row.job_id, Number(row.application_count) || 0]
      )
    );

    setJobs(
      availableJobs.map((job) => ({
        ...job,
        application_count: countsByJobId.get(job.id) || 0,
      }))
    );
  };

  const saveJob = async (jobId: string) => {
    setMessage("");

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setMessage("Please login first.");
      return;
    }

    const { error } = await supabase.from("favorites").insert({
      user_id: user.id,
      job_id: jobId,
    });

    setMessage(error ? error.message : "Job saved!");
  };

  const clearFilters = () => {
    setSearch("");
    setActiveSearch("");
    setSelectedCategory("");
    setMinBudget("");
    setSortBy("newest");
  };

  const filteredJobs = jobs
    .filter((job) => {
      const text =
        `${job.title || ""} ${job.description || ""} ${job.category || ""}`.toLowerCase();

      const matchesSearch = text.includes(activeSearch.toLowerCase());
      const matchesCategory =
        !selectedCategory || job.category === selectedCategory;
      const matchesBudget =
        !minBudget || Number(job.budget || 0) >= Number(minBudget);

      return matchesSearch && matchesCategory && matchesBudget;
    })
    .sort((a, b) => {
      if (sortBy === "budget-high") {
        return Number(b.budget || 0) - Number(a.budget || 0);
      }

      if (sortBy === "budget-low") {
        return Number(a.budget || 0) - Number(b.budget || 0);
      }

      return (
        new Date(b.created_at || 0).getTime() -
        new Date(a.created_at || 0).getTime()
      );
    });

  const getPostedTime = (date?: string) => {
    if (!date) return "-";

    const hours = Math.floor(
      (Date.now() - new Date(date).getTime()) / 3600000
    );

    if (hours < 1) return "Just now";
    if (hours < 24) {
      return `${hours} hour${hours > 1 ? "s" : ""} ago`;
    }

    const days = Math.floor(hours / 24);

    if (days === 1) return "Yesterday";
    if (days < 7) return `${days} days ago`;

    const weeks = Math.floor(days / 7);

    return weeks === 1 ? "1 week ago" : `${weeks} weeks ago`;
  };

  if (loading) {
    return <LoadingSkeleton />;
  }

  if (!allowed) {
    return (
      <main className="contracts-page">
        <section className="dark-card contract-card">
          <p className="dashboard-badge">Freelancer Area</p>
          <h1>Access Restricted</h1>
          <p>Only freelancers can access job opportunities.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="search-page marketplace-refresh">
      {/* Interactive video hero */}
      <MarketplaceHero />

      <section className="marketplace-stats">
        <div>
          <b>▦</b>
          <span>
            <strong>{jobs.length}</strong>
            <small>Available jobs</small>
          </span>
        </div>

        <div>
          <b className="green">✦</b>
          <span>
            <strong>{jobs.filter((job) => job.featured).length}</strong>
            <small>Featured opportunities</small>
          </span>
        </div>

        <div>
          <b className="purple">⌕</b>
          <span>
            <strong>{filteredJobs.length}</strong>
            <small>Matching your filters</small>
          </span>
        </div>
      </section>

      <section className="dark-card search-filter-card marketplace-filter-panel">
        <div className="marketplace-panel-heading">
          <div>
            <label>DISCOVER YOUR NEXT PROJECT</label>
            <h2>Find the right opportunity</h2>
            <p>
              Search by keyword, choose a category or set your minimum budget.
            </p>
          </div>
          <span aria-hidden="true">⌕</span>
        </div>

        {message && (
          <p className="search-message" role="status">
            {message}
          </p>
        )}

        <div className="search-filters-grid marketplace-fields">
          <label>
            <span>Search opportunities</span>
            <input
              className="form-input"
              value={search}
              placeholder="Job title, skill or keyword..."
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  setActiveSearch(search);
                }
              }}
            />
          </label>

          <label>
            <span>Category</span>
            <select
              className="form-input"
              value={selectedCategory}
              onChange={(event) => setSelectedCategory(event.target.value)}
            >
              <option value="">All categories</option>
              <option value="Engineering">Engineering</option>
              <option value="CAD Drafting">CAD Drafting</option>
              <option value="Web Development">Web Development</option>
              <option value="Graphic Design">Graphic Design</option>
              <option value="Writing">Writing</option>
              <option value="Marketing">Marketing</option>
              <option value="Video Editing">Video Editing</option>
              <option value="Virtual Assistant">Virtual Assistant</option>
            </select>
          </label>

          <label>
            <span>Minimum budget (R)</span>
            <input
              className="form-input"
              type="number"
              min="0"
              placeholder="e.g. 1500"
              value={minBudget}
              onChange={(event) => setMinBudget(event.target.value)}
            />
          </label>

          <label>
            <span>Sort opportunities</span>
            <select
              className="form-input"
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
            >
              <option value="newest">Newest first</option>
              <option value="budget-high">Highest budget</option>
              <option value="budget-low">Lowest budget</option>
            </select>
          </label>
        </div>

        <div className="search-buttons marketplace-filter-actions">
          <button
            className="primary-action-btn"
            onClick={() => setActiveSearch(search)}
          >
            ⌕ &nbsp; Search jobs
          </button>

          <button className="secondary-action-btn" onClick={clearFilters}>
            Clear filters
          </button>

          <span>
            {filteredJobs.length}{" "}
            {filteredJobs.length === 1 ? "result" : "results"} found
          </span>
        </div>
      </section>

      <section className="search-section marketplace-results">
        <div className="marketplace-results-heading">
          <div>
            <label>THE LATEST PROJECTS</label>
            <h2>Available opportunities</h2>
            <p>
              Explore projects and find a client who needs what you do best.
            </p>
          </div>

          <div className="marketplace-result-count">
            <strong>{filteredJobs.length}</strong>
            <small>JOBS FOUND</small>
          </div>
        </div>

        {filteredJobs.length === 0 ? (
          <div className="marketplace-empty">
            <EmptyState
              emoji="💼"
              title="No jobs found"
              description="Try another keyword, category or budget. New jobs will appear here when clients post projects."
            />
          </div>
        ) : (
          <div className="marketplace-grid marketplace-refresh-grid">
            {filteredJobs.map((job) => (
              <article
                key={job.id}
                className="dark-card marketplace-card marketplace-refresh-card"
              >
                <div className="marketplace-card-top">
                  <span className="marketplace-badge">
                    {job.category || "General"}
                  </span>
                  <small>{getPostedTime(job.created_at)}</small>
                </div>

                <div className="marketplace-flags">
                  {job.featured && (
                    <span className="top-rated-badge">★ Featured</span>
                  )}
                  {job.urgent && (
                    <span className="verified-badge">⚡ Urgent</span>
                  )}
                  {job.high_paying && (
                    <span className="marketplace-highpay">
                      ◆ High paying
                    </span>
                  )}
                </div>

                <h3>{job.title || "Untitled Job"}</h3>

                <div className="job-location marketplace-location">
                  ⌖ &nbsp;{job.location || "Remote"}
                </div>

                <p className="marketplace-description">
                  {job.description?.slice(0, 150) || "No description yet."}
                  {(job.description?.length || 0) > 150 ? "…" : ""}
                </p>

                <div className="job-meta marketplace-meta">
                  <div>
                    <small>Budget</small>
                    <strong>
                      R{Number(job.budget || 0).toLocaleString("en-ZA")}
                    </strong>
                  </div>

                  <div>
                    <small>Applicants</small>
                    <strong>{job.application_count}</strong>
                  </div>

                  <div>
                    <small>Posted</small>
                    <strong>{getPostedTime(job.created_at)}</strong>
                  </div>
                </div>

                <div className="marketplace-actions marketplace-refresh-actions">
                  <Link
                    href={`/dashboard/jobs/${job.id}`}
                    className="primary-action-link"
                  >
                    View details <b>→</b>
                  </Link>

                  <button
                    onClick={() => saveJob(job.id)}
                    className="danger-action-btn"
                  >
                    ♡ &nbsp; Save job
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
