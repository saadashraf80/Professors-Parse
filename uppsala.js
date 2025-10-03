// uu_scraper.js
import fetch from "node-fetch";
import * as cheerio from "cheerio";
import fs from "fs";
import { createObjectCsvWriter } from "csv-writer";

const BASE = "https://www.uu.se";
const START = `${BASE}/en/contact-and-organisation/organisation?query=X61%3A1`;

function cleanText(txt) {
  return txt ? txt.replace(/\s+/g, " ").trim() : "";
}

async function scrapeUU() {
  console.log("Fetching Uppsala contact page...");
  const resp = await fetch(START);
  const html = await resp.text();
  const $ = cheerio.load(html);

  const results = [];

  $(".search-result-hit-container").each((i, el) => {
    const container = $(el);
    const titleEl = container.find(".search-result-hit-title a");
    const name = cleanText(titleEl.text());
    const link = titleEl.attr("href");

    // Collect all list items
    const lis = container
      .find(".search-result-hit-text-container ul li")
      .toArray()
      .map((li) => cleanText($(li).text()));

    // Extract email
    const emailEl = container.find(".search-result-hit-text-container ul li a.email");
    const email = emailEl.text().trim();

    // Extract position (first li that is not email)
    let position = "";
    for (let liText of lis) {
      if (liText && !liText.includes("@") && !liText.toLowerCase().includes("mailto")) {
        position = liText;
        break;
      }
    }

    // Only professors
    if (/Professor/i.test(position)) {
      results.push({
        name,
        position,
        email,
        link: link ? (link.startsWith("http") ? link : BASE + link) : "",
      });
    }
  });

  console.log(`Found ${results.length} professors.`);

  // Save to CSV
  if (!fs.existsSync("profs")) fs.mkdirSync("profs");

  const csvWriter = createObjectCsvWriter({
    path: "profs/uppsala.csv", 
    header: [
      { id: "name", title: "Name" },
      { id: "position", title: "Position" },
      { id: "email", title: "Email" },
      { id: "link", title: "ProfileLink" },
    ],
  });

  await csvWriter.writeRecords(results);
  console.log("✅ Saved to profs/uppsala.csv");

  return results;
}

scrapeUU();
