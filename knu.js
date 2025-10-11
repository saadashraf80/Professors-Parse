const axios = require("axios");
const cheerio = require("cheerio");
const { createObjectCsvWriter } = require("csv-writer");

const BASE_URL = "https://cse.knu.ac.kr/bbs/board.php?bo_table=eng2_1";
const DOMAIN = "https://cse.knu.ac.kr";
const RETRY_LIMIT = 3;
const RETRY_DELAY = 2000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function safeGet(url, attempt = 1) {
  try {
    const { data } = await axios.get(url, {
      timeout: 10000,
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" },
    });
    return data;
  } catch (err) {
    if (attempt < RETRY_LIMIT) {
      console.warn(`⚠️ ${err.code} - retry ${attempt}/${RETRY_LIMIT}`);
      await sleep(RETRY_DELAY);
      return safeGet(url, attempt + 1);
    } else {
      console.error(`❌ Failed: ${url}`);
      return null;
    }
  }
}

// Step 1 — get all professor profile URLs
async function getProfessorLinks() {
  const html = await safeGet(BASE_URL);
  if (!html) return [];

  const $ = cheerio.load(html);
  const links = [];

  $("#dr li").each((_, el) => {
    const name = $(el).find("h3").text().trim();
    const href = $(el).find("a").attr("href");

    if (href && !name.includes("(Adjunct)")) {
      const fullUrl = href.startsWith("http") ? href : DOMAIN + href.replace(/&amp;/g, "&");
      links.push(fullUrl);
    }
  });

  return [...new Set(links)];
}

// Step 2 — scrape individual professor pages
async function scrapeProfessor(url) {
  const html = await safeGet(url);
  if (!html) return null;

  const $ = cheerio.load(html);
  const info = {};

  info.lab = $("div.in_txt > span").text().trim();
  info.name = $("div.in_txt > h1").clone().children().remove().end().text().trim(); // remove <small>
  info.email = $("div.in_info dl:has(dt:contains('E-MAIL')) dd a").text().trim();

  const research = [];
  $("div.prof_box.prof_list:has(h4:contains('Major Research')) ul li").each((_, el) => {
    research.push($(el).text().trim());
  });
  info.research = research.join("; ");

  return info;
}

// Step 3 — orchestrate everything
(async () => {
  console.log("Fetching main KNU faculty page...");
  const profLinks = await getProfessorLinks();
  console.log(`Found ${profLinks.length} professor profiles.`);

  const results = [];
  for (const link of profLinks) {
    console.log("Scraping:", link);
    const prof = await scrapeProfessor(link);
    if (prof) results.push(prof);
    await sleep(800); // polite delay
  }

  const csvWriter = createObjectCsvWriter({
    path: "knu_professors.csv",
    header: [
      { id: "name", title: "Name" },
      { id: "email", title: "Email" },
      { id: "lab", title: "Lab" },
      { id: "research", title: "Major Research" },
    ],
  });

  await csvWriter.writeRecords(results);
  console.log(`✅ Done! Saved ${results.length} professors to knu_professors.csv`);
})();
