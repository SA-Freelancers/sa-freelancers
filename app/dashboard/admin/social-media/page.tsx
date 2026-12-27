
"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/app/lib/supabase";
import AdminLayout from "@/app/dashboard/admin/shared/components/AdminLayout";

type SocialContent = {
  id: string;
  content_date: string;
  topic: string;
  facebook_headline: string;
  facebook_content: string;
  facebook_hashtags: string;
  facebook_image_description: string;
  linkedin_headline: string;
  linkedin_content: string;
  linkedin_hashtags: string;
  linkedin_image_description: string;
  status: "draft" | "approved" | "rejected";
  created_at: string;
};

type ApiResponse = {
  success?: boolean;
  error?: string;
  content?: SocialContent | SocialContent[];
  message?: string;
};

const fields = [
  { key: "facebook_headline", label: "Facebook headline" },
  { key: "facebook_content", label: "Facebook caption" },
  { key: "facebook_hashtags", label: "Facebook hashtags" },
  { key: "facebook_image_description", label: "Facebook image description" },
  { key: "linkedin_headline", label: "LinkedIn headline" },
  { key: "linkedin_content", label: "LinkedIn caption" },
  { key: "linkedin_hashtags", label: "LinkedIn hashtags" },
  { key: "linkedin_image_description", label: "LinkedIn image description" },
] as const;

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-ZA", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Johannesburg",
  }).format(new Date(value));
}

export default function SocialMediaPage() {
  const [records, setRecords] = useState<SocialContent[]>([]);
  const [selected, setSelected] = useState<SocialContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [allowed, setAllowed] = useState(false);
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState(false);

  const getToken = useCallback(async () => {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      throw new Error("Your login session has expired. Please sign in again.");
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("is_admin, suspended")
      .eq("id", user.id)
      .single();

    if (profileError || !profile?.is_admin || profile.suspended) {
      setAllowed(false);
      throw new Error("Access restricted to active administrators.");
    }

    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError || !session?.access_token) {
      throw new Error("Your login session could not be verified.");
    }

    setAllowed(true);
    return session.access_token;
  }, []);

  const apiRequest = useCallback(async (
    method: "GET" | "POST" | "PATCH",
    body?: Record<string, unknown>
  ): Promise<ApiResponse> => {
    const token = await getToken();

    const response = await fetch("/api/admin/social-media", {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: "no-store",
    });

    const text = await response.text();

    let payload: ApiResponse;

    try {
      payload = JSON.parse(text) as ApiResponse;
    } catch {
      throw new Error(
        `The Social Media API returned an invalid response (HTTP ${response.status}).`
      );
    }

    if (!response.ok) {
      throw new Error(payload.error || "The request could not be completed.");
    }

    return payload;
  }, [getToken]);

  const loadContent = useCallback(async () => {
    setLoading(true);
    setMessage("");

    try {
      const payload = await apiRequest("GET");

      const content = Array.isArray(payload.content)
        ? payload.content
        : [];

      setRecords(content);

      if (selected) {
        const updated = content.find((item) => item.id === selected.id);
        setSelected(updated ?? null);
      }
    } catch (error) {
      setRecords([]);
      setAllowed(false);
      setMessage(
        error instanceof Error ? error.message : "Unable to load social media content."
      );
    } finally {
      setLoading(false);
    }
  }, [apiRequest, selected]);

  useEffect(() => {
    void loadContent();
  }, []);

  async function generateContent() {
    setGenerating(true);
    setMessage("");

    try {
      const payload = await apiRequest("POST");

      if (!payload.content || Array.isArray(payload.content)) {
        throw new Error("The generated content was not returned correctly.");
      }

      const generated = payload.content;

      setRecords((previous) => [
        generated,
        ...previous.filter((item) => item.id !== generated.id),
      ]);

      setSelected(generated);
      setEditing(false);
      setMessage(payload.message || "New social media content generated.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Content generation failed."
      );
    } finally {
      setGenerating(false);
    }
  }

  function updateSelected(
    field: keyof SocialContent,
    value: string
  ) {
    if (!selected) return;

    setSelected({
      ...selected,
      [field]: value,
    });
  }

  async function saveChanges() {
    if (!selected) return;

    setSaving(true);
    setMessage("");

    try {
      const updates: Record<string, unknown> = {
        id: selected.id,
        action: "update",
      };

      fields.forEach(({ key }) => {
        updates[key] = selected[key];
      });

      updates.topic = selected.topic;

      const payload = await apiRequest("PATCH", updates);

      if (!payload.content || Array.isArray(payload.content)) {
        throw new Error("The updated record was not returned.");
      }

      const updated = payload.content;

      setSelected(updated);
      setRecords((previous) =>
        previous.map((item) => item.id === updated.id ? updated : item)
      );

      setEditing(false);
      setMessage("Your changes have been saved.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to save changes."
      );
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(action: "approve" | "reject" | "draft") {
    if (!selected) return;

    const confirmation = action === "approve"
      ? "Approve this content for manual publishing?"
      : action === "reject"
        ? "Reject this content?"
        : "Return this content to draft status?";

    if (!window.confirm(confirmation)) return;

    setSaving(true);
    setMessage("");

    try {
      const payload = await apiRequest("PATCH", {
        id: selected.id,
        action,
      });

      if (!payload.content || Array.isArray(payload.content)) {
        throw new Error("The updated record was not returned.");
      }

      const updated = payload.content;

      setSelected(updated);
      setRecords((previous) =>
        previous.map((item) => item.id === updated.id ? updated : item)
      );

      setMessage(
        action === "approve"
          ? "Content approved. It is ready for manual publishing."
          : action === "reject"
            ? "Content rejected."
            : "Content returned to draft status."
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to update content status."
      );
    } finally {
      setSaving(false);
    }
  }

  async function copyText(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setMessage("Copied to clipboard.");
    } catch {
      setMessage("Unable to copy. Please select and copy the text manually.");
    }
  }

  function copyCompletePost(platform: "facebook" | "linkedin") {
    if (!selected) return;

    const content = platform === "facebook"
      ? [
          selected.facebook_headline,
          "",
          selected.facebook_content,
          "",
          selected.facebook_hashtags,
        ].join("\n")
      : [
          selected.linkedin_headline,
          "",
          selected.linkedin_content,
          "",
          selected.linkedin_hashtags,
        ].join("\n");

    void copyText(content);
  }

  if (loading) {
    return (
      <AdminLayout title="Social Media Content Centre">
        <section className="dark-card" style={{ padding: 24 }}>
          Loading social media content...
        </section>
      </AdminLayout>
    );
  }

  if (!allowed) {
    return (
      <AdminLayout title="Social Media Content Centre">
        <section className="dark-card" style={{ padding: 24 }}>
          {message || "You do not have permission to view this page."}
        </section>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout
      title="Social Media Content Centre"
      description="Prepare, review and manage daily Facebook and LinkedIn content for Freelance Hub SA."
      actions={
        <button
          type="button"
          onClick={generateContent}
          disabled={generating || saving}
          className="btn-primary"
        >
          {generating ? "Generating..." : "Generate Daily Content"}
        </button>
      }
    >
      {message && (
        <div
          className="dark-card"
          role="status"
          style={{ padding: 16, marginBottom: 20 }}
        >
          {message}
        </div>
      )}

      <section
        className="dark-card"
        style={{ padding: 20, marginBottom: 24 }}
      >
        <h2>Content overview</h2>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))",
            gap: 16,
            marginTop: 18,
          }}
        >
          {[
            ["Total records", records.length],
            ["Drafts", records.filter((item) => item.status === "draft").length],
            ["Approved", records.filter((item) => item.status === "approved").length],
            ["Rejected", records.filter((item) => item.status === "rejected").length],
          ].map(([label, value]) => (
            <div
              key={label}
              className="dark-card"
              style={{ padding: 16 }}
            >
              <p style={{ opacity: 0.7 }}>{label}</p>
              <h2>{value}</h2>
            </div>
          ))}
        </div>
      </section>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(240px, 0.8fr) minmax(0, 2fr)",
          gap: 20,
          alignItems: "start",
        }}
      >
        <section className="dark-card" style={{ padding: 20 }}>
          <div style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 10,
            alignItems: "center",
          }}>
            <h2>Content history</h2>
            <button type="button" onClick={() => void loadContent()}>
              Refresh
            </button>
          </div>

          {records.length === 0 ? (
            <p style={{ marginTop: 20, opacity: 0.7 }}>
              No content generated yet.
            </p>
          ) : (
            <div style={{
              display: "grid",
              gap: 12,
              marginTop: 18,
            }}>
              {records.map((record) => (
                <button
                  type="button"
                  key={record.id}
                  onClick={() => {
                    setSelected(record);
                    setEditing(false);
                    setMessage("");
                  }}
                  className="dark-card"
                  style={{
                    padding: 14,
                    textAlign: "left",
                    cursor: "pointer",
                    border: selected?.id === record.id
                      ? "1px solid var(--primary, #60a5fa)"
                      : undefined,
                  }}
                >
                  <strong>{record.topic}</strong>
                  <p style={{ fontSize: 12, opacity: 0.7, marginTop: 6 }}>
                    {record.content_date}
                  </p>
                  <p style={{
                    fontSize: 12,
                    textTransform: "capitalize",
                    marginTop: 6,
                  }}>
                    {record.status.replace("_", " ")}
                  </p>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="dark-card" style={{ padding: 20 }}>
          {!selected ? (
            <div>
              <h2>Daily content workspace</h2>
              <p style={{ opacity: 0.7, marginTop: 12 }}>
                Generate new content or select a previous record to review it.
              </p>
            </div>
          ) : (
            <>
              <div style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap",
              }}>
                <div>
                  <h2>{selected.topic}</h2>
                  <p style={{ opacity: 0.7, fontSize: 13, marginTop: 6 }}>
                    Content date: {selected.content_date} · Created: {formatDate(selected.created_at)}
                  </p>
                </div>

                <strong style={{ textTransform: "capitalize" }}>
                  {selected.status}
                </strong>
              </div>

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 18 }}>
                {!editing ? (
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    disabled={saving}
                  >
                    Edit content
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={saveChanges}
                      disabled={saving}
                    >
                      {saving ? "Saving..." : "Save changes"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(records.find((item) => item.id === selected.id) ?? selected);
                        setEditing(false);
                      }}
                      disabled={saving}
                    >
                      Cancel editing
                    </button>
                  </>
                )}
              </div>

              {fields.map(({ key, label }) => (
                <div key={key} style={{ marginTop: 20 }}>
                  <label
                    htmlFor={key}
                    style={{ display: "block", fontWeight: 600, marginBottom: 8 }}
                  >
                    {label}
                  </label>

                  {editing ? (
                    <textarea
                      id={key}
                      value={selected[key]}
                      onChange={(event) => updateSelected(key, event.target.value)}
                      rows={key.includes("content") ? 7 : 3}
                      style={{
                        width: "100%",
                        padding: 12,
                        borderRadius: 8,
                        resize: "vertical",
                        color: "inherit",
                        background: "transparent",
                        border: "1px solid var(--border, #555)",
                      }}
                    />
                  ) : (
                    <div className="dark-card" style={{
                      padding: 14,
                      whiteSpace: "pre-wrap",
                      overflowWrap: "anywhere",
                    }}>
                      {selected[key]}
                    </div>
                  )}
                </div>
              ))}

              <div style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 10,
                marginTop: 24,
              }}>
                <button
                  type="button"
                  onClick={() => copyCompletePost("facebook")}
                  disabled={editing}
                >
                  Copy Facebook post
                </button>

                <button
                  type="button"
                  onClick={() => copyCompletePost("linkedin")}
                  disabled={editing}
                >
                  Copy LinkedIn post
                </button>

                {selected.status !== "approved" && (
                  <button
                    type="button"
                    onClick={() => void changeStatus("approve")}
                    disabled={saving || editing}
                  >
                    Approve content
                  </button>
                )}

                {selected.status !== "rejected" && (
                  <button
                    type="button"
                    onClick={() => void changeStatus("reject")}
                    disabled={saving || editing}
                  >
                    Reject content
                  </button>
                )}

                {selected.status !== "draft" && (
                  <button
                    type="button"
                    onClick={() => void changeStatus("draft")}
                    disabled={saving || editing}
                  >
                    Return to draft
                  </button>
                )}
              </div>

              <p style={{ marginTop: 18, fontSize: 13, opacity: 0.7 }}>
                Approval prepares content for manual publishing only. No
                automatic Facebook, LinkedIn or Community feed publication occurs.
              </p>
            </>
          )}
        </section>
      </div>
    </AdminLayout>
  );
}
