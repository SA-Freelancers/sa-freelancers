
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { Resend } from "resend";
import { randomUUID } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type MailboxKey =
  | "support"
  | "billing"
  | "security"
  | "community"
  | "info";

type NotificationLog = {
  id: string;
  mailbox_key: MailboxKey;
  message_uid: number;
  uid_validity: number | string;
  sender_name: string | null;
  sender_email: string | null;
  subject: string;
  received_at: string | null;
  preview: string | null;
  email_attempts: number | null;
};

const MAX_EMAIL_ATTEMPTS = 5;

const mailboxes: Record<
  MailboxKey,
  { email: string; password: string }
> = {
  support: {
    email: process.env.SUPPORT_EMAIL || "support@freelancehubsa.co.za",
    password: process.env.SUPPORT_EMAIL_PASSWORD || "",
  },
  billing: {
    email: process.env.BILLING_EMAIL || "billing@freelancehubsa.co.za",
    password: process.env.BILLING_EMAIL_PASSWORD || "",
  },
  security: {
    email: process.env.SECURITY_EMAIL || "security@freelancehubsa.co.za",
    password: process.env.SECURITY_EMAIL_PASSWORD || "",
  },
  community: {
    email: process.env.COMMUNITY_EMAIL || "community@freelancehubsa.co.za",
    password: process.env.COMMUNITY_EMAIL_PASSWORD || "",
  },
  info: {
    email: process.env.INFO_EMAIL || "info@freelancehubsa.co.za",
    password: process.env.INFO_EMAIL_PASSWORD || "",
  },
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;

  if (
    !cronSecret ||
    request.headers.get("authorization") !== `Bearer ${cronSecret}`
  ) {
    return NextResponse.json(
      { success: false, error: "Unauthorized." },
      { status: 401 }
    );
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const resendApiKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.RESEND_FROM_EMAIL;

  const recipients = (
    process.env.ADMIN_EMAIL_NOTIFICATION_TO || ""
  )
    .split(",")
    .map((email) => email.trim())
    .filter(Boolean);

  const host = process.env.SUPPORT_IMAP_HOST;
  const port = Number(process.env.SUPPORT_IMAP_PORT || 993);

  if (
    !supabaseUrl ||
    !serviceRoleKey ||
    !resendApiKey ||
    !fromEmail ||
    !host ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    recipients.length !== 2
  ) {
    return NextResponse.json(
      {
        success: false,
        error: "Email notification configuration is incomplete.",
      },
      { status: 500 }
    );
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const resend = new Resend(resendApiKey);
  const sender = `Freelance Hub SA <${fromEmail}>`;

  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL ||
    "https://www.freelancehubsa.co.za"
  ).replace(/\/+$/, "");

  const lockToken = randomUUID();

  // Acquire the database-wide notification job lock.
  const { data: acquired, error: acquireError } = await admin.rpc(
    "acquire_admin_email_notification_lock",
    {
      p_lock_token: lockToken,
      p_lease_seconds: 1800,
    }
  );

  if (acquireError) {
    console.error("Unable to acquire email notification lock:", acquireError);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to acquire notification processing lock.",
      },
      { status: 500 }
    );
  }

  if (acquired !== true) {
    return NextResponse.json(
      {
        success: true,
        skipped: true,
        reason: "Another email notification job is already running.",
      },
      { status: 200 }
    );
  }

  const results: Array<{
    mailbox: MailboxKey;
    checked?: number;
    notified?: number;
    retried?: number;
    retryFailed?: number;
    exhausted?: number;
    baseline?: boolean;
    error?: string;
  }> = [];

  let lockReleaseError = false;

  /**
   * Send one notification and update its delivery record.
   * The stable idempotency key identifies the original mailbox message.
   */
  async function sendNotification(
    log: NotificationLog,
    mailboxEmail: string
  ): Promise<"sent" | "failed"> {
    const currentAttempts = Number(log.email_attempts || 0);

    if (currentAttempts >= MAX_EMAIL_ATTEMPTS) {
      return "failed";
    }

    const nextAttempt = currentAttempts + 1;
    const now = new Date().toISOString();

    const { error: attemptUpdateError } = await admin
      .from("admin_email_notification_logs")
      .update({
        email_attempts: nextAttempt,
        updated_at: now,
      })
      .eq("id", log.id);

    if (attemptUpdateError) {
      throw attemptUpdateError;
    }

    const senderName = log.sender_name || "Unknown sender";
    const senderAddress = log.sender_email || "Unknown address";
    const receivedAt = log.received_at
      ? new Date(log.received_at).toLocaleString("en-ZA", {
          timeZone: "Africa/Johannesburg",
        })
      : "Unknown";

    const subject = log.subject || "(No subject)";
    const preview = log.preview || "No text preview available.";

    try {
      const { error: sendError } = await resend.emails.send(
        {
          from: sender,
          to: recipients,
          subject: `New email received: ${mailboxEmail}`,
          html: `
            <div style="font-family:Arial,sans-serif;line-height:1.6">
              <h2>New email received</h2>
              <p><strong>Mailbox:</strong> ${escapeHtml(mailboxEmail)}</p>
              <p><strong>From:</strong> ${escapeHtml(senderName)} (${escapeHtml(senderAddress)})</p>
              <p><strong>Subject:</strong> ${escapeHtml(subject)}</p>
              <p><strong>Received:</strong> ${escapeHtml(receivedAt)}</p>
              <p><strong>Preview:</strong> ${escapeHtml(preview)}</p>
              <p>Sign in to the Freelance Hub SA Admin Dashboard to view and respond to this email.</p>
              <p>
                <a href="${escapeHtml(siteUrl)}/dashboard/admin/email">
                  Open Admin Email Inbox
                </a>
              </p>
            </div>
          `,
        },
        {
          idempotencyKey:
            `admin-email-${log.mailbox_key}-${log.uid_validity}-${log.message_uid}`,
        }
      );

      if (sendError) {
        throw new Error(sendError.message);
      }

      const sentAt = new Date().toISOString();

      const { error: successUpdateError } = await admin
        .from("admin_email_notification_logs")
        .update({
          email_status: "sent",
          email_sent_at: sentAt,
          last_error: null,
          updated_at: sentAt,
        })
        .eq("id", log.id);

      if (successUpdateError) {
        throw successUpdateError;
      }

      return "sent";
    } catch (error) {
      const message = getErrorMessage(error).slice(0, 2000);

      const { error: failureUpdateError } = await admin
        .from("admin_email_notification_logs")
        .update({
          email_status: "failed",
          last_error: message,
          updated_at: new Date().toISOString(),
        })
        .eq("id", log.id);

      if (failureUpdateError) {
        console.error(
          "Unable to record notification failure:",
          failureUpdateError
        );
        throw failureUpdateError;
      }

      console.error(
        `Notification delivery failed for ${log.mailbox_key}, UID ${log.message_uid}:`,
        message
      );

      return "failed";
    }
  }

  try {
    for (const mailboxKey of Object.keys(mailboxes) as MailboxKey[]) {
      const mailboxConfig = mailboxes[mailboxKey];

      let client: ImapFlow | null = null;
      let imapLock: { release: () => void } | null = null;

      try {
        if (!mailboxConfig.email || !mailboxConfig.password) {
          throw new Error("Mailbox credentials are incomplete.");
        }

        client = new ImapFlow({
          host,
          port,
          secure: true,
          auth: {
            user: mailboxConfig.email,
            pass: mailboxConfig.password,
            loginMethod: "AUTH=LOGIN",
          },
          logger: false,
          socketTimeout: 20000,
          greetingTimeout: 15000,
          connectionTimeout: 15000,
        });

        await client.connect();
        imapLock = await client.getMailboxLock("INBOX");

        const mailbox = client.mailbox;

        if (!mailbox) {
          throw new Error("Unable to open INBOX.");
        }

        const uidValidity = mailbox.uidValidity.toString();
        const currentLastUid = Math.max(0, mailbox.uidNext - 1);

        let checked = 0;
        let notified = 0;
        let retried = 0;
        let retryFailed = 0;
        let exhausted = 0;

        // Retry previously pending or failed notifications first.
        const { data: pendingLogs, error: pendingError } = await admin
          .from("admin_email_notification_logs")
          .select(
            "id,mailbox_key,message_uid,uid_validity,sender_name,sender_email,subject,received_at,preview,email_attempts"
          )
          .eq("mailbox_key", mailboxKey)
          .in("email_status", ["pending", "failed"])
          .order("created_at", { ascending: true })
          .limit(100);

        if (pendingError) {
          throw pendingError;
        }

        for (const pending of (pendingLogs || []) as NotificationLog[]) {
          const attempts = Number(pending.email_attempts || 0);

          if (attempts >= MAX_EMAIL_ATTEMPTS) {
            exhausted++;
            continue;
          }

          retried++;

          const outcome = await sendNotification(
            pending,
            mailboxConfig.email
          );

          if (outcome === "failed") {
            retryFailed++;
          } else {
            notified++;
          }
        }

        // Read the mailbox processing cursor.
        const { data: cursor, error: cursorError } = await admin
          .from("admin_email_notification_cursors")
          .select("uid_validity,last_processed_uid,baseline_completed")
          .eq("mailbox_key", mailboxKey)
          .maybeSingle();

        if (cursorError) {
          throw cursorError;
        }

        // First run or mailbox UIDVALIDITY reset:
        // establish a baseline without sending historical alerts.
        if (
          !cursor ||
          String(cursor.uid_validity) !== uidValidity
        ) {
          const now = new Date().toISOString();

          const { error } = await admin
            .from("admin_email_notification_cursors")
            .upsert(
              {
                mailbox_key: mailboxKey,
                uid_validity: uidValidity,
                last_processed_uid: currentLastUid,
                baseline_completed: true,
                last_checked_at: now,
                updated_at: now,
              },
              { onConflict: "mailbox_key" }
            );

          if (error) {
            throw error;
          }

          results.push({
            mailbox: mailboxKey,
            checked,
            notified,
            retried,
            retryFailed,
            exhausted,
            baseline: true,
          });

          continue;
        }

        const lastUid = Number(cursor.last_processed_uid || 0);

        if (!cursor.baseline_completed) {
          const now = new Date().toISOString();

          const { error } = await admin
            .from("admin_email_notification_cursors")
            .update({
              last_processed_uid: currentLastUid,
              baseline_completed: true,
              last_checked_at: now,
              updated_at: now,
            })
            .eq("mailbox_key", mailboxKey);

          if (error) {
            throw error;
          }

          results.push({
            mailbox: mailboxKey,
            checked,
            notified,
            retried,
            retryFailed,
            exhausted,
            baseline: true,
          });

          continue;
        }

        let highestProcessedUid = lastUid;

        if (currentLastUid > lastUid) {
          for await (const message of client.fetch(
            `${lastUid + 1}:*`,
            {
              uid: true,
              envelope: true,
              internalDate: true,
              source: true,
            },
            { uid: true }
          )) {
            const uid = message.uid;

            if (uid <= lastUid || uid > currentLastUid) {
              continue;
            }

            checked++;

            if (!message.source) {
              throw new Error(
                `Unable to retrieve message UID ${uid}.`
              );
            }

            const parsed = await simpleParser(message.source);
            const from = parsed.from?.value?.[0];

            const subject =
              parsed.subject?.trim() || "(No subject)";

            const receivedAt =
              parsed.date || message.internalDate || null;

            const preview = (parsed.text || "")
              .replace(/\s+/g, " ")
              .trim()
              .slice(0, 220);

            const { data: inserted, error: insertError } = await admin
              .from("admin_email_notification_logs")
              .insert({
                mailbox_key: mailboxKey,
                message_uid: uid,
                uid_validity: uidValidity,
                message_id: parsed.messageId || null,
                sender_name: from?.name || null,
                sender_email: from?.address || null,
                subject,
                received_at: receivedAt
                  ? new Date(receivedAt).toISOString()
                  : null,
                preview,
                email_status: "pending",
                email_attempts: 0,
                whatsapp_status: "skipped",
              })
              .select(
                "id,mailbox_key,message_uid,uid_validity,sender_name,sender_email,subject,received_at,preview,email_attempts"
              )
              .maybeSingle();

            if (insertError) {
              if (insertError.code === "23505") {
                // The unique message record already exists.
                // Its pending/failed state is handled by retry processing.
                highestProcessedUid = Math.max(
                  highestProcessedUid,
                  uid
                );
                continue;
              }

              throw insertError;
            }

            if (!inserted) {
              throw new Error(
                `Unable to create notification record for UID ${uid}.`
              );
            }

            const outcome = await sendNotification(
              inserted as NotificationLog,
              mailboxConfig.email
            );

            if (outcome === "sent") {
              notified++;
            } else {
              retryFailed++;
            }

            // The log record exists even if sending failed.
            // Future executions will retry it from the pending/failed query.
            highestProcessedUid = Math.max(
              highestProcessedUid,
              uid
            );
          }
        }

        const now = new Date().toISOString();

        const { error: cursorUpdateError } = await admin
          .from("admin_email_notification_cursors")
          .update({
            last_processed_uid: highestProcessedUid,
            last_checked_at: now,
            updated_at: now,
          })
          .eq("mailbox_key", mailboxKey);

        if (cursorUpdateError) {
          throw cursorUpdateError;
        }

        results.push({
          mailbox: mailboxKey,
          checked,
          notified,
          retried,
          retryFailed,
          exhausted,
        });
      } catch (error) {
        console.error(
          `Email notification error (${mailboxKey}):`,
          error
        );

        results.push({
          mailbox: mailboxKey,
          error: "Mailbox processing failed. Check server logs.",
        });
      } finally {
        try {
          imapLock?.release();
        } catch {
          // Ignore IMAP lock-release errors.
        }

        if (client) {
          try {
            if (client.usable) {
              await client.logout();
            } else {
              client.close();
            }
          } catch {
            client.close();
          }
        }
      }
    }
  } finally {
    // Release only the lock owned by this execution.
    const { data: released, error: releaseError } = await admin.rpc(
      "release_admin_email_notification_lock",
      {
        p_lock_token: lockToken,
      }
    );

    if (releaseError || released !== true) {
      lockReleaseError = true;

      console.error(
        "Unable to release email notification lock:",
        releaseError || "Lock was not released."
      );
    }
  }

  const failed = results.filter((result) => result.error).length;

  return NextResponse.json({
    success: failed === 0 && !lockReleaseError,
    mailboxesChecked: results.length,
    failedMailboxes: failed,
    lockReleased: !lockReleaseError,
    results,
  });
}
