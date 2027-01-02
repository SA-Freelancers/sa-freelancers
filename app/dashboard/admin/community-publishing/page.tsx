
"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/app/lib/supabase";
import AdminLayout from "@/app/dashboard/admin/shared/components/AdminLayout";

type Publisher = {
  id: string;
  full_name: string;
  email: string;
  role: string;
  is_admin: boolean;
  is_demo: boolean;
  suspended: boolean;
  headline: string | null;
};

type Settings = {
  publishing_enabled: boolean;
  weekly_post_target: number;
  timezone: string;
  birthday_automation_enabled: boolean;
  holiday_automation_enabled: boolean;
  industry_news_requires_approval: boolean;
  publisher_profile_id: string | null;
};

type Counts = {
  pendingApproval: number;
  scheduled: number;
  published: number;
  failed: number;
};

type PendingPost = {
  id: string;
  source_type: string;
  publishing_mode: string;
  title: string;
  content: string;
  status: string;
  scheduled_at: string | null;
  created_at: string;
};

type UpcomingPost = {
  id: string;
  source_type: string;
  title: string;
  status: string;
  scheduled_at: string | null;
  created_at: string;
};

type HistoryItem = {
  id: string;
  queue_id: string | null;
  event_type: string;
  details: unknown;
  error_message: string | null;
  created_at: string;
};

type DashboardResponse = {
  success?: boolean;
  error?: string;
  settings: Settings | null;
  publisher: Publisher | null;
  counts: Counts;
  pending: PendingPost[];
  upcoming: UpcomingPost[];
  history: HistoryItem[];
};

type ReviewAction = "approve" | "reject";

function formatDate(value: string | null) {
  if (!value) return "Not scheduled";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Invalid date";

  return new Intl.DateTimeFormat("en-ZA", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Johannesburg",
  }).format(date);
}

function readableValue(value: unknown) {
  if (value === null || value === undefined) return "—";

  if (typeof value === "string") return value;

  try {
    return JSON.stringify(value);
  } catch {
    return "Details unavailable";
  }
}

function StatusRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        gap: 16,
        padding: "10px 0",
        borderBottom: "1px solid rgba(148,163,184,.15)",
        overflowWrap: "anywhere",
      }}
    >
      <span style={{ opacity: 0.75 }}>{label}</span>
      <strong style={{ textAlign: "right" }}>{value}</strong>
    </div>
  );
}

function CountCard({
  title,
  value,
  description,
}: {
  title: string;
  value: number;
  description: string;
}) {
  return (
    <section
      className="dark-card"
      style={{ padding: 20, minWidth: 0 }}
    >
      <p style={{ opacity: 0.7, margin: 0 }}>{title}</p>
      <h2 style={{ fontSize: 32, margin: "10px 0" }}>{value}</h2>
      <p style={{ opacity: 0.65, fontSize: 13, margin: 0 }}>
        {description}
      </p>
    </section>
  );
}

export default function CommunityPublishingPage() {
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [dashboard, setDashboard] =
    useState<DashboardResponse | null>(null);

  const [error, setError] = useState("");
  const [reviewMessage, setReviewMessage] = useState("");
  const [reviewError, setReviewError] = useState("");
  const [reviewActionId, setReviewActionId] =
    useState<string | null>(null);
  const [scheduleValues, setScheduleValues] = useState<
    Record<string, { date: string; time: string }>
  >({});

  const loadDashboard = useCallback(async () => {
    setRefreshing(true);
    setError("");

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        throw new Error(
          "Your administrator session could not be verified. Please sign in again."
        );
      }

      const response = await fetch(
        "/api/admin/community-publishing/dashboard",
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
          cache: "no-store",
        }
      );

      const body = await response.json();

      if (!response.ok || !body.success) {
        throw new Error(
          body.error || "Unable to load Community Publishing data."
        );
      }

      setDashboard(body as DashboardResponse);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  async function reviewPost(
    queueId: string,
    action: ReviewAction
  ) {
    let reason = "";
    let scheduledAt: string | null = null;

    if (action === "approve") {
      const selected = scheduleValues[queueId];

      if (!selected?.date || !selected?.time) {
        setReviewError(
          "Select both a publishing date and time before approving this post."
        );
        setReviewMessage("");
        return;
      }

      // Interpret the selected date and time as South African time (UTC+2).
      const scheduledDate = new Date(
        `${selected.date}T${selected.time}:00+02:00`
      );

      if (Number.isNaN(scheduledDate.getTime())) {
        setReviewError("The selected publishing date and time are invalid.");
        setReviewMessage("");
        return;
      }

      if (scheduledDate.getTime() <= Date.now()) {
        setReviewError(
          "The publishing date and time must be in the future."
        );
        setReviewMessage("");
        return;
      }

      scheduledAt = scheduledDate.toISOString();

      const confirmed = window.confirm(
        `Approve and schedule this publication for ${formatDate(scheduledAt)} South African time?\n\nThe post will not be published immediately.`
      );

      if (!confirmed) return;
    }

    if (action === "reject") {
      const enteredReason = window.prompt(
        "Enter the reason for rejecting this publication:"
      );

      if (enteredReason === null) return;

      reason = enteredReason.trim();

      if (!reason) {
        setReviewError("A rejection reason is required.");
        setReviewMessage("");
        return;
      }

      if (reason.length > 1000) {
        setReviewError(
          "The rejection reason cannot exceed 1000 characters."
        );
        setReviewMessage("");
        return;
      }

      const confirmed = window.confirm(
        "Are you sure you want to reject this publication?"
      );

      if (!confirmed) return;
    }

    setReviewActionId(queueId);
    setReviewMessage("");
    setReviewError("");

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        throw new Error(
          "Your administrator session could not be verified. Please sign in again."
        );
      }

      const response = await fetch(
        "/api/admin/community-publishing/review",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            queueId,
            action,
            reason,
            scheduledAt,
          }),
          cache: "no-store",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "The review action could not be completed."
        );
      }

      setReviewMessage(
        result.message ||
          "The publication review decision was saved."
      );

      await loadDashboard();
    } catch (err) {
      setReviewError(
        err instanceof Error
          ? err.message
          : "An unexpected review error occurred."
      );
    } finally {
      setReviewActionId(null);
    }
  }

  useEffect(() => {
    let active = true;

    async function initialise() {
      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) {
          if (active) setAllowed(false);
          return;
        }

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("is_admin, suspended")
          .eq("id", user.id)
          .single();

        if (
          profileError ||
          !profile?.is_admin ||
          profile.suspended
        ) {
          if (active) setAllowed(false);
          return;
        }

        if (active) {
          setAllowed(true);
          await loadDashboard();
        }
      } catch {
        if (active) {
          setAllowed(false);
          setLoading(false);
        }
      }
    }

    void initialise();

    return () => {
      active = false;
    };
  }, [loadDashboard]);

  if (loading) {
    return (
      <AdminLayout
        title="Community Publishing Centre"
        description="Manage official Freelance Hub SA Community publishing."
      >
        <section className="dark-card" style={{ padding: 24 }}>
          Loading publishing dashboard...
        </section>
      </AdminLayout>
    );
  }

  if (!allowed) {
    return (
      <AdminLayout
        title="Community Publishing Centre"
        description="Manage official Freelance Hub SA Community publishing."
      >
        <section className="dark-card" style={{ padding: 24 }}>
          You do not have permission to access this page. Please sign in
          using an active administrator account.
        </section>
      </AdminLayout>
    );
  }

  const settings = dashboard?.settings;
  const counts = dashboard?.counts;

  return (
    <AdminLayout
      title="Community Publishing Centre"
      description="Manage official Freelance Hub SA announcements, industry updates and community publishing."
      actions={
        <button
          type="button"
          onClick={() => void loadDashboard()}
          disabled={refreshing || reviewActionId !== null}
          style={{
            padding: "10px 16px",
            borderRadius: 8,
            cursor:
              refreshing || reviewActionId !== null
                ? "not-allowed"
                : "pointer",
            opacity: refreshing ? 0.6 : 1,
          }}
        >
          {refreshing ? "Refreshing..." : "Refresh dashboard"}
        </button>
      }
    >
      {error && (
        <section
          role="alert"
          className="dark-card"
          style={{
            padding: 16,
            marginBottom: 18,
            border: "1px solid rgba(239,68,68,.5)",
          }}
        >
          <strong>Dashboard error</strong>
          <p>{error}</p>
        </section>
      )}

      {!dashboard && !error && (
        <section className="dark-card" style={{ padding: 20 }}>
          No dashboard data is currently available.
        </section>
      )}

      {dashboard && (
        <>
          <section
            className="dark-card"
            style={{ padding: 24, marginBottom: 18 }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 12,
              }}
            >
              <div>
                <p style={{ opacity: 0.7, marginBottom: 6 }}>
                  AUTOMATED PUBLISHING STATUS
                </p>
                <h2 style={{ margin: 0 }}>
                  {settings?.publishing_enabled
                    ? "Publishing enabled"
                    : "Publishing disabled"}
                </h2>
              </div>

              <span
                style={{
                  padding: "8px 12px",
                  borderRadius: 8,
                  background: settings?.publishing_enabled
                    ? "rgba(22,163,74,.15)"
                    : "rgba(234,179,8,.15)",
                  border: settings?.publishing_enabled
                    ? "1px solid rgba(22,163,74,.4)"
                    : "1px solid rgba(234,179,8,.4)",
                }}
              >
                {settings?.publishing_enabled ? "ACTIVE" : "PAUSED"}
              </span>
            </div>

            <p style={{ opacity: 0.75, marginBottom: 0 }}>
              Automated publishing is currently{" "}
              {settings?.publishing_enabled ? "enabled" : "disabled"}.
              This dashboard does not change that setting.
            </p>
          </section>

          <section
            style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fit, minmax(190px, 1fr))",
              gap: 14,
              marginBottom: 18,
            }}
          >
            <CountCard
              title="Pending approval"
              value={counts?.pendingApproval ?? 0}
              description="Posts awaiting administrator review"
            />
            <CountCard
              title="Scheduled"
              value={counts?.scheduled ?? 0}
              description="Posts waiting for their scheduled date"
            />
            <CountCard
              title="Published"
              value={counts?.published ?? 0}
              description="Successfully published queue items"
            />
            <CountCard
              title="Failed"
              value={counts?.failed ?? 0}
              description="Publications requiring investigation"
            />
          </section>

          <section
            className="dark-card"
            style={{ padding: 24, marginBottom: 18 }}
          >
            <h2 style={{ marginTop: 0 }}>
              Official publisher identity
            </h2>

            {dashboard.publisher ? (
              <>
                <StatusRow
                  label="Publisher name"
                  value={dashboard.publisher.full_name}
                />
                <StatusRow
                  label="Publisher email"
                  value={dashboard.publisher.email}
                />
                <StatusRow
                  label="Platform role"
                  value={dashboard.publisher.role}
                />
                <StatusRow
                  label="Administrator privileges"
                  value={dashboard.publisher.is_admin ? "Yes" : "No"}
                />
                <StatusRow
                  label="Demo account"
                  value={dashboard.publisher.is_demo ? "Yes" : "No"}
                />
                <StatusRow
                  label="Account status"
                  value={
                    dashboard.publisher.suspended
                      ? "Suspended"
                      : "Active"
                  }
                />
                <StatusRow
                  label="Publisher account ID"
                  value={dashboard.publisher.id}
                />
              </>
            ) : (
              <p role="alert">
                The configured publisher profile could not be found.
                Check the publisher profile ID in the publishing settings.
              </p>
            )}
          </section>

          <section
            className="dark-card"
            style={{ padding: 24, marginBottom: 18 }}
          >
            <h2 style={{ marginTop: 0 }}>
              Publishing configuration
            </h2>

            {settings ? (
              <>
                <StatusRow
                  label="Weekly publishing target"
                  value={`${settings.weekly_post_target} posts`}
                />
                <StatusRow
                  label="Publishing timezone"
                  value={settings.timezone}
                />
                <StatusRow
                  label="Birthday automation"
                  value={
                    settings.birthday_automation_enabled
                      ? "Enabled"
                      : "Disabled"
                  }
                />
                <StatusRow
                  label="Public holiday automation"
                  value={
                    settings.holiday_automation_enabled
                      ? "Enabled"
                      : "Disabled"
                  }
                />
                <StatusRow
                  label="Industry news approval"
                  value={
                    settings.industry_news_requires_approval
                      ? "Administrator approval required"
                      : "Approval not required"
                  }
                />
              </>
            ) : (
              <p>Publishing settings have not been configured.</p>
            )}
          </section>

          <section
            className="dark-card"
            style={{ padding: 24, marginBottom: 18 }}
          >
            <h2 style={{ marginTop: 0 }}>
              Pending approval queue
            </h2>

            {reviewMessage && (
              <div
                role="status"
                style={{
                  padding: 14,
                  marginBottom: 14,
                  borderRadius: 8,
                  background: "rgba(22,163,74,.12)",
                  border: "1px solid rgba(22,163,74,.4)",
                }}
              >
                {reviewMessage}
              </div>
            )}

            {reviewError && (
              <div
                role="alert"
                style={{
                  padding: 14,
                  marginBottom: 14,
                  borderRadius: 8,
                  background: "rgba(239,68,68,.12)",
                  border: "1px solid rgba(239,68,68,.4)",
                }}
              >
                {reviewError}
              </div>
            )}

            {dashboard.pending.length === 0 ? (
              <p style={{ opacity: 0.7 }}>
                There are currently no posts awaiting approval.
              </p>
            ) : (
              <div style={{ display: "grid", gap: 16 }}>
                {dashboard.pending.map((post) => (
                  <article
                    key={post.id}
                    style={{
                      padding: 16,
                      borderRadius: 10,
                      background: "rgba(15,23,42,.35)",
                      border: "1px solid rgba(148,163,184,.2)",
                    }}
                  >
                    <h3 style={{ marginTop: 0 }}>{post.title}</h3>

                    <p style={{ whiteSpace: "pre-wrap" }}>
                      {post.content}
                    </p>

                    <StatusRow
                      label="Source"
                      value={post.source_type}
                    />
                    <StatusRow
                      label="Publishing mode"
                      value={post.publishing_mode}
                    />
                    <StatusRow
                      label="Submitted"
                      value={formatDate(post.created_at)}
                    />
                    <StatusRow
                      label="Queue ID"
                      value={post.id}
                    />

                    <div
                      style={{
                        display: "grid",
                        gap: 12,
                        marginTop: 18,
                      }}
                    >
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns:
                            "repeat(auto-fit, minmax(200px, 1fr))",
                          gap: 12,
                        }}
                      >
                        <label style={{ display: "grid", gap: 6 }}>
                          <strong>Publishing date</strong>
                          <input
                            type="date"
                            required
                            min={new Intl.DateTimeFormat("en-CA", {
                              timeZone: "Africa/Johannesburg",
                              year: "numeric",
                              month: "2-digit",
                              day: "2-digit",
                            }).format(new Date())}
                            value={scheduleValues[post.id]?.date ?? ""}
                            onChange={(event) =>
                              setScheduleValues((current) => ({
                                ...current,
                                [post.id]: {
                                  date: event.target.value,
                                  time: current[post.id]?.time ?? "",
                                },
                              }))
                            }
                            style={{
                              padding: 10,
                              borderRadius: 8,
                              width: "100%",
                            }}
                          />
                        </label>

                        <label style={{ display: "grid", gap: 6 }}>
                          <strong>Publishing time (South African time)</strong>
                          <input
                            type="time"
                            required
                            value={scheduleValues[post.id]?.time ?? ""}
                            onChange={(event) =>
                              setScheduleValues((current) => ({
                                ...current,
                                [post.id]: {
                                  date: current[post.id]?.date ?? "",
                                  time: event.target.value,
                                },
                              }))
                            }
                            style={{
                              padding: 10,
                              borderRadius: 8,
                              width: "100%",
                            }}
                          />
                        </label>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          gap: 12,
                          flexWrap: "wrap",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            void reviewPost(post.id, "approve")
                          }
                          disabled={reviewActionId !== null}
                          style={{
                            padding: "10px 18px",
                            borderRadius: 8,
                            border: "1px solid rgba(22,163,74,.5)",
                            background: "rgba(22,163,74,.15)",
                            color: "inherit",
                            cursor:
                              reviewActionId !== null
                                ? "not-allowed"
                                : "pointer",
                            opacity:
                              reviewActionId !== null ? 0.6 : 1,
                            fontWeight: 600,
                          }}
                        >
                          {reviewActionId === post.id
                            ? "Processing..."
                            : "Approve and schedule"}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            void reviewPost(post.id, "reject")
                          }
                          disabled={reviewActionId !== null}
                          style={{
                            padding: "10px 18px",
                            borderRadius: 8,
                            border: "1px solid rgba(239,68,68,.5)",
                            background: "rgba(239,68,68,.12)",
                            color: "inherit",
                            cursor:
                              reviewActionId !== null
                                ? "not-allowed"
                                : "pointer",
                            opacity:
                              reviewActionId !== null ? 0.6 : 1,
                            fontWeight: 600,
                          }}
                        >
                          Reject post
                        </button>
                      </div>
                    </div>

                    <p
                      style={{
                        opacity: 0.7,
                        fontSize: 13,
                        marginBottom: 0,
                      }}
                    >
                      Approval does not publish this post. Publication
                      will be handled separately by the publishing engine.
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section
            className="dark-card"
            style={{ padding: 24, marginBottom: 18 }}
          >
            <h2 style={{ marginTop: 0 }}>
              Upcoming scheduled publications
            </h2>

            {dashboard.upcoming.length === 0 ? (
              <p style={{ opacity: 0.7 }}>
                No publications are currently scheduled.
              </p>
            ) : (
              <div style={{ display: "grid", gap: 14 }}>
                {dashboard.upcoming.map((post) => (
                  <article
                    key={post.id}
                    style={{
                      padding: 14,
                      borderRadius: 8,
                      background: "rgba(15,23,42,.35)",
                    }}
                  >
                    <strong>{post.title}</strong>
                    <StatusRow
                      label="Source"
                      value={post.source_type}
                    />
                    <StatusRow
                      label="Scheduled for"
                      value={formatDate(post.scheduled_at)}
                    />
                    <StatusRow
                      label="Status"
                      value={post.status}
                    />
                  </article>
                ))}
              </div>
            )}
          </section>

          <section
            className="dark-card"
            style={{ padding: 24, marginBottom: 18 }}
          >
            <h2 style={{ marginTop: 0 }}>
              Publication history
            </h2>

            {dashboard.history.length === 0 ? (
              <p style={{ opacity: 0.7 }}>
                No publication events have been recorded yet.
              </p>
            ) : (
              <div style={{ display: "grid", gap: 12 }}>
                {dashboard.history.map((item) => (
                  <article
                    key={item.id}
                    style={{
                      padding: 14,
                      borderRadius: 8,
                      background: "rgba(15,23,42,.35)",
                      border: "1px solid rgba(148,163,184,.15)",
                    }}
                  >
                    <strong>{item.event_type}</strong>

                    <StatusRow
                      label="Date"
                      value={formatDate(item.created_at)}
                    />
                    <StatusRow
                      label="Queue ID"
                      value={item.queue_id ?? "—"}
                    />

                    <p style={{ overflowWrap: "anywhere" }}>
                      <strong>Details:</strong>{" "}
                      {readableValue(item.details)}
                    </p>

                    {item.error_message && (
                      <p role="alert">
                        <strong>Error:</strong>{" "}
                        {item.error_message}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="dark-card" style={{ padding: 24 }}>
            <h2 style={{ marginTop: 0 }}>
              Publishing safeguards
            </h2>

            <ul style={{ lineHeight: 1.9 }}>
              <li>
                Official posts use the dedicated publisher identity.
              </li>
              <li>
                Birthday greetings require explicit user consent.
              </li>
              <li>
                Industry news requires administrator approval.
              </li>
              <li>
                Scheduled publications use duplicate prevention.
              </li>
              <li>
                Publication events and failures are logged.
              </li>
              <li>
                Automated publishing remains disabled until activated
                through a separately tested control.
              </li>
            </ul>
          </section>
        </>
      )}
    </AdminLayout>
  );
}
