import puppeteer from "puppeteer";
import fs from "fs";
import path from "path";

const START_URL = "https://www.uregina.ca/science/computer-science/directory/filter-faculty.html";
const OUTPUT_FILE = path.join("profs", "uregina.csv");

function clean(text) {
  return text ? text.replace(/\s+/g, " ").trim() : "";
}

async function scrapeProfessorPage(browser, url) {
  const page = await browser.newPage();
  await page.goto(url, { waitUntil: "networkidle2" });

  const data = await page.evaluate(() => {
    const clean = (t) => (t ? t.replace(/\s+/g, " ").trim() : "");

    const positions = Array.from(document.querySelectorAll(".tw-text-lg.tw-text-gray-700.tw-font-medium"))
      .map((el) => clean(el.textContent))
      .join(" | ");

    const email = document.querySelector("a[href^='mailto:']")?.textContent.trim() || "";

    let research = [];
    document.querySelectorAll("h3").forEach((h3) => {
      const txt = clean(h3.textContent).toLowerCase();
      if (txt.includes("research")) {
        const p = h3.nextElementSibling;
        if (p) research.push(clean(p.textContent));
      }
    });

    const name = document.querySelector("h2, h1")?.textContent.trim() || "";
    return { name, positions, email, research: research.join(" | "), profile: window.location.href };
  });

  await page.close();
  return data;
}

async function scrapeDirectory() {
  const browser = await puppeteer.launch({
  headless: true,
  timeout: 60000
  });

  const page = await browser.newPage();
  await page.goto(START_URL, { waitUntil: "networkidle2" });

  const profLinks = await page.$$eval("#dirItems .dirItem h2 a", (els) =>
    els.map((a) => a.href)
  );

  console.log(`Found ${profLinks.length} professors.`);

  const results = [];
  for (const link of profLinks) {
    console.log(`Scraping: ${link}`);
    try {
      const prof = await scrapeProfessorPage(browser, link);
      results.push(prof);
    } catch (err) {
      console.error(`Error scraping ${link}:`, err.message);
    }
  }

  await browser.close();
  return results;
}

async function saveCSV(data) {
  const headers = ["Name", "Positions", "Email", "Research", "ProfileURL"];
  const rows = [headers.join(",")];

  for (const d of data) {
    const row = [
      `"${d.name}"`,
      `"${d.positions}"`,
      `"${d.email}"`,
      `"${d.research}"`,
      `"${d.profile}"`,
    ];
    rows.push(row.join(","));
  }

  fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });
  fs.writeFileSync(OUTPUT_FILE, rows.join("\n"), "utf8");
  console.log(`Saved ${data.length} professors to ${OUTPUT_FILE}`);
}

(async () => {
  try {
    const data = await scrapeDirectory();
    await saveCSV(data);
  } catch (err) {
    console.error("Fatal error:", err);
  }
})();
