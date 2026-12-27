
import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { createSupabaseAdminClient } from "@/app/lib/marketplace/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured.");
  }

  const openai = new OpenAI({ apiKey });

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
    throw new Error("OpenAI returned invalid JSON.");
  }

  if (!isValidGeneratedContent(parsed)) {
    throw new Error("Generated content is missing required fields.");
  }

  return parsed;
}

export async function GET(request: NextRequest) {
  try {
    const cronSecret = process.env.CRON_SECRET;

    if (!cronSecret) {
      console.error("CRON_SECRET is not configured.");
      return NextResponse.json(
        { error: "Cron authentication is not configured." },
        { status: 500 }
      );
    }

    const authorization = request.headers.get("authorization");

    if (authorization !== `Bearer ${cronSecret}`) {
      return NextResponse.json(
        { error: "Unauthorized." },
        { status: 401 }
      );
    }

    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        { error: "OpenAI is not configured." },
        { status: 503 }
      );
    }

    const adminClient = createSupabaseAdminClient();
    const contentDate = getSouthAfricanDate();

    // Do not generate a second scheduled draft for the same date.
    const { data: existing, error: lookupError } = await adminClient
      .from("social_media_content")
      .select("id")
      .eq("content_date", contentDate)
      .eq("generation_source", "scheduled")
      .maybeSingle();

    if (lookupError) {
      throw new Error(lookupError.message);
    }

    if (existing) {
      return NextResponse.json({
        success: true,
        skipped: true,
        message: "Today's scheduled content already exists.",
        contentId: existing.id,
        contentDate,
      });
    }

    const generated = await generateSocialContent();

    const { data, error } = await adminClient
      .from("social_media_content")
      .insert({
        content_date: contentDate,
        topic: generated.topic,
        facebook_headline: generated.facebook_headline,
        facebook_content: generated.facebook_content,
        facebook_hashtags: generated.facebook_hashtags,
        facebook_image_description:
          generated.facebook_image_description,
        linkedin_headline: generated.linkedin_headline,
        linkedin_content: generated.linkedin_content,
        linkedin_hashtags: generated.linkedin_hashtags,
        linkedin_image_description:
          generated.linkedin_image_description,
        generation_source: "scheduled",
        status: "draft",
      })
      .select("*")
      .single();

    if (error) {
      // A second request may have inserted today's draft concurrently.
      if (error.code === "23505") {
        return NextResponse.json({
          success: true,
          skipped: true,
          message: "Today's scheduled content already exists.",
          contentDate,
        });
      }

      throw new Error(error.message);
    }

    return NextResponse.json({
      success: true,
      message: "Daily social media content generated and saved as a draft.",
      contentDate,
      content: data,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Scheduled social media generation failed.";

    console.error("Social media cron error:", message);

    return NextResponse.json(
      { error: "Scheduled social media generation failed." },
      { status: 500 }
    );
  }
}
