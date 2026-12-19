import test from "node:test";
import assert from "node:assert/strict";

// @ts-ignore Suppress TS5097: Node.js test runner uses the TypeScript source file.
import { ACQUISITION_CATEGORIES, extractTenderReference, hasBuyerIntent, hasTenderReference } from "../app/lib/acquisition/discovery.ts";

// Infer the category type directly from the production categories.
type AcquisitionCategory = (typeof ACQUISITION_CATEGORIES)[number];

// Find and validate an acquisition category.
const category = (key: string): AcquisitionCategory => {
  const result = ACQUISITION_CATEGORIES.find(
    (item: AcquisitionCategory) => item.key === key
  );

  assert.ok(result, `Missing acquisition category: ${key}`);
  return result;
};

// ======================================================
// BUSINESS PROSPECT SCREENING TESTS
// ======================================================

const screeningCases = [
  {
    name: "Accept a manufacturer seeking a SolidWorks draughtsman",
    key: "mechanical_cad",
    title: "South African manufacturer seeking a SolidWorks draughtsman",
    summary:
      "We are seeking an external draughtsman for mechanical drawings and production support.",
    expected: true,
  },
  {
    name: "Accept a company needing website development",
    key: "web_development",
    title: "Website development needed for a South African business",
    summary:
      "We need an external web developer to build a new website for our business.",
    expected: true,
  },
  {
    name: "Accept a business requesting graphic design",
    key: "graphic_design",
    title: "Graphic design required for a company project",
    summary:
      "Our company requires graphic design and branding support for marketing materials.",
    expected: true,
  },
  {
    name: "Reject a graphic design agency advertising its services",
    key: "graphic_design",
    title: "Graphic Design Agency – Our Services",
    summary:
      "We offer graphic design, branding and logo design services. Contact us for a quote.",
    expected: false,
  },
  {
    name: "Reject a freelancer promoting their services",
    key: "mechanical_cad",
    title: "Mechanical CAD draughtsman available for hire",
    summary:
      "I offer freelance SolidWorks and mechanical draughting services. Hire me.",
    expected: false,
  },
  {
    name: "Reject a recruitment listing",
    key: "mechanical_cad",
    title: "Freelance CAD Draughtsman Job Vacancy",
    summary:
      "We are hiring. Apply now and submit your CV for this freelance position.",
    expected: false,
  },
  {
    name: "Reject an ordinary supplier marketing page",
    key: "web_development",
    title: "Seeking New Website Projects",
    summary:
      "We build websites, provide web development and offer free consultations.",
    expected: false,
  },
  {
    name: "Reject an unrelated service category",
    key: "graphic_design",
    title: "Company seeking a mechanical draughtsman",
    summary:
      "We need a SolidWorks draughtsman for mechanical drawings.",
    expected: false,
  },
  {
    name: "Accept a business seeking digital marketing support",
    key: "digital_marketing",
    title: "Digital marketing support required for a South African business",
    summary:
      "We need a digital marketing specialist to manage social media and SEO for our company.",
    expected: true,
  },
  {
    name: "Accept a company seeking a freelance copywriter",
    key: "writing",
    title: "Copywriter needed for a business website",
    summary:
      "We require a freelance copywriter to prepare website content and copywriting.",
    expected: true,
  },
  {
    name: "Accept a small business seeking administrative assistance",
    key: "virtual_assistance",
    title: "Virtual assistant required for business administration",
    summary:
      "We need a virtual assistant to provide administrative support and scheduling.",
    expected: true,
  },
];

for (const item of screeningCases) {
  test(item.name, () => {
    const result = hasBuyerIntent(
      category(item.key),
      item.title,
      item.summary
    );

    assert.equal(result, item.expected);
  });
}

// ======================================================
// TENDER REFERENCE VALIDATION TESTS
// ======================================================

const tenderReferenceCases = [
  {
    name: "Recognise an RFQ reference",
    text: "RFQ 123/2026",
    expected: true,
  },
  {
    name: "Recognise a bid number",
    text: "BID NUMBER: 001/2026",
    expected: true,
  },
  {
    name: "Recognise a tender number",
    text: "Tender No. 05/2026",
    expected: true,
  },
  {
    name: "Recognise an SCM reference",
    text: "Reference: SCM/2026/027",
    expected: true,
  },
  {
    name: "Recognise an RFP reference",
    text: "RFP: ABC-2026-001",
    expected: true,
  },
  {
    name: "Recognise an LTA tender reference",
    text: "BID NUMBER: LTA002-26/27",
    expected: true,
  },
  {
    name: "Recognise an NRA request for tender reference",
    text: "REQUEST FOR TENDER [RFT] No: NRA 2026/0784",
    expected: true,
  },
  {
    name: "Reject a tender notice without a reference",
    text: "Open tender for website development and graphic design services.",
    expected: false,
  },
  {
    name: "Reject generic procurement wording",
    text: "The department is conducting procurement for administrative services.",
    expected: false,
  },
];

for (const item of tenderReferenceCases) {
  test(item.name, () => {
    assert.equal(
      hasTenderReference(item.text),
      item.expected,
      `Unexpected tender-reference result for: ${item.text}`
    );
  });
}

// ======================================================
// TENDER REFERENCE EXTRACTION AND NORMALISATION TESTS
// ======================================================

const tenderExtractionCases = [
  {
    name: "Extract and normalise the LTA tender reference",
    text: "BID NUMBER: LTA002-26/27",
    expected: "LTA0022627",
  },
  {
    name: "Extract the NRA reference from a request for tender title",
    text: "REQUEST FOR TENDER [RFT] No: NRA 2026/0784",
    expected: "NRA20260784",
  },
  {
    name: "Extract and normalise an RFQ reference",
    text: "RFQ 123/2026",
    expected: "1232026",
  },
  {
    name: "Extract and normalise an SCM reference",
    text: "Reference: SCM/2026/027",
    expected: "SCM2026027",
  },
  {
    name: "Extract and normalise an RFP reference",
    text: "RFP: ABC-2026-001",
    expected: "ABC2026001",
  },
];

for (const item of tenderExtractionCases) {
  test(item.name, () => {
    assert.equal(
      extractTenderReference(item.text),
      item.expected,
      `Unexpected extracted reference for: ${item.text}`
    );
  });
}

test("Return null when no tender reference exists", () => {
  assert.equal(
    extractTenderReference(
      "Open tender for website development and graphic design services."
    ),
    null
  );
});
