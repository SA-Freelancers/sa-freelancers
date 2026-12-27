
import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { verifyMarketplaceAdmin } from "@/app/lib/marketplace/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const MODEL = process.env.OPENAI_MODEL || "gpt-6-luna";

type GeneratedContent = {
  topic: string;
  facebook_headline: string;
  facebook_content: string;
  facebook_hashtags: string;
  facebook_image_description: string;
  linkedin_headline: string;
  linkedin_content: string;
  linkedin_hashtags: string;
  linkedin_image_description: string;
};

function getSouthAfricanDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Johannesburg",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function isValidGeneratedContent(
  value: unknown
): value is GeneratedContent {
  if (!value || typeof value !== "object") return false;

  const content = value as Record<string, unknown>;

  const fields = [
    "topic",
    "facebook_headline",
    "facebook_content",
    "facebook_hashtags",
    "facebook_image_description",
    "linkedin_headline",
    "linkedin_content",
    "linkedin_hashtags",
    "linkedin_image_description",
  ];

  return fields.every(
    (field) =>
      typeof content[field] === "string" &&
      (content[field] as string).trim().length > 0
  );
}

async function generateSocialContent(): Promise<GeneratedContent> {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY is not configured.");
  }
  const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

  const response = await openai.responses.create({
    model: MODEL,
    instructions: `
You are the professional social media content writer for Freelance Hub SA,
a South African freelance marketplace connecting clients with freelancers.

Create one useful, engaging daily topic and two different social media posts
about exactly the same topic.

Audience:
South African businesses, entrepreneurs, organisations, startups and
people who need freelance services.

Freelance Hub SA service categories include:
web development, graphic design, digital marketing, writing,
mechanical CAD, virtual assistance and general freelance services.

Content requirements:
- Sound natural, professional and human.
- Do not use generic AI-sounding introductions.
- Do not invent clients, testimonials, statistics, success stories,
  partnerships or platform features.
- Focus on useful advice, client problems, hiring freelancers,
  business growth and the value of freelance services.
- Make the Facebook post conversational and engaging.
- Make the LinkedIn post professional, insightful and business-oriented.
- Both posts must discuss the same daily topic.
- Include a clear call to action encouraging potential clients
  to visit Freelance Hub SA.
- Do not invent a website URL. Use the name Freelance Hub SA.
- Create platform-specific headlines, hashtags and image descriptions.
- Image descriptions should be practical concepts for social media artwork.
- Hashtags must be relevant and appropriate for each platform.
- Avoid excessive emojis and hashtags.
- Return valid JSON only, with no Markdown fences or additional commentary.
`,
    input: `
Generate today's social media content for Freelance Hub SA.

Today's South African date: ${getSouthAfricanDate()}.

Return a JSON object with exactly these string fields:

{
  "topic": "Shared daily topic",
  "facebook_headline": "Facebook headline",
  "facebook_content": "Complete Facebook caption including call to action",
  "facebook_hashtags": "Facebook hashtags",
  "facebook_image_description": "Facebook image concept",
  "linkedin_headline": "LinkedIn headline",
  "linkedin_content": "Complete LinkedIn post including call to action",
  "linkedin_hashtags": "LinkedIn hashtags",
  "linkedin_image_description": "LinkedIn image concept"
}
`,
    max_output_tokens: 2200,
  });

  const output = response.output_text;

  if (!output) {
    throw new Error("OpenAI returned an empty response.");
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(output);
  } catch {
    throw new Error("OpenAI returned content in an invalid JSON format.");
  }

  if (!isValidGeneratedContent(parsed)) {
    throw new Error("Generated content is missing one or more required fields.");
  }

  return parsed;
}

export async function GET(request: NextRequest) {
  try {
    const auth = await verifyMarketplaceAdmin(request);

    if (!auth.ok) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const { data, error } = await auth.adminClient
      .from("social_media_content")
      .select("*")
      .order("content_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      throw new Error(error.message);
    }

    return NextResponse.json(
      { success: true, content: data ?? [] },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to load social media content.";

    console.error("Social media content loading error:", message);

    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyMarketplaceAdmin(request);

    if (!auth.ok) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        { error: "OpenAI is not configured on the server." },
        { status: 503 }
      );
    }

    const generated = await generateSocialContent();

    const { data, error } = await auth.adminClient
      .from("social_media_content")
      .insert({
        content_date: getSouthAfricanDate(),
        topic: generated.topic,
        facebook_headline: generated.facebook_headline,
        facebook_content: generated.facebook_content,
        facebook_hashtags: generated.facebook_hashtags,
        facebook_image_description: generated.facebook_image_description,
        linkedin_headline: generated.linkedin_headline,
        linkedin_content: generated.linkedin_content,
        linkedin_hashtags: generated.linkedin_hashtags,
        linkedin_image_description: generated.linkedin_image_description,
        status: "draft",
        created_by: auth.userId,
      })
      .select("*")
      .single();

    if (error) {
      throw new Error(error.message);
    }

    return NextResponse.json({
      success: true,
      message: "Social media content generated and saved as a draft.",
      content: data,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Social media generation failed.";

    console.error("Social media generation error:", message);

    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await verifyMarketplaceAdmin(request);

    if (!auth.ok) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const body = await request.json();

    const id = typeof body.id === "string" ? body.id : "";
    const action = typeof body.action === "string" ? body.action : "";

    if (!id) {
      return NextResponse.json(
        { error: "A content record ID is required." },
        { status: 400 }
      );
    }

    const allowedFields = [
      "topic",
      "facebook_headline",
      "facebook_content",
      "facebook_hashtags",
      "facebook_image_description",
      "linkedin_headline",
      "linkedin_content",
      "linkedin_hashtags",
      "linkedin_image_description",
    ];

    const updates: Record<string, string> = {};

    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        if (
          typeof body[field] !== "string" ||
          !body[field].trim() ||
          body[field].length > 10000
        ) {
          return NextResponse.json(
            { error: `Invalid value for ${field}.` },
            { status: 400 }
          );
        }

        updates[field] = body[field].trim();
      }
    }

    if (action === "approve") {
      updates.status = "approved" as never;
    } else if (action === "reject") {
      updates.status = "rejected" as never;
    } else if (action === "draft") {
      updates.status = "draft" as never;
    } else if (action && action !== "update") {
      return NextResponse.json(
        { error: "Unsupported content action." },
        { status: 400 }
      );
    }

    if (action === "approve") {
      Object.assign(updates, {
        reviewed_by: auth.userId,
        approved_at: new Date().toISOString(),
      });
    } else if (action === "reject" || action === "draft") {
      Object.assign(updates, {
        reviewed_by: auth.userId,
        approved_at: null,
      });
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: "No valid changes were supplied." },
        { status: 400 }
      );
    }

    updates.updated_at = new Date().toISOString();

    const { data, error } = await auth.adminClient
      .from("social_media_content")
      .update(updates)
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      throw new Error(error.message);
    }

    return NextResponse.json({
      success: true,
      message: "Social media content updated.",
      content: data,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to update social media content.";

    console.error("Social media update error:", message);

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
