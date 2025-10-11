const axios = require("axios");
const cheerio = require("cheerio");
const { createObjectCsvWriter } = require("csv-writer");

// --- Config ---
const BASE_URL = "https://cse.snu.ac.kr/en/people/faculty";
const RETRY_LIMIT = 3;
const RETRY_DELAY = 2000;

// --- Helper: Delay ---
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- Helper: Safe request with retry ---
async function safeGet(url, attempt = 1) {
  try {
    const { data } = await axios.get(url, {
      timeout: 10000,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        Accept: "text/html,application/xhtml+xml",
      },
    });
    return data;
  } catch (err) {
    if (attempt < RETRY_LIMIT) {
      console.warn(`⚠️ Request failed (${err.code}). Retrying ${attempt}/${RETRY_LIMIT}...`);
      await sleep(RETRY_DELAY);
      return safeGet(url, attempt + 1);
    } else {
      console.error(`❌ Failed after ${RETRY_LIMIT} retries: ${url}`);
      return null;
    }
  }
}

// --- Step 1: Collect professor profile links ---
async function getProfessorLinks() {
  const data = await safeGet(BASE_URL);
  if (!data) return [];

  const $ = cheerio.load(data);
  const links = [];

  $("article.group.flex.w-fit.flex-row.gap-5.text-md.sm\\:w-36.sm\\:flex-col.sm\\:gap-3 a[href^='/en/people/faculty/']").each((_, el) => {
    const href = $(el).attr("href");
    if (href && href.includes("/en/people/faculty/")) {
      links.push("https://cse.snu.ac.kr" + href);
    }
  });

  return [...new Set(links)];
}

// --- Step 2: Scrape each professor page ---
async function scrapeProfessor(url) {
  const data = await safeGet(url);
  if (!data) return null;

  const $ = cheerio.load(data);

  // ✅ Fixed name selector (no Tailwind weirdness)
  const name = $("main h3 div.flex.flex-row.items-end p")
    .first()
    .text()
    .trim();

  const email = $("div.relative.mb-10 a[href^='mailto:']").text().trim();
  const lab = $("div.relative.mb-10 a[href*='/en/research/labs/']").text().trim();

  const research = $("article:has(h3:contains('Research Areas')) ul li p")
    .map((_, el) => $(el).text().trim())
    .get()
    .join("; ");

  return { name, email, research, lab };
}

// --- Step 3: Run everything ---
(async () => {
  console.log("Fetching main faculty page...");
  const profLinks = await getProfessorLinks();
  console.log(`Found ${profLinks.length} professor links.`);

  const results = [];

  for (const link of profLinks) {
    console.log("Scraping:", link);
    const prof = await scrapeProfessor(link);
    if (prof) results.push(prof);
    await sleep(1000); // polite delay to avoid being blocked
  }

  const csvWriter = createObjectCsvWriter({
    path: "snu_cse_faculty.csv",
    header: [
      { id: "name", title: "Name" },
      { id: "email", title: "Email" },
      { id: "research", title: "Research Interests" },
      { id: "lab", title: "Lab" },
    ],
  });

  await csvWriter.writeRecords(results);
  console.log(`✅ Done! Saved ${results.length} professors to snu_cse_faculty.csv`);
})();
