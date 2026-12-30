
import { NextRequest, NextResponse } from "next/server";
import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";
import { Resend } from "resend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_MESSAGE_LENGTH = 10000;

function cleanText(value: unknown, maxLength = 500): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function getClientIp(request: NextRequest): string | null {
  const forwardedFor = request.headers.get("x-forwarded-for");

  if (forwardedFor) {
    const ip = forwardedFor.split(",")[0]?.trim();
    if (ip) return ip;
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp || null;
}

export async function POST(request: NextRequest) {
  try {
    const contentLength = Number(
      request.headers.get("content-length") || 0
    );

    if (contentLength > 15000) {
      return NextResponse.json(
        { success: false, message: "Your report is too large." },
        { status: 413 }
      );
    }

    const body = await request.json();

    // Honeypot: silently accept bot submissions without sending email.
    if (cleanText(body.website, 200)) {
      return NextResponse.json({
        success: true,
        message: "Your report has been submitted.",
      });
    }

    // Shared IP-based rate limiting.
    const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
    const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;

    if (!redisUrl || !redisToken) {
      console.error("Safety report rate-limit configuration is missing.");

      return NextResponse.json(
        {
          success: false,
          message:
            "The reporting service is temporarily unavailable. Please try again later.",
        },
        { status: 503 }
      );
    }

    const clientIp = getClientIp(request);

    if (!clientIp) {
      console.error("Could not determine client IP for safety report.");

      return NextResponse.json(
        {
          success: false,
          message:
            "The reporting service is temporarily unavailable. Please try again later.",
        },
        { status: 503 }
      );
    }

    const redis = new Redis({
      url: redisUrl,
      token: redisToken,
    });

    const rateLimit = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(5, "1 h"),
      prefix: "freelance-hub:safety-report",
    });

    const { success, reset } = await rateLimit.limit(clientIp);

    if (!success) {
      const retryAfter = Math.max(
        1,
        Math.ceil((reset - Date.now()) / 1000)
      );

      return NextResponse.json(
        {
          success: false,
          message:
            "You have reached the safety report submission limit. Please try again later.",
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(retryAfter),
          },
        }
      );
    }

    const name = cleanText(body.name, 120);
    const email = cleanText(body.email, 254).toLowerCase();
    const category = cleanText(body.category, 100);
    const incidentDate = cleanText(body.incidentDate, 30);
    const reportedUser = cleanText(body.reportedUser, 200);
    const relevantUrl = cleanText(body.relevantUrl, 1000);
    const description = cleanText(
      body.description,
      MAX_MESSAGE_LENGTH
    );

    const allowedCategories = [
      "Account security",
      "Scam or fraud",
      "Harassment or threatening behaviour",
      "Suspicious user or activity",
      "Payment or financial safety",
      "Privacy or personal information",
      "Other safety concern",
    ];

    if (
      !name ||
      !email ||
      !category ||
      !description ||
      !isValidEmail(email) ||
      !allowedCategories.includes(category) ||
      description.length < 20
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Please complete all required fields and provide a valid email address and report description.",
        },
        { status: 400 }
      );
    }

    if (
      relevantUrl &&
      !/^https?:\/\/\S+$/i.test(relevantUrl)
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Please enter a valid URL beginning with http:// or https://.",
        },
        { status: 400 }
      );
    }

    const apiKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.RESEND_FROM_EMAIL;

    if (!apiKey || !fromEmail) {
      console.error("Safety report email configuration is missing.");

      return NextResponse.json(
        {
          success: false,
          message:
            "The reporting service is temporarily unavailable. Please try again later.",
        },
        { status: 500 }
      );
    }

    const resend = new Resend(apiKey);

    const safeName = escapeHtml(name);
    const safeEmail = escapeHtml(email);
    const safeCategory = escapeHtml(category);
    const safeDate = escapeHtml(incidentDate || "Not provided");
    const safeReportedUser = escapeHtml(
      reportedUser || "Not provided"
    );
    const safeUrl = escapeHtml(relevantUrl || "Not provided");
    const safeDescription = escapeHtml(description).replace(
      /\n/g,
      "<br>"
    );

    const { data, error } = await resend.emails.send({
      from: fromEmail,
      to: ["security@freelancehubsa.co.za"],
      replyTo: email,
      subject: `Safety Report: ${category}`,
      html: `
        <h2>New Freelance Hub SA Safety Report</h2>
        <p>A safety concern has been submitted through the website.</p>

        <h3>Reporter details</h3>
        <p><strong>Name:</strong> ${safeName}</p>
        <p><strong>Email:</strong> ${safeEmail}</p>

        <h3>Incident details</h3>
        <p><strong>Category:</strong> ${safeCategory}</p>
        <p><strong>Incident date:</strong> ${safeDate}</p>
        <p><strong>Reported user/account:</strong> ${safeReportedUser}</p>
        <p><strong>Relevant URL:</strong> ${safeUrl}</p>

        <h3>Description</h3>
        <p>${safeDescription}</p>

        <hr />
        <p><small>Submitted through the Freelance Hub SA Safety Centre.</small></p>
      `,
    });

    if (error) {
      console.error("Resend safety report error:", error);

      return NextResponse.json(
        {
          success: false,
          message:
            "We could not submit your report. Please try again later.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Your safety report has been submitted successfully.",
      reference: data?.id,
    });
  } catch (error) {
    console.error("Safety report submission error:", error);

    return NextResponse.json(
      {
        success: false,
        message:
          "An unexpected error occurred. Please try again later.",
      },
      { status: 500 }
    );
  }
}
