import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ParsedAddress = {
  name?: string;
  address?: string;
};

function safeDate(value: Date | string | undefined): string | null {
  if (!value) return null;

  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export async function GET(request: NextRequest) {
  let client: ImapFlow | null = null;
  let mailboxLock: { release: () => void } | null = null;

  try {
    // Verify required server configuration.
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const email = process.env.SUPPORT_EMAIL;
    const password = process.env.SUPPORT_EMAIL_PASSWORD;
    const host = process.env.SUPPORT_IMAP_HOST;
    const port = Number(process.env.SUPPORT_IMAP_PORT || 993);

    if (
      !supabaseUrl ||
      !serviceRoleKey ||
      !email ||
      !password ||
      !host ||
      !Number.isInteger(port) ||
      port < 1 ||
      port > 65535
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Support mailbox server configuration is incomplete.",
        },
        { status: 500 },
      );
    }

    // Require a valid logged-in administrator.
    const authorization = request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        { success: false, error: "Authentication required." },
        { status: 401 },
      );
    }

    const accessToken = authorization.slice("Bearer ".length).trim();

    if (!accessToken) {
      return NextResponse.json(
        { success: false, error: "Authentication required." },
        { status: 401 },
      );
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const { data: userData, error: userError } =
      await admin.auth.getUser(accessToken);

    if (userError || !userData.user) {
      return NextResponse.json(
        { success: false, error: "Unable to verify your login session." },
        { status: 401 },
      );
    }

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id, is_admin, suspended")
      .eq("id", userData.user.id)
      .maybeSingle();

    if (
      profileError ||
      !profile ||
      profile.is_admin !== true ||
      profile.suspended === true
    ) {
      return NextResponse.json(
        { success: false, error: "Administrator access required." },
        { status: 403 },
      );
    }

    // Limit each request to a reasonable number of recent messages.
    const requestedLimit = Number(
      request.nextUrl.searchParams.get("limit") || 30,
    );
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(50, Math.max(1, Math.floor(requestedLimit)))
      : 30;

    client = new ImapFlow({
      host,
      port,
      secure: true,
      auth: {
  user: email,
  pass: password,
  loginMethod: "AUTH=LOGIN",
},
      logger: false,
      socketTimeout: 20_000,
      greetingTimeout: 15_000,
      connectionTimeout: 15_000,
    });

    await client.connect();
    mailboxLock = await client.getMailboxLock("INBOX");

    const mailboxStatus = await client.status("INBOX", {
      messages: true,
    });

    // ImapFlow may return false if the mailbox status cannot be obtained.
    if (!mailboxStatus) {
      throw new Error("Unable to read INBOX mailbox status.");
    }

    const totalMessages = mailboxStatus.messages || 0;

    if (totalMessages === 0) {
      return NextResponse.json(
        {
          success: true,
          mailbox: email,
          totalMessages: 0,
          returned: 0,
          emails: [],
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    // Fetch only the newest messages by sequence number.
    const firstSequence = Math.max(1, totalMessages - limit + 1);
    const sequenceRange = `${firstSequence}:*`;

    const emails: Array<{
      uid: number | null;
      subject: string;
      fromName: string;
      fromEmail: string;
      to: string[];
      date: string | null;
      text: string;
      preview: string;
      isRead: boolean;
    }> = [];

    for await (const message of client.fetch(sequenceRange, {
      uid: true,
      envelope: true,
      internalDate: true,
      flags: true,
      source: true,
    })) {
      if (!message.source) continue;

      const parsed = await simpleParser(message.source);

      // mailparser types these fields as either one AddressObject or an array.
      const fromObjects = parsed.from
        ? Array.isArray(parsed.from)
          ? parsed.from
          : [parsed.from]
        : [];

      const toObjects = parsed.to
        ? Array.isArray(parsed.to)
          ? parsed.to
          : [parsed.to]
        : [];

      const parsedFrom = fromObjects
        .flatMap((item) => item.value || [])[0] as
        | ParsedAddress
        | undefined;

      const fromName =
        parsedFrom?.name?.trim() ||
        message.envelope?.from?.[0]?.name?.trim() ||
        "";

      const fromEmail =
        parsedFrom?.address?.trim() ||
        message.envelope?.from?.[0]?.address?.trim() ||
        "";

      const text = (parsed.text || "")
        .replace(/\r\n/g, "\n")
        .trim()
        .slice(0, 20_000);

      const recipients: string[] = toObjects
        .flatMap((item) => item.value || [])
        .map((recipient: ParsedAddress) => recipient.address)
        .filter((address): address is string => Boolean(address));

      const flags = message.flags || new Set<string>();

      emails.push({
        uid: typeof message.uid === "number" ? message.uid : null,
        subject:
          parsed.subject?.trim() ||
          message.envelope?.subject?.trim() ||
          "(No subject)",
        fromName,
        fromEmail,
        to: recipients,
        date: safeDate(parsed.date || message.internalDate),
        text,
        preview: text.replace(/\s+/g, " ").slice(0, 220),
        isRead: flags.has("\\Seen"),
      });
    }

    // Newest first. The API does not alter mailbox flags or messages.
    emails.sort((a, b) => {
      const aTime = a.date ? new Date(a.date).getTime() : 0;
      const bTime = b.date ? new Date(b.date).getTime() : 0;
      return bTime - aTime;
    });

    return NextResponse.json(
      {
        success: true,
        mailbox: email,
        totalMessages,
        returned: emails.length,
        emails,
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    console.error("Admin support inbox error:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          "Unable to retrieve support emails. Check the mailbox settings and server connection.",
      },
      { status: 500 },
    );
  } finally {
    try {
      mailboxLock?.release();
    } catch {
      // Ignore lock-release errors while closing the connection.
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
