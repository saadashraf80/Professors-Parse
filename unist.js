// --- Imports ---
const axios = require("axios");
const cheerio = require("cheerio");
const { createObjectCsvWriter } = require("csv-writer");

// --- Config ---
const BASE_URL = "https://cse.unist.ac.kr/eng/faculty";

// --- Helper: Sleep (for politeness) ---
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- Scraper ---
async function scrapeFaculty() {
  console.log("Fetching faculty page...");
  const { data } = await axios.get(BASE_URL, {
    headers: { "User-Agent": "Mozilla/5.0" },
  });

  const $ = cheerio.load(data);
  const results = [];

  $("article.category-faculty").each((_, el) => {
    const name = $(el).find("h4.post_title_label").text().trim();

    const email = $(el).find("li.ico_email a[href^='mailto']").attr("href");
    const emailClean = email ? email.replace("mailto://", "").replace("mailto:", "").trim() : "";

    const lab = $(el).find("li.ico_lab span:contains('Lab')").next("a").text().trim() || "";

    const research = $(el)
      .find("ul.bt li.ico_field p")
      .text()
      .replace(/\s*\n\s*/g, "; ")
      .trim();

    results.push({ name, email: emailClean, lab, research });
  });

  return results;
}

// --- Main Runner ---
(async () => {
  try {
    const faculty = await scrapeFaculty();
    console.log(`✅ Found ${faculty.length} professors`);

    const csvWriter = createObjectCsvWriter({
      path: "unist_faculty.csv",
      header: [
        { id: "name", title: "Name" },
        { id: "email", title: "Email" },
        { id: "lab", title: "Lab" },
        { id: "research", title: "Research Interests" },
      ],
    });

    await csvWriter.writeRecords(faculty);
    console.log("🎉 Saved to unist_faculty.csv");
  } catch (err) {
    console.error("❌ Error:", err.message);
  }
})();
