"use client";

import { useCallback, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { supabase } from "@/app/lib/supabase";
import LoadingSkeleton from "@/app/components/LoadingSkeleton";

type ReportStatus = "pending" | "reviewing" | "resolved" | "dismissed";
type ContentStatus = "published" | "hidden" | "removed";

type CommunityReport = {
  id: string;
  reporter_id: string;
  post_id: string | null;
  comment_id: string | null;
  reason: string;
  details: string | null;
  status: ReportStatus;
  created_at: string;
  reviewed_at: string | null;
  targetType: "post" | "comment";
  targetId: string;
  targetContent: string;
  targetStatus: ContentStatus;
  targetOwnerId: string;
  targetOwnerName: string;
  reporterName: string;
};

const panelStyle: CSSProperties = {
  background: "rgba(15, 23, 42, 0.82)",
  border: "1px solid rgba(148, 163, 184, 0.18)",
  borderRadius: 16,
  padding: 22,
  color: "#e2e8f0",
};

const mutedStyle: CSSProperties = {
  color: "#94a3b8",
  lineHeight: 1.6,
};

const buttonStyle: CSSProperties = {
  border: "1px solid rgba(148, 163, 184, 0.28)",
  borderRadius: 9,
  padding: "9px 13px",
  color: "#e2e8f0",
  background: "rgba(51, 65, 85, 0.7)",
  cursor: "pointer",
  fontWeight: 600,
};

function formatDate(value: string) {
  return new Date(value).toLocaleString("en-ZA", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function statusColor(status: string) {
  if (status === "pending") return "#f59e0b";
  if (status === "reviewing") return "#60a5fa";
  if (status === "resolved") return "#34d399";
  if (status === "dismissed") return "#94a3b8";
  if (status === "hidden") return "#f59e0b";
  if (status === "removed") return "#f87171";
  return "#34d399";
}

export default function ModerationPage() {
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [reports, setReports] = useState<CommunityReport[]>([]);
  const [filter, setFilter] = useState<"open" | "all" | ReportStatus>("open");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const checkAccess = useCallback(async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setAllowed(false);
        return;
      }

      const { data: profile, error } = await supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", user.id)
        .single();

      if (error) throw error;
      setAllowed(profile?.is_admin === true);
    } catch (error) {
      console.error("Moderation access check failed:", error);
      setAllowed(false);
      setErrorMessage("Unable to verify administrator access. Please sign in again.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadCommunityReports = useCallback(async () => {
    setReportsLoading(true);
    setErrorMessage("");

    try {
      const { data: reportRows, error: reportError } = await supabase
        .from("community_reports")
        .select(
          "id, reporter_id, post_id, comment_id, reason, details, status, created_at, reviewed_at"
        )
        .order("created_at", { ascending: false })
        .limit(100);

      if (reportError) throw reportError;

      const rows = reportRows || [];
      if (rows.length === 0) {
        setReports([]);
        return;
      }

      const postIds = [...new Set(rows.map((row) => row.post_id).filter(Boolean))] as string[];
      const commentIds = [...new Set(rows.map((row) => row.comment_id).filter(Boolean))] as string[];
      const profileIds = [...new Set(rows.map((row) => row.reporter_id))];

      const [postResult, commentResult, reporterResult] = await Promise.all([
        postIds.length
          ? supabase
              .from("community_posts")
              .select("id, user_id, content, title, status")
              .in("id", postIds)
          : Promise.resolve({ data: [], error: null }),
        commentIds.length
          ? supabase
              .from("community_comments")
              .select("id, user_id, content, status")
              .in("id", commentIds)
          : Promise.resolve({ data: [], error: null }),
        supabase
          .from("community_public_profiles")
          .select("id, full_name")
          .in("id", profileIds),
      ]);

      if (postResult.error) throw postResult.error;
      if (commentResult.error) throw commentResult.error;
      if (reporterResult.error) throw reporterResult.error;

      const postMap = new Map((postResult.data || []).map((item) => [item.id, item]));
      const commentMap = new Map((commentResult.data || []).map((item) => [item.id, item]));

      const ownerIds = [
        ...new Set([
          ...(postResult.data || []).map((item) => item.user_id),
          ...(commentResult.data || []).map((item) => item.user_id),
        ]),
      ];
      const ownerResult = ownerIds.length
        ? await supabase
            .from("community_public_profiles")
            .select("id, full_name")
            .in("id", ownerIds)
        : { data: [], error: null };

      if (ownerResult.error) throw ownerResult.error;

      const profileMap = new Map(
        [...(reporterResult.data || []), ...(ownerResult.data || [])].map((item) => [
          item.id,
          item.full_name || "Community member",
        ])
      );

      const hydrated: CommunityReport[] = rows.map((row) => {
        const isPostReport = Boolean(row.post_id);
        const target = isPostReport
          ? postMap.get(row.post_id as string)
          : commentMap.get(row.comment_id as string);

        return {
          ...row,
          status: row.status as ReportStatus,
          targetType: isPostReport ? "post" : "comment",
          targetId: (isPostReport ? row.post_id : row.comment_id) || "",
          targetContent: target
            ? ("title" in target && target.title
                ? `${target.title}\n\n${target.content}`
                : target.content) || ""
            : "The reported content is no longer available.",
          targetStatus: (target?.status || "removed") as ContentStatus,
          targetOwnerId: target?.user_id || "",
          targetOwnerName: target?.user_id
            ? profileMap.get(target.user_id) || "Community member"
            : "Unknown member",
          reporterName: profileMap.get(row.reporter_id) || "Community member",
        };
      });

      setReports(hydrated);
    } catch (error) {
      console.error("Community reports loading failed:", error);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to load Community reports. Check the admin RLS policies."
      );
    } finally {
      setReportsLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkAccess();
  }, [checkAccess]);

  useEffect(() => {
    if (allowed) void loadCommunityReports();
  }, [allowed, loadCommunityReports]);

  const updateReportStatus = async (
    report: CommunityReport,
    nextStatus: ReportStatus
  ) => {
    setUpdatingId(report.id);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      const { error } = await supabase
        .from("community_reports")
        .update({
          status: nextStatus,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", report.id);

      if (error) throw error;

      setSuccessMessage(`Report marked as ${nextStatus}.`);
      await loadCommunityReports();
    } catch (error) {
      console.error("Community report update failed:", error);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to update this report. Check the Community admin RLS policy."
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const moderateContent = async (
    report: CommunityReport,
    nextContentStatus: "hidden" | "removed"
  ) => {
    const confirmed = window.confirm(
      nextContentStatus === "removed"
        ? "Remove this reported content? This changes its status to removed; it does not permanently delete the record."
        : "Hide this reported content from the Community feed?"
    );

    if (!confirmed) return;

    setUpdatingId(report.id);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      const table =
        report.targetType === "post" ? "community_posts" : "community_comments";

      const { error: contentError } = await supabase
        .from(table)
        .update({ status: nextContentStatus })
        .eq("id", report.targetId);

      if (contentError) throw contentError;

      const { error: reportError } = await supabase
        .from("community_reports")
        .update({
          status: "resolved",
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", report.id);

      if (reportError) throw reportError;

      setSuccessMessage(
        `Content ${nextContentStatus} and report marked as resolved.`
      );
      await loadCommunityReports();
    } catch (error) {
      console.error("Community content moderation failed:", error);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to moderate this content. Check the Community admin RLS policies."
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const visibleReports = reports.filter((report) => {
    if (filter === "all") return true;
    if (filter === "open") {
      return report.status === "pending" || report.status === "reviewing";
    }
    return report.status === filter;
  });

  const openCount = reports.filter(
    (report) => report.status === "pending" || report.status === "reviewing"
  ).length;

  if (loading) return <LoadingSkeleton />;

  if (!allowed) {
    return (
      <main className="contracts-page">
        <section className="dark-card contract-card">
          <p className="dashboard-badge">Admin</p>
          <h1>Access Restricted</h1>
          <p>Only administrators can access moderation tools.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="contracts-page">
      <section className="contracts-header dark-card">
        <p className="dashboard-badge">Admin</p>
        <h1>Moderation Center</h1>
        <p>
          Review platform activity, investigate reports and take action on
          suspicious users or content.
        </p>
      </section>

      {errorMessage && (
        <div role="alert" style={{ ...panelStyle, borderColor: "rgba(248,113,113,.55)", marginTop: 18 }}>
          <strong style={{ color: "#fca5a5" }}>Attention</strong>
          <p style={{ marginBottom: 0 }}>{errorMessage}</p>
        </div>
      )}

      {successMessage && (
        <div role="status" style={{ ...panelStyle, borderColor: "rgba(52,211,153,.45)", marginTop: 18 }}>
          <strong style={{ color: "#6ee7b7" }}>Success</strong>
          <p style={{ marginBottom: 0 }}>{successMessage}</p>
        </div>
      )}

      <section className="contracts-grid">
        <div className="dark-card contract-card">
          <h2>User Monitoring</h2>
          <p>Review reported users and suspend accounts when necessary.</p>
        </div>
        <div className="dark-card contract-card">
          <h2>Job Monitoring</h2>
          <p>Review suspicious jobs and projects that violate platform rules.</p>
        </div>
        <div className="dark-card contract-card">
          <h2>Proposal Monitoring</h2>
          <p>Detect contact sharing, spam and other prohibited behaviour.</p>
        </div>
        <div className="dark-card contract-card">
          <h2>Platform Safety</h2>
          <p>
            Maintain a safe and professional environment for clients and
            freelancers.
          </p>
        </div>
      </section>

      <section style={{ ...panelStyle, marginTop: 24 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <div>
            <p className="dashboard-badge">Community safety</p>
            <h2 style={{ margin: "8px 0" }}>Community Reports</h2>
            <p style={{ ...mutedStyle, margin: 0 }}>
              Review reported posts and comments. Hiding or removing content
              changes its status; it does not permanently delete records.
            </p>
          </div>
          <div style={{ textAlign: "right" }}>
            <strong style={{ display: "block", fontSize: 28 }}>{openCount}</strong>
            <span style={mutedStyle}>Open reports</span>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: 8,
            flexWrap: "wrap",
            margin: "20px 0",
          }}
        >
          {(
            [
              ["open", "Open"],
              ["pending", "Pending"],
              ["reviewing", "Reviewing"],
              ["resolved", "Resolved"],
              ["dismissed", "Dismissed"],
              ["all", "All reports"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              style={{
                ...buttonStyle,
                background:
                  filter === value ? "rgba(37, 99, 235, .32)" : buttonStyle.background,
                borderColor:
                  filter === value ? "rgba(96,165,250,.75)" : "rgba(148, 163, 184, 0.28)",
              }}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void loadCommunityReports()}
            disabled={reportsLoading}
            style={{ ...buttonStyle, marginLeft: "auto" }}
          >
            {reportsLoading ? "Refreshing..." : "↻ Refresh"}
          </button>
        </div>

        {reportsLoading && reports.length === 0 ? (
          <p style={mutedStyle}>Loading Community reports...</p>
        ) : visibleReports.length === 0 ? (
          <div
            style={{
              padding: "30px 16px",
              textAlign: "center",
              border: "1px dashed rgba(148,163,184,.3)",
              borderRadius: 12,
            }}
          >
            <h3 style={{ marginTop: 0 }}>No reports in this view</h3>
            <p style={mutedStyle}>
              Reports submitted by Community members will appear here.
            </p>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 14 }}>
            {visibleReports.map((report) => {
              const busy = updatingId === report.id;
              return (
                <article
                  key={report.id}
                  style={{
                    border: "1px solid rgba(148,163,184,.2)",
                    borderRadius: 13,
                    padding: 17,
                    background: "rgba(2,6,23,.25)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 12,
                      flexWrap: "wrap",
                    }}
                  >
                    <div>
                      <strong>
                        {report.targetType === "post" ? "Reported post" : "Reported comment"}
                      </strong>
                      <p style={{ ...mutedStyle, margin: "5px 0 0" }}>
                        Reported by {report.reporterName} · Content owner: {report.targetOwnerName}
                      </p>
                    </div>
                    <span
                      style={{
                        color: statusColor(report.status),
                        border: `1px solid ${statusColor(report.status)}66`,
                        borderRadius: 999,
                        padding: "5px 10px",
                        height: "fit-content",
                        fontSize: 12,
                        fontWeight: 700,
                        textTransform: "uppercase",
                      }}
                    >
                      {report.status}
                    </span>
                  </div>

                  <div style={{ marginTop: 13 }}>
                    <span style={{ ...mutedStyle, fontSize: 12 }}>REASON</span>
                    <p style={{ margin: "4px 0 10px", fontWeight: 700 }}>{report.reason}</p>
                    {report.details && (
                      <>
                        <span style={{ ...mutedStyle, fontSize: 12 }}>REPORT DETAILS</span>
                        <p style={{ margin: "4px 0 10px", whiteSpace: "pre-wrap" }}>
                          {report.details}
                        </p>
                      </>
                    )}
                    <span style={{ ...mutedStyle, fontSize: 12 }}>REPORTED CONTENT</span>
                    <blockquote
                      style={{
                        margin: "5px 0 10px",
                        padding: "11px 14px",
                        borderLeft: "3px solid #64748b",
                        background: "rgba(15,23,42,.7)",
                        borderRadius: "0 8px 8px 0",
                        whiteSpace: "pre-wrap",
                        overflowWrap: "anywhere",
                      }}
                    >
                      {report.targetContent}
                    </blockquote>
                    <p style={{ ...mutedStyle, fontSize: 12, margin: 0 }}>
                      Submitted {formatDate(report.created_at)}
                      {report.reviewed_at
                        ? ` · Reviewed ${formatDate(report.reviewed_at)}`
                        : ""}
                      {" · Content status: "}
                      <strong style={{ color: statusColor(report.targetStatus) }}>
                        {report.targetStatus}
                      </strong>
                    </p>
                  </div>

                  {report.status !== "resolved" && report.status !== "dismissed" && (
                    <div
                      style={{
                        display: "flex",
                        gap: 8,
                        flexWrap: "wrap",
                        marginTop: 15,
                      }}
                    >
                      {report.status === "pending" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void updateReportStatus(report, "reviewing")}
                          style={buttonStyle}
                        >
                          {busy ? "Updating..." : "Start review"}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy || report.targetStatus !== "published"}
                        onClick={() => void moderateContent(report, "hidden")}
                        style={{ ...buttonStyle, borderColor: "rgba(245,158,11,.55)" }}
                      >
                        Hide content
                      </button>
                      <button
                        type="button"
                        disabled={busy || report.targetStatus === "removed"}
                        onClick={() => void moderateContent(report, "removed")}
                        style={{ ...buttonStyle, borderColor: "rgba(248,113,113,.55)" }}
                      >
                        Remove content
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void updateReportStatus(report, "resolved")}
                        style={{ ...buttonStyle, borderColor: "rgba(52,211,153,.55)" }}
                      >
                        Resolve report
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void updateReportStatus(report, "dismissed")}
                        style={buttonStyle}
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
