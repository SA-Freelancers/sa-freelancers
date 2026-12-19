import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Freelance Hub SA - South African prospect discovery
 * Provider: Exa | Storage: Supabase
 *
 * Search results are unverified prospects. Review the original source and
 * verify the organisation and business contact before any outreach.
 */

export const ACQUISITION_CATEGORIES = [
  {
    key: "web_development",
    label: "Web development",
    queries: [
      'South Africa business company needs website redesign website development website maintenance looking for external web developer project brief -jobs -careers -vacancy -agency -portfolio -tender -RFQ -RFP -procurement',
      'South Africa organisation business seeking freelance website developer website redesign contractor for a commercial project -employment -recruitment -web design agency -tender -RFQ -RFP -procurement',
    ],
  },
  {
    key: "graphic_design",
    label: "Graphic design",
    queries: [
      'South Africa business needs graphic design branding logo design marketing materials freelance designer project brief -jobs -careers -vacancy -agency -portfolio -tender -RFQ -RFP -procurement',
      'South Africa business seeking freelance graphic designer for branding logo or marketing design project -employment -recruitment -design agency -tender -RFQ -RFP -procurement',
    ],
  },
  {
    key: "digital_marketing",
    label: "Digital marketing",
    queries: [
      'South Africa business needs digital marketing SEO social media management marketing campaign freelance support project brief -jobs -careers -vacancy -agency -portfolio -tender -RFQ -RFP -procurement',
      'South Africa business seeking freelance digital marketing specialist SEO or social media manager for commercial project -employment -recruitment -marketing agency -tender -RFQ -RFP -procurement',
    ],
  },
  {
    key: "writing",
    label: "Writing and content",
    queries: [
      'South Africa business needs website content copywriting blog writing editing content creation freelance writer project brief -jobs -careers -vacancy -agency -portfolio -tender -RFQ -RFP -procurement',
      'South Africa business seeking freelance copywriter content writer or editor for commercial project -employment -recruitment -tender -RFQ -RFP -procurement',
    ],
  },
  {
    key: "mechanical_cad",
    label: "Mechanical CAD and draughting",
    queries: [
      'South Africa manufacturer production engineering company expanding production needs overflow mechanical CAD draughting SolidWorks 2D 3D engineering production fabrication assembly drawings external draughtsman contractor -jobs -careers -vacancy -CAD services -tender -RFQ -RFP -procurement',
      'South Africa manufacturing mining forging fabrication machinery company seeking outsourced freelance mechanical draughtsman CAD contractor for production drawings machine components reverse engineering or design documentation -employment -recruitment -draughting services -tender -RFQ -RFP -procurement',
    ],
  },
  {
    key: "virtual_assistance",
    label: "Virtual assistance",
    queries: [
      'South Africa small business needs virtual assistant administrative support office administration outsourced admin freelance support -jobs -careers -vacancy -agency -tender -RFQ -RFP -procurement',
      'South Africa business seeking freelance virtual assistant for ongoing administration scheduling data entry or office support -employment -recruitment -VA services -tender -RFQ -RFP -procurement',
    ],
  },
] as const;

type AcquisitionCategory = (typeof ACQUISITION_CATEGORIES)[number];
type ExaResult = {
  title?: string;
  url?: string;
  text?: string;
  highlights?: string[];
  score?: number;
  publishedDate?: string;
};
type ExaResponse = { results?: ExaResult[]; requestId?: string };
type Candidate = {
  category: AcquisitionCategory;
  item: ExaResult;
  url: string;
  summary: string;
  host: string;
  stream: "business" | "tender";
  closingDate?: string | null;
};

type SearchBatch = {
  category: AcquisitionCategory;
  query: string;
  stream: "business" | "tender";
  results: ExaResult[];
};

export type DiscoveryResult = {
  searchRunId: string;
  provider: "exa";
  searchesCompleted: number;
  resultsReviewed: number;
  qualifiedSignals: number;
  leadsSaved: number;
  duplicatesSkipped: number;
  rejectedResults: number;
  errors: string[];
  rejectionBreakdown: {
    missingOrInvalid: number;
    excludedDomain: number;
    recruitmentUrl: number;
    lowScore: number;
    noBuyerIntent: number;
    noSouthAfricanEvidence: number;
    outdated: number;
    tenderNotOfficialSource: number;
    tenderInBusinessSearch: number;
    tenderNoServiceMatch: number;
    tenderNoTenderReference: number;
    tenderClosed: number;
  };
  tenderSearchesCompleted: number;
  tenderResultsReviewed: number;
  tenderQualifiedSignals: number;
  tenderLeadsSaved: number;
  rejectedSamples: Array<{
    title: string;
    url: string;
    reason: string;
    score: number | null;
    category: string;
    query: string;
    stream: "business" | "tender";
  }>;
};

// These exclusions prevent the discovery process from treating job listings,
// recruitment aggregators, or freelancer marketplaces as prospective clients.
const EXCLUDED_HOSTS = [
  "linkedin.com", "facebook.com", "instagram.com", "threads.com", "threads.net",
  "x.com", "twitter.com", "tiktok.com",
  "indeed.com", "indeed.co.za", "careerjet.co.za", "glassdoor.com",
  "glassdoor.co.za", "jobleads.com", "dailyremote.com", "truelancer.com",
  "freelancer.com", "upwork.com", "bayt.com", "za.jooble.org", "jooble.org",
  "cadcrowd.com", "peopleperhour.com", "guru.com", "fiverr.com",
  "bebee.com", "jobrapido.com", "simplyhired.com", "jobwebkenya.com",
  "careerjunction.co.za", "pnet.co.za", "careers24.com", "za.indeed.com",
  "adzuna.co.za", "myjobmag.co.za", "jobmail.co.za", "jobisjob.co.za",
  "grabjobs.co", "jooble.co.za", "talent.com", "ziprecruiter.com",
  "monster.com", "workable.com", "greenhouse.io", "lever.co",
  // Exa organisation pages are enrichment profiles, not original business sources.
  "exa.ai",
];

const SOUTH_AFRICA_SIGNAL =
  /\b(south africa|south african|johannesburg|pretoria|cape town|durban|boksburg|centurion|midrand|sandton|stellenbosch|bloemfontein|gqeberha|port elizabeth|east london|polokwane|nelspruit|mbombela|rustenburg|emalahleni|randburg|roodepoort|kempton park|alberton|gauteng|western cape|eastern cape|kwazulu[- ]natal|free state|limpopo|mpumalanga|north west|northern cape)\b/i;

// A result must express a buyer action, not merely mention a service category.
// Qualified results are still unverified and require manual review before outreach.
const SERVICE_PATTERNS = [
  /\b(web development|website|web design|website redesign|web developer|website developer)\b/i,
  /\b(graphic design|graphic designer|logo design|branding|brand identity)\b/i,
  /\b(digital marketing|marketing support|social media management|SEO services|social media marketing)\b/i,
  /\b(content writing|copywriting|copywriter|website content|blog writing)\b/i,
  /\b(CAD drafting|CAD draughting|mechanical draughting|mechanical drawings|SolidWorks|3D modelling|draughtsman)\b/i,
  /\b(virtual assistant|administrative support|admin support|outsourced admin|remote admin support)\b/i,
];

const TENDER_SERVICE_PATTERNS: Record<string, RegExp> = {
  web_development: /\b(website|web development|web design|website design|website redesign|web portal)\b/i,
  graphic_design: /\b(graphic design|branding|logo|brand identity|design layout|design services)\b/i,
  digital_marketing: /\b(digital marketing|marketing|social media|SEO|advertising|communications campaign)\b/i,
  writing: /\b(copywriting|content writing|writing|editing|proofreading|translation|publication|content development)\b/i,
  mechanical_cad: /\b(CAD|draughting|drafting|mechanical drawings|engineering drawings|SolidWorks|3D modelling|design drawings)\b/i,
  virtual_assistance: /\b(administrative support|secretarial|virtual assistant|data capturing|office support|administration services)\b/i,
};

function findTenderCategory(text: string): AcquisitionCategory | null {
  return ACQUISITION_CATEGORIES.find((category) =>
    TENDER_SERVICE_PATTERNS[category.key]?.test(text)
  ) ?? null;
}

const TENDER_INTENT_PATTERN = /\b(tender|RFQ|RFP|request for quotation|request for proposal|invitation to bid|bid number|quotation number|procurement)\b/i;
const TENDER_REFERENCE_PATTERNS = [
  // Examples: BID NUMBER: LTA002-26/27
  //           REQUEST FOR TENDER [RFT] No: NRA 2026/0784
  /\b(?:request\s+for\s+tender(?:\s*\[RFT\])?|RFT|tender|bid)\s*(?:no\.?|number|#)\s*[:#-]?\s*([A-Z][A-Z0-9]*\s+\d{2,}[/-][A-Z0-9][A-Z0-9/-]*|[A-Z0-9][A-Z0-9./-]{2,})/i,

  // Examples: RFQ 123/2026, RFP: ABC-2026-001
  /\b(?:RFQ|RFP|RFI)\s*(?:no\.?|number|#)?\s*[:#-]?\s*([A-Z0-9][A-Z0-9./-]{2,})/i,

  // Examples: Reference: SCM/2026/027
  /\b(?:reference\s*(?:no\.?|number)?|ref\.?)\s*[:#-]?\s*([A-Z0-9][A-Z0-9./-]{2,})/i,

  // Examples: Quotation No: ABC-2026-001
  /\bquotation\s*(?:no\.?|number)\s*[:#-]?\s*([A-Z0-9][A-Z0-9./-]{2,})/i,
];

export function extractTenderReference(text: string): string | null {
  for (const pattern of TENDER_REFERENCE_PATTERNS) {
    const match = text.match(pattern);

    if (match?.[1]) {
      // Normalise punctuation and spacing so different URL/document
      // representations of the same reference can be compared.
      return match[1].replace(/[^A-Z0-9]/gi, "").toUpperCase();
    }
  }

  return null;
}

export function hasTenderReference(text: string): boolean {
  return extractTenderReference(text) !== null;
}
const OFFICIAL_TENDER_HOST = "etenders.gov.za";

// High-confidence buyer signals. Generic "request a quote" is deliberately
// excluded because it is usually a supplier's sales call-to-action.
const BUYER_ACTION_PATTERNS = [
  /\b(request for quotation|request for proposal|request for information|RFQ|RFP|RFI|invitation to (?:bid|tender)|tender notice|terms of reference|scope of work|call for proposals|call for quotations|procurement notice|bid invitation)\b/i,
  /\b(we are seeking|we seek|we are looking for|we need|we require|seeking|looking for|need|needs|require|requires|wanted|in search of)\b.{0,140}\b(website|web development|web design|graphic design|logo|branding|digital marketing|social media|SEO|copywriting|content writing|content creation|CAD|draughting|drafting|SolidWorks|mechanical drawings|virtual assistant|administrative support|admin support|developer|designer|writer|draughtsman|drafter|assistant|supplier|service provider|consultant|freelancer|contractor)\b/i,
  /\b(looking to appoint|seeking to appoint|intends? to appoint|appointment of|engage an? external|commission an? external|outsource(?:d|ing)?|contract(?:ing)? an? external)\b.{0,140}\b(provider|supplier|consultant|freelancer|contractor|agency|developer|designer|writer|draughtsman|drafter)\b/i,
  /\b(can anyone recommend|recommendations for|recommend a)\b.{0,120}\b(developer|designer|draughtsman|drafter|copywriter|virtual assistant|marketing specialist|freelancer|CAD|website|graphic design)\b/i,
  /\b(supplier enquiry|service provider wanted|requesting proposals|invitation for suppliers|panel of service providers|appointment of service providers)\b/i,
];

const REJECT_PATTERNS = [
  // Recruitment and employment content.
  /\b(freelance jobs|jobs for freelancers|find freelance work|remote jobs|job vacancies|job listings|career opportunities|job alert|job description|salary|submit your CV|upload your resume|apply now|apply today)\b/i,
  /\b(we are hiring employees|graduate programme|internship programme|vacancy announcement|employment opportunity|full[- ]time position|permanent position|job seekers|for job seekers)\b/i,
  // Freelancer/service-provider self-promotion rather than a buyer request.
  /\b(available for freelance work|available for hire|i offer freelance|my freelance services|our freelance services|freelancer portfolio|hire me|book my services|looking for clients|seeking clients|we offer|our services include|services we provide|view our portfolio|our portfolio|work with us|contact us for a quote)\b/i,
  // Editorial, educational and directory content are not purchase signals.
  /\b(how to become a freelancer|best freelance websites|top freelance platforms|freelance tips|freelancing guide|business ideas|marketing plan template|discount codes)\b/i,
  /\b(ultimate guide|complete guide|beginner'?s guide|step[- ]by[- ]step guide|tips and tricks|what is (?:web|graphic|digital|content)|everything you need to know|insights?[:| -]|industry insights|website design trends|marketing trends|explained)\b/i,
  /\b(jobweb|jobrapido|simplyhired|careerjunction|careers24|indeed|glassdoor|careerjet|dailyremote)\b/i,
];

const EDITORIAL_TITLE_PATTERN =
  /\b(guide|guides|insights|blog|blogs|tips|tutorial|tutorials|resources|news|trends|explained|what is)\b/i;

const PROVIDER_TITLE_PATTERN =
  /\b(services?|solutions?|portfolio|our work|case studies|about us|contact us|pricing|packages|agency|hire us|book a consultation|view our work)\b/i;const PROVIDER_PROJECT_TITLE_PATTERN =
  /\b(?:seeking|looking for|accepting)\s+(?:new\s+)?(?:website|web development|web design|graphic design|digital marketing|CAD|draughting|drafting|copywriting|content writing)\s+projects?\b/i;
// Provider-oriented page copy and sales calls-to-action are not buyer evidence.
const PROVIDER_COPY_PATTERN =
  /\b(we offer|we provide|we deliver|our services|our solutions|our team|our portfolio|view our work|book a (?:call|consultation)|schedule a (?:call|consultation)|get a quote|request a quote|contact us for|trusted (?:digital|web|design|marketing) agency|helping businesses grow|clients choose us|serving clients across)\b/i;

// Identify organisation profiles and descriptions that advertise the
// organisation as a provider of the very services being searched for.
// A clear buyer-focused title can still override this signal for a genuine
// procurement or outsourcing request.
const PROVIDER_PROFILE_PATTERN =
  /\b(?:design|draughting|drafting|engineering|web design|graphic design|digital marketing)\s+(?:company|agency|studio|consultancy|firm)\b|\boutsourced\s+(?:mechanical\s+|electrical\s+|electronic\s+|mechatronic\s+)?(?:draughtsman|draughting|drafting|CAD|design)\s+services\b|\b(?:provides?|offers?)\s+(?:outsourced\s+)?(?:draughtsman|draughting|drafting|CAD|mechanical design)\s+services\b/i;

const STRONG_BUYER_TITLE_PATTERN =
  /\b(RFQ|RFP|RFI|tender|request for quotation|request for proposal|invitation to bid|invitation to tender|call for proposals|supplier enquiry|service provider wanted|seeking proposals|looking to appoint|appointment of service providers|scope of work|terms of reference)\b/i;// Require an explicit buyer signal. Generic mentions of a service in an
// article, agency landing page or provider profile are not sufficient.
export function hasBuyerIntent(category: AcquisitionCategory, title: string, summary: string): boolean {
  const cleanTitle = title.trim();
  const text = `${cleanTitle} ${summary}`;

  if (REJECT_PATTERNS.some((pattern) => pattern.test(text))) return false;
  if (EDITORIAL_TITLE_PATTERN.test(cleanTitle)) return false;

  const titleHasStrongBuyerSignal = STRONG_BUYER_TITLE_PATTERN.test(cleanTitle);
  const hasBuyerAction = BUYER_ACTION_PATTERNS.some((pattern) => pattern.test(text));

  // Do not let a service-provider title or sales-oriented page qualify because
  // its highlights happen to contain buyer-like phrases.
  if (PROVIDER_PROJECT_TITLE_PATTERN.test(cleanTitle)) return false;

if (PROVIDER_TITLE_PATTERN.test(cleanTitle) && !titleHasStrongBuyerSignal) return false;
if (PROVIDER_COPY_PATTERN.test(summary) && !titleHasStrongBuyerSignal) return false;
if (PROVIDER_PROFILE_PATTERN.test(summary) && !titleHasStrongBuyerSignal) return false;

  const categoryIndex = ACQUISITION_CATEGORIES.findIndex((item) => item.key === category.key);
  const categoryServicePattern = SERVICE_PATTERNS[categoryIndex];
  if (!categoryServicePattern || !categoryServicePattern.test(text)) return false;

  // Require an explicit buyer/procurement action, not merely a service mention.
  return hasBuyerAction;
}

function isExcludedHost(value: string): boolean {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return EXCLUDED_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`));
  } catch {
    return false;
  }
}

function safeHttpUrl(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const host = url.hostname.toLowerCase();
    if (EXCLUDED_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`))) {
      return null;
    }
    url.hash = "";
    // Remove common tracking parameters to improve duplicate detection.
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_.+|fbclid|gclid|mc_cid|mc_eid)$/i.test(key)) url.searchParams.delete(key);
    }
    return url.toString();
  } catch {
    return null;
  }
}

function sourceHost(value: string): string {
  try {
    return new URL(value).hostname.replace(/^www\./i, "");
  } catch {
    return "Public web search";
  }
}

function isRecruitmentUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return /\/(jobs?|careers?|vacancies|job-search|jobpreview|employment|recruitment)(\/|$)/i.test(url.pathname);
  } catch {
    return true;
  }
}

function cleanTitle(value: string): string {
  return value
    .replace(/\s*[|ΓÇôΓÇö-]\s*(jobs?|careers?|vacancies|indeed|careerjet|remote jobs).*$/i, "")
    .trim()
    .slice(0, 180) || "Potential business enquiry ΓÇö verify organisation";
}

function hasSouthAfricanEvidence(title: string, summary: string, host: string): boolean {
  return SOUTH_AFRICA_SIGNAL.test(`${title} ${summary}`) || host.endsWith(".co.za");
}

function isRecentResult(publishedDate?: string): boolean {
  if (!publishedDate) return true; // Keep undated results for manual verification.
  const parsed = new Date(publishedDate);
  if (Number.isNaN(parsed.getTime())) return true;
  const ageInDays = (Date.now() - parsed.getTime()) / (1000 * 60 * 60 * 24);
  return ageInDays >= -1 && ageInDays <= 32;
}

function isOfficialTenderSource(value: string): boolean {
  try {
    const host = new URL(value).hostname.toLowerCase().replace(/^www\./i, "");

    // Accept the National Treasury portal, South African government domains,
    // and the verified SANParks corporate procurement site. Other domains
    // must be reviewed before being added to this allowlist.
    return (
      host === OFFICIAL_TENDER_HOST ||
      host.endsWith(`.${OFFICIAL_TENDER_HOST}`) ||
      host === "gov.za" ||
      host.endsWith(".gov.za") ||
      host === "sanparks.org" ||
      host.endsWith(".sanparks.org")
    );
  } catch {
    return false;
  }
}

function getSourceDocumentContext(value: string): string {
  try {
    const url = new URL(value);
    const filename = url.searchParams.get("downloadedFileName") || "";
    return `${url.pathname} ${filename}`.replace(/[+_]/g, " ");
  } catch {
    return "";
  }
}

function extractTenderClosingDate(text: string): string | null {
  const match = text.match(/\b(?:closing|submission|deadline|due)\s*(?:date)?\s*[:∩╝Ü-]?\s*(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4})/i);
  if (!match) return null;
  const parts = match[1].split(/[\/.-]/).map(Number);
  if (parts.length !== 3) return null;
  let [day, month, year] = parts;
  if (year < 100) year += 2000;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

function isTenderClosed(closingDate: string | null): boolean {
  if (!closingDate) return false;
  return closingDate < new Date().toISOString().slice(0, 10);
}

async function searchExa(
  query: string,
  apiKey: string,
  options: { includeDomains?: string[] } = {}
): Promise<ExaResult[]> {
  const response = await fetch("https://api.exa.ai/search", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
    },
    body: JSON.stringify({
      query,
      type: "auto",
      numResults: 8,
      ...(options.includeDomains ? { includeDomains: options.includeDomains } : {}),
      excludeDomains: EXCLUDED_HOSTS,
      contents: {
        highlights: { maxCharacters: 1800, query },
      },
    }),
    signal: AbortSignal.timeout(45000),
  });

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    throw new Error(`Exa returned ${response.status}${detail ? ` ΓÇö ${detail}` : ""}`);
  }

  const payload = (await response.json()) as ExaResponse;
  return Array.isArray(payload.results) ? payload.results : [];
}

/** Main South African prospect discovery function. */
export async function discoverSouthAfricanProspects(
  admin: SupabaseClient
): Promise<DiscoveryResult> {
  const apiKey = process.env.EXA_API_KEY;
  if (!apiKey) throw new Error("EXA_API_KEY is not configured on the server.");

  const tenderQuery =
    "South Africa government eTender open tender RFQ request for quotation procurement website development graphic design digital marketing content writing mechanical CAD draughting administrative support";

  const terms = [
    ...ACQUISITION_CATEGORIES.map((category) =>
      `business:${category.key}: ${category.queries.map((query) => `(${query})`).join(" OR ")}`
    ),
    `tender: ${tenderQuery}`,
  ];

  const { data: run, error: runError } = await admin
    .from("prospect_search_runs")
    .insert({
      provider: "exa",
      search_scope: "South Africa",
      search_terms: terms,
      status: "running",
      started_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (runError || !run) {
    throw new Error(`Could not create search history record: ${runError?.message || "Unknown database error"}`);
  }

  const result: DiscoveryResult = {
    searchRunId: run.id,
    provider: "exa",
    searchesCompleted: 0,
    resultsReviewed: 0,
    qualifiedSignals: 0,
    leadsSaved: 0,
    duplicatesSkipped: 0,
    rejectedResults: 0,
    errors: [],
    rejectionBreakdown: {
      missingOrInvalid: 0,
      excludedDomain: 0,
      recruitmentUrl: 0,
      lowScore: 0,
      noBuyerIntent: 0,
      noSouthAfricanEvidence: 0,
      outdated: 0,
      tenderNotOfficialSource: 0,
      tenderInBusinessSearch: 0,
      tenderNoServiceMatch: 0,
      tenderNoTenderReference: 0,
      tenderClosed: 0,
    },
    tenderSearchesCompleted: 0,
    tenderResultsReviewed: 0,
    tenderQualifiedSignals: 0,
    tenderLeadsSaved: 0,
    rejectedSamples: [],
  };

  try {
    // Budget-conscious Exa discovery: six category searches plus one
    // official eTender search. Requests are sequential and stop on quota errors.
    const businessJobs = ACQUISITION_CATEGORIES.map((category) => async (): Promise<SearchBatch> => {
      const query = category.queries.map((term) => `(${term})`).join(" OR ");
      return {
        category,
        query,
        stream: "business",
        results: await searchExa(query, apiKey),
      };
    });
    const tenderJobs = [async (): Promise<SearchBatch> => ({
      category: ACQUISITION_CATEGORIES[0],
      query: tenderQuery,
      stream: "tender",
      results: await searchExa(tenderQuery, apiKey, { includeDomains: [OFFICIAL_TENDER_HOST] }),
    })];

    // Run searches sequentially. If Exa reports an exhausted allowance,
    // stop immediately instead of firing the remaining requests and flooding
    // the dashboard with repeated quota errors.
    const batches: SearchBatch[] = [];
    const jobs = [...businessJobs, ...tenderJobs];
    for (const job of jobs) {
      try {
        batches.push(await job());
      } catch (error) {
        const message = error instanceof Error ? error.message : "A discovery search failed.";
        result.errors.push(message);
        if (/Exa returned (402|429)\b|usage limit|out of credits|spending budget/i.test(message)) {
          break;
        }
      }
    }

    result.searchesCompleted = batches.filter((batch) => batch.stream === "business").length;
    result.tenderSearchesCompleted = batches.filter((batch) => batch.stream === "tender").length;
    if (batches.length === 0) {
      throw new Error(result.errors[0] || "All discovery searches failed.");
    }

    const candidates: Candidate[] = [];
    for (const batch of batches) {
      result.resultsReviewed += batch.results.length;
      if (batch.stream === "tender") result.tenderResultsReviewed += batch.results.length;

      for (const item of batch.results) {
        const rawUrl = item.url || "";
        const title = (item.title || "").trim();
        const summary = (item.highlights ?? []).join(" ").replace(/\s+/g, " ").trim().slice(0, 1800)
          || (item.text || "").replace(/\s+/g, " ").trim().slice(0, 1800);
        const sourceDocumentContext = getSourceDocumentContext(rawUrl);
        const combinedText = `${title} ${summary} ${sourceDocumentContext}`;
        let rejectionReason: keyof DiscoveryResult["rejectionBreakdown"] | null = null;
        let closingDate: string | null = null;
        let candidateStream: "business" | "tender" = batch.stream;

        if (!title || !summary || !safeHttpUrl(rawUrl)) {
          rejectionReason = "missingOrInvalid";
        } else if (isExcludedHost(rawUrl)) {
          rejectionReason = "excludedDomain";
        }

        const url = rejectionReason ? null : safeHttpUrl(rawUrl);
        if (batch.stream === "business") {
          if (!rejectionReason && url && isRecruitmentUrl(url)) rejectionReason = "recruitmentUrl";

          // Business searches are exclusively for commercial/private buyer
          // prospects. Any tender, RFQ, RFP or procurement result is excluded
          // here, even when hosted on an official issuer website. Tender
          // opportunities are sourced only by the dedicated official tender
          // search below.
          if (!rejectionReason && TENDER_INTENT_PATTERN.test(combinedText)) {
            rejectionReason = "tenderInBusinessSearch";
          }
        }

        if (candidateStream === "business") {
          if (!rejectionReason && !hasBuyerIntent(batch.category, title, summary)) rejectionReason = "noBuyerIntent";
          const host = url ? sourceHost(url) : "";
          if (!rejectionReason && url && !hasSouthAfricanEvidence(title, summary, host)) rejectionReason = "noSouthAfricanEvidence";
          if (!rejectionReason && !isRecentResult(item.publishedDate)) rejectionReason = "outdated";
        } else {
          if (!rejectionReason && (!url || !isOfficialTenderSource(url))) rejectionReason = "tenderNotOfficialSource";
          const matchedTenderCategory = findTenderCategory(combinedText);
          if (!rejectionReason && !matchedTenderCategory) rejectionReason = "tenderNoServiceMatch";
          if (!rejectionReason && !TENDER_INTENT_PATTERN.test(combinedText)) rejectionReason = "tenderNoTenderReference";
          // The original URL may be an official PDF download whose visible
          // title is only a section heading. Filename context is included above.
          closingDate = extractTenderClosingDate(combinedText);
          if (!rejectionReason && isTenderClosed(closingDate)) rejectionReason = "tenderClosed";
          if (batch.stream === "business") result.tenderResultsReviewed += 1;
        }

        const host = url ? sourceHost(url) : "";
        if (rejectionReason) {
          result.rejectedResults += 1;
          result.rejectionBreakdown[rejectionReason] += 1;
          if (result.rejectedSamples.length < 25) {
            result.rejectedSamples.push({
              title: title || "(untitled result)",
              url: rawUrl,
              reason: rejectionReason,
              score: typeof item.score === "number" ? item.score : null,
              category: batch.category.key,
              query: batch.query,
              stream: batch.stream,
            });
          }
          continue;
        }

        candidates.push({
          category: candidateStream === "tender" ? (findTenderCategory(combinedText) ?? batch.category) : batch.category,
          item,
          url: url!,
          summary,
          host,
          stream: candidateStream,
          closingDate,
        });
      }
    }

    // Keep one candidate per canonical source URL.
    const uniqueByUrl = new Map<string, Candidate>();
    for (const candidate of candidates) {
      if (!uniqueByUrl.has(candidate.url)) uniqueByUrl.set(candidate.url, candidate);
    }
    const uniqueCandidates = [...uniqueByUrl.values()];

    // Business prospects are the primary acquisition stream. Within that
    // stream, give mechanical CAD and draughting additional attention because
    // it is a specialist marketplace category, while keeping all six
    // categories active. Exa relevance remains the next ranking signal.
    // This changes ordering only; it does not relax qualification rules,
    // increase the Exa request budget, or discard other qualified categories.
    uniqueCandidates.sort((a, b) => {
      const streamPriority = (a.stream === "business" ? 0 : 1) -
        (b.stream === "business" ? 0 : 1);
      if (streamPriority !== 0) return streamPriority;

      if (a.stream === "business" && b.stream === "business") {
        const categoryPriority = (a.category.key === "mechanical_cad" ? 0 : 1) -
          (b.category.key === "mechanical_cad" ? 0 : 1);
        if (categoryPriority !== 0) return categoryPriority;
      }

      return (b.item.score ?? -1) - (a.item.score ?? -1);
    });

    result.qualifiedSignals = uniqueCandidates.filter((candidate) => candidate.stream === "business").length;
    result.tenderQualifiedSignals = uniqueCandidates.filter((candidate) => candidate.stream === "tender").length;
const urls = uniqueCandidates.map((candidate) => candidate.url);

// ------------------------------------------------------
// EXISTING SOURCE URL DEDUPLICATION
// ------------------------------------------------------

const existingUrls = new Set<string>();

for (let offset = 0; offset < urls.length; offset += 50) {
  const slice = urls.slice(offset, offset + 50);

  if (!slice.length) continue;

  const { data, error } = await admin
    .from("prospect_leads")
    .select("source_url")
    .in("source_url", slice);

  if (error) {
    throw new Error(`Could not check existing leads: ${error.message}`);
  }

  for (const row of data || []) {
    if (row.source_url) {
      existingUrls.add(row.source_url);
    }
  }
}

// ------------------------------------------------------
// EXISTING TENDER REFERENCE DEDUPLICATION
// ------------------------------------------------------

const existingTenderKeys = new Set<string>();

const tenderPageSize = 1000;
let tenderOffset = 0;

while (true) {
  const { data, error } = await admin
    .from("prospect_leads")
    .select("company_name, service_needed, lead_summary, notes")
    .ilike("service_needed", "Tender / RFQ%")
    .range(tenderOffset, tenderOffset + tenderPageSize - 1);

  if (error) {
    throw new Error(
      `Could not check existing tender references: ${error.message}`
    );
  }

  const rows = data || [];

  for (const row of rows) {
    const reference =
      extractTenderReference(row.company_name || "") ??
      extractTenderReference(row.lead_summary || "") ??
      extractTenderReference(row.notes || "");

    if (!reference || !row.service_needed) continue;

    const serviceLabel = row.service_needed
      .replace(/^Tender\s*\/\s*RFQ\s*[-—–ΓÇö]+\s*/i, "")
      .trim()
      .toLowerCase();

    if (!serviceLabel) continue;

    existingTenderKeys.add(`${reference}|${serviceLabel}`);
  }

  if (rows.length < tenderPageSize) break;

  tenderOffset += tenderPageSize;
}

// ------------------------------------------------------
// IN-RUN AND DATABASE DUPLICATE FILTERING
// ------------------------------------------------------

const seenTenderKeys = new Set(existingTenderKeys);

const filteredCandidates = uniqueCandidates.filter((candidate) => {
  // Preserve existing exact URL duplicate protection.
  if (existingUrls.has(candidate.url)) {
    return false;
  }

  // Business prospects continue using the existing URL logic.
  if (candidate.stream !== "tender") {
    return true;
  }

  const reference =
    extractTenderReference(candidate.item.title || "") ??
    extractTenderReference(candidate.summary);

  // If no reference can be extracted, retain the candidate for
  // manual review rather than risk discarding a valid opportunity.
  if (!reference) {
    return true;
  }

  const key = `${reference}|${candidate.category.label.trim().toLowerCase()}`;

  // Skip a matching reference and category, including duplicates
  // discovered earlier in this same run.
  if (seenTenderKeys.has(key)) {
    return false;
  }

  seenTenderKeys.add(key);

  return true;
});
    const inserts = filteredCandidates
      .map((candidate) => ({
        company_name: cleanTitle(candidate.item.title || ""),
        contact_name: null,
        contact_email: null,
        website_url: null,
        source_url: candidate.url,
        source_platform: candidate.host,
        service_needed: candidate.stream === "tender"
          ? `Tender / RFQ ΓÇö ${candidate.category.label}`
          : candidate.category.label,
        location: "South Africa ΓÇö verify from original source",
        country: "South Africa",
        lead_summary: candidate.stream === "tender"
          ? `${candidate.summary}\n\n` +
            "Tender discovery assessment: Found on an accepted official government or issuing-organisation source and matched the service category. " +
            "This is an unverified opportunity. Read the original tender documents and confirm the closing date, scope, eligibility, supplier registration and whether an individual freelancer or registered business may apply."
          : `${candidate.summary}\n\n` +
            "Discovery assessment: This public search result matched buyer-intent and South African location screening rules. " +
            "The organisation, hiring authority, project status and business contact details have NOT been independently verified. " +
            "Manually review the original source before outreach.",
        notes:
          `Provider: Exa. Stream: ${candidate.stream}. Category: ${candidate.category.key}. Source: ${candidate.host}. ` +
          `Exa relevance score: ${typeof candidate.item.score === "number" ? candidate.item.score.toFixed(3) : "not supplied"}. ` +
          (candidate.stream === "tender"
            ? `Tender closing date detected: ${candidate.closingDate || "not detected ΓÇö verify in official documents"}. ` +
              "Tender reference, CSD status, CIPC/company requirements, mandatory documents, briefing session and freelancer eligibility must be manually verified. "
            : `Published date: ${candidate.item.publishedDate || "not supplied ΓÇö verify manually"}. `) +
          "Status: Unverified candidate. Manual approval required.",
        status: "new",
        discovered_at: new Date().toISOString(),
      }));

    result.duplicatesSkipped = uniqueCandidates.length - inserts.length;

    if (inserts.length > 0) {
      const { data, error } = await admin
        .from("prospect_leads")
        .insert(inserts)
        .select("id");
      if (error) throw new Error(`Could not save discovered prospects: ${error.message}`);
      result.leadsSaved = data?.length || 0;
      result.tenderLeadsSaved = inserts.filter((row) => row.service_needed.startsWith("Tender / RFQ ΓÇö")).length;
    }

    const finalStatus = result.errors.length ? "partial" : "completed";
    const { error: updateError } = await admin
      .from("prospect_search_runs")
      .update({
        status: finalStatus,
        leads_found: result.qualifiedSignals + result.tenderQualifiedSignals,
        leads_saved: result.leadsSaved,
        searches_completed: result.searchesCompleted + result.tenderSearchesCompleted,
        results_reviewed: result.resultsReviewed,
        completed_at: new Date().toISOString(),
        error_message: [
          result.errors.length ? result.errors.join("; ") : null,
          `Screening: qualified=${result.qualifiedSignals + result.tenderQualifiedSignals}; saved=${result.leadsSaved}; duplicates=${result.duplicatesSkipped}; rejected=${result.rejectedResults}; reasons=${Object.entries(result.rejectionBreakdown).filter(([, count]) => count > 0).map(([reason, count]) => `${reason}:${count}`).join(",") || "none"}`,
        ].filter(Boolean).join(" | ").slice(0, 1500),
      })
      .eq("id", run.id);

    if (updateError) {
      throw new Error(`Search completed but history could not be updated: ${updateError.message}`);
    }

    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown discovery error";
    await admin
      .from("prospect_search_runs")
      .update({
        status: "failed",
        searches_completed: result.searchesCompleted + result.tenderSearchesCompleted,
        results_reviewed: result.resultsReviewed,
        leads_found: result.qualifiedSignals + result.tenderQualifiedSignals,
        leads_saved: result.leadsSaved,
        error_message: message.slice(0, 1500),
        completed_at: new Date().toISOString(),
      })
      .eq("id", run.id);
    throw error;
  }
}
