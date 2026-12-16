"use client";

import {
  useEffect,
  useState,
} from "react";

import Link from "next/link";

import {
  useSearchParams,
} from "next/navigation";

import {
  supabase,
} from "@/app/lib/supabase";

import EmptyState from "../components/EmptyState";

import LoadingSkeleton from "@/app/components/LoadingSkeleton";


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

  const searchParams =
    useSearchParams();


  const [
    search,
    setSearch,
  ] = useState("");


  const [
    selectedCategory,
    setSelectedCategory,
  ] = useState(
    searchParams.get("category") ||
      ""
  );


  const [
    minBudget,
    setMinBudget,
  ] = useState("");


  const [
    sortBy,
    setSortBy,
  ] = useState(
    "newest"
  );


  const [
    jobs,
    setJobs,
  ] = useState<Job[]>([]);


  const [
    message,
    setMessage,
  ] = useState("");


  const [
    loading,
    setLoading,
  ] = useState(true);


  const [
    allowed,
    setAllowed,
  ] = useState(false);


  const [
    activeSearch,
    setActiveSearch,
  ] = useState("");


  /* =========================================================
     LOAD ACCESS
     ========================================================= */

  useEffect(() => {

    void checkAccess();

  }, []);


  /* =========================================================
     UPDATE CATEGORY FROM URL
     ========================================================= */

  useEffect(() => {

    const category =
      searchParams.get(
        "category"
      );

    if (category) {

      setSelectedCategory(
        category
      );

    }

  }, [searchParams]);


  /* =========================================================
     ACCESS CHECK
     ========================================================= */

  const checkAccess =
    async () => {

      const {
        data: {
          user,
        },
      } =
        await supabase.auth.getUser();


      if (!user) {

        setLoading(false);

        return;

      }


      const {
        data:
          profile,
      } =
        await supabase
          .from(
            "profiles"
          )
          .select(
            "role"
          )
          .eq(
            "id",
            user.id
          )
          .single();


      if (
        profile?.role !==
        "freelancer"
      ) {

        setAllowed(false);

        setLoading(false);

        return;

      }


      setAllowed(true);


      await loadJobs();


      setLoading(false);

    };


  /* =========================================================
     LOAD JOBS
     ========================================================= */

  const loadJobs = async () => {
    const now = Date.now();

    const thirtyDaysAgo = new Date(
      now - 30 * 24 * 60 * 60 * 1000
    ).toISOString();

    // Load open jobs first. Demo and genuine jobs have different expiry rules.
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
        // Demo jobs are visible only until their configured expiry date.
        return (
          !!job.demo_expires_at &&
          new Date(job.demo_expires_at).getTime() > now
        );
      }

      // Genuine jobs remain visible for 30 days after creation.
      return (
        !!job.created_at &&
        job.created_at >= thirtyDaysAgo
      );
    }) as Omit<Job, "application_count">[];

    if (availableJobs.length === 0) {
      setJobs([]);
      return;
    }

    const jobIds = availableJobs.map((job) => job.id);

    // Return aggregate counts only; do not expose application records.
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
        }) => [
          row.job_id,
          Number(row.application_count) || 0,
        ]
      )
    );

    setJobs(
      availableJobs.map((job) => ({
        ...job,
        application_count: countsByJobId.get(job.id) || 0,
      }))
    );
  };

  /* =========================================================
     SAVE JOB
     ========================================================= */

  const saveJob =
    async (
      jobId: string
    ) => {

      setMessage("");


      const {
        data: {
          user,
        },
      } =
        await supabase.auth.getUser();


      if (!user) {

        setMessage(
          "Please login first."
        );

        return;

      }


      const {
        error,
      } =
        await supabase
          .from(
            "favorites"
          )
          .insert({
            user_id:
              user.id,

            job_id:
              jobId,
          });


      setMessage(
        error
          ? error.message
          : "Job saved!"
      );

    };


  /* =========================================================
     CLEAR FILTERS
     ========================================================= */

  const clearFilters =
    () => {

      setSearch("");

      setActiveSearch("");

      setSelectedCategory("");

      setMinBudget("");

      setSortBy(
        "newest"
      );

    };


  /* =========================================================
     FILTERED JOBS
     ========================================================= */

  const filteredJobs =
    jobs
      .filter(
        (
          job
        ) => {

          const text =
            `${job.title || ""} ${job.description || ""} ${
              job.category ||
              ""
            }`.toLowerCase();


          const matchesSearch =
            text.includes(
              activeSearch.toLowerCase()
            );


          const matchesCategory =
            !selectedCategory ||
            job.category ===
              selectedCategory;


          const jobBudget =
            Number(
              job.budget ||
                0
            );


          const matchesBudget =
            !minBudget ||
            jobBudget >=
              Number(
                minBudget
              );


          return (
            matchesSearch &&
            matchesCategory &&
            matchesBudget
          );

        }
      )
      .sort(
        (
          a,
          b
        ) => {

          if (
            sortBy ===
            "budget-high"
          ) {

            return (
              Number(
                b.budget ||
                  0
              ) -
              Number(
                a.budget ||
                  0
              )
            );

          }


          if (
            sortBy ===
            "budget-low"
          ) {

            return (
              Number(
                a.budget ||
                  0
              ) -
              Number(
                b.budget ||
                  0
              )
            );

          }


          return (
            new Date(
              b.created_at ||
                0
            ).getTime() -
            new Date(
              a.created_at ||
                0
            ).getTime()
          );

        }
      );


  /* =========================================================
     POSTED TIME
     ========================================================= */

  const getPostedTime =
    (
      date?: string
    ) => {

      if (!date) {

        return "-";

      }


      const now =
        new Date();


      const posted =
        new Date(
          date
        );


      const diffMs =
        now.getTime() -
        posted.getTime();


      const hours =
        Math.floor(
          diffMs /
            (
              1000 *
              60 *
              60
            )
        );


      if (
        hours < 1
      ) {

        return "Just now";

      }


      if (
        hours < 24
      ) {

        return `${hours} hour${
          hours > 1
            ? "s"
            : ""
        } ago`;

      }


      const days =
        Math.floor(
          hours /
            24
        );


      if (
        days === 1
      ) {

        return "Yesterday";

      }


      if (
        days < 7
      ) {

        return `${days} days ago`;

      }


      const weeks =
        Math.floor(
          days /
            7
        );


      if (
        weeks === 1
      ) {

        return "1 week ago";

      }


      return `${weeks} weeks ago`;

    };


  /* =========================================================
     LOADING
     ========================================================= */

  if (
    loading
  ) {

    return (
      <LoadingSkeleton />
    );

  }


  /* =========================================================
     ACCESS RESTRICTED
     ========================================================= */

  if (
    !allowed
  ) {

    return (

      <main className="contracts-page">

        <section className="dark-card contract-card">

          <p className="dashboard-badge">
            Freelancer Area
          </p>

          <h1>
            Access Restricted
          </h1>

          <p>
            Only freelancers
            can access job
            opportunities.
          </p>

        </section>

      </main>

    );

  }


  /* =========================================================
     PAGE
     ========================================================= */

  return (

    <main className="search-page">


      {/* ==================================================
          HERO
      ================================================== */}

      <section className="search-hero dark-card">

        <p className="dashboard-badge">
          Freelancer Marketplace
        </p>

        <h1>
          Find paid job
          opportunities and grow
          your freelance career
        </h1>

        <p>
          Browse available
          projects, filter by
          budget and category,
          send professional
          proposals, and get
          hired by clients looking
          for your skills.
        </p>

      </section>


      {/* ==================================================
          FILTERS
      ================================================== */}

      <section className="dark-card search-filter-card">


        {message && (

          <p className="search-message">
            {message}
          </p>

        )}


        <div className="search-filters-grid">


          <input
            type="text"
            placeholder="🔍 Search jobs, skills, project titles..."
            value={search}
            onChange={
              (
                e
              ) =>
                setSearch(
                  e.target.value
                )
            }
            className="form-input"
          />


          <select
            value={
              selectedCategory
            }
            onChange={
              (
                e
              ) =>
                setSelectedCategory(
                  e.target.value
                )
            }
            className="form-input"
          >

            <option value="">
              All Categories
            </option>

            <option value="Engineering">
              Engineering
            </option>

            <option value="CAD Drafting">
              CAD Drafting
            </option>

            <option value="Web Development">
              Web Development
            </option>

            <option value="Graphic Design">
              Graphic Design
            </option>

            <option value="Writing">
              Writing
            </option>

            <option value="Marketing">
              Marketing
            </option>

            <option value="Video Editing">
              Video Editing
            </option>

            <option value="Virtual Assistant">
              Virtual Assistant
            </option>

          </select>


          <input
            type="number"
            placeholder="Minimum Budget"
            value={minBudget}
            onChange={
              (
                e
              ) =>
                setMinBudget(
                  e.target.value
                )
            }
            className="form-input"
          />


          <select
            value={sortBy}
            onChange={
              (
                e
              ) =>
                setSortBy(
                  e.target.value
                )
            }
            className="form-input"
          >

            <option value="newest">
              Newest First
            </option>

            <option value="budget-high">
              Highest Budget
            </option>

            <option value="budget-low">
              Lowest Budget
            </option>

          </select>


        </div>


        <div className="search-buttons">


          <button
            onClick={
              () =>
                setActiveSearch(
                  search
                )
            }
            className="primary-action-btn"
          >

            🔍 Search Jobs

          </button>


          <button
            onClick={
              clearFilters
            }
            className="secondary-action-btn"
          >

            Clear Filters

          </button>


        </div>


      </section>


      {/* ==================================================
          JOBS
      ================================================== */}

      <section className="search-section">


        <div
          style={{
            display:
              "flex",

            justifyContent:
              "space-between",

            alignItems:
              "center",

            flexWrap:
              "wrap",

            gap: 10,

            marginBottom:
              20,
          }}
        >

          <h2>
            Available Opportunities
          </h2>


          <p>

            <strong>
              {
                filteredJobs.length
              }
            </strong>{" "}
            Jobs Found

          </p>

        </div>


        {filteredJobs.length ===
        0 ? (

          <EmptyState
            emoji="💼"
            title="No jobs found"
            description="Try another keyword, category or budget. New jobs will appear here when clients post projects."
          />

        ) : (

          <div className="marketplace-grid">


            {filteredJobs.map(
              (
                job
              ) => (

                <div
                  key={
                    job.id
                  }
                  className="dark-card marketplace-card"
                >


                  <div
                    style={{
                      display:
                        "flex",

                      gap: 8,

                      flexWrap:
                        "wrap",

                      marginBottom:
                        8,
                    }}
                  >


                    <span className="marketplace-badge">

                      {
                        job.category ||
                        "General"
                      }

                    </span>


                    {job.featured && (

                      <span className="top-rated-badge">
                        ⭐ Featured
                      </span>

                    )}


                    {job.urgent && (

                      <span className="verified-badge">
                        🔥 Urgent
                      </span>

                    )}


                    {job.high_paying && (

                      <span className="top-rated-badge">
                        💎 High Paying
                      </span>

                    )}


                  </div>


                  <h3>

                    {
                      job.title ||
                      "Untitled Job"
                    }

                  </h3>


                  <div className="job-location">

                    🌍{" "}
                    {
                      job.location ||
                      "Remote"
                    }

                  </div>


                  <p>

                    {
                      job.description
                        ?.slice(
                          0,
                          100
                        ) ||
                      "No description yet."
                    }

                  </p>


                  <div className="job-meta">


                    <p className="job-meta-item">

                      <span>
                        💰 Budget
                      </span>

                      <span>

                        R
                        {
                          Number(
                            job.budget ||
                              0
                          ).toLocaleString(
                            "en-ZA"
                          )
                        }

                      </span>

                    </p>


                    <p className="job-meta-item">

                      <span>
                        👥 Applicants
                      </span>

                      <span>

{job.application_count}

                      </span>

                    </p>


                    <p className="job-meta-item">

                      <span>
                        🕒 Posted
                      </span>

                      <span>

                        {
                          getPostedTime(
                            job.created_at
                          )
                        }

                      </span>

                    </p>


                  </div>


                  <div className="marketplace-actions">


                    <Link
                      href={`/dashboard/jobs/${job.id}`}
                      className="primary-action-link"
                    >

                      View Details →

                    </Link>


                    <button
                      onClick={
                        () =>
                          saveJob(
                            job.id
                          )
                      }
                      className="danger-action-btn"
                    >

                      🤍 Save Job

                    </button>


                  </div>


                </div>

              )
            )}


          </div>

        )}


      </section>


    </main>

  );

}