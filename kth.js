// kth.js
import fetch from "node-fetch";
import * as cheerio from "cheerio";
import fs from "fs";
import { createObjectCsvWriter } from "csv-writer";

const URL = "https://www.kth.se/directory/j/jh?l=en";

function cleanText(txt) {
  return txt ? txt.replace(/\s+/g, " ").trim() : "";
}

async function scrapeKTH() {
  console.log("Fetching KTH staff directory...");
  const resp = await fetch(URL);
  const html = await resp.text();
  const $ = cheerio.load(html);

  const results = [];

  $("#staff-table tr").each((i, el) => {
    const row = $(el);

    const lastName = cleanText(row.find("td.lastname a").text());
    const firstName = cleanText(row.find("td.firstname a").text());
    const name = `${firstName} ${lastName}`.trim();

    const profileUrl = row.find("td.lastname a").attr("href") || row.find("td.firstname a").attr("href");
    const position = cleanText(row.find("td.title").text());
    const email = cleanText(row.find("td.email a").text());
    const phone = cleanText(row.find("td.phone a").text());

    // Only keep professors, associate professors, researchers, research engineers
    if (/Professor|Researcher|Research Engineer/i.test(position)) {
      results.push({
        name,
        position,
        email,
        phone,
        profileUrl,
      });
    }
  });

  console.log(`Found ${results.length} matching staff.`);

  if (!fs.existsSync("profs")) fs.mkdirSync("profs");

  const csvWriter = createObjectCsvWriter({
    path: "profs/kth.csv",
    header: [
      { id: "name", title: "Name" },
      { id: "position", title: "Position" },
      { id: "email", title: "Email" },
      { id: "phone", title: "Phone" },
      { id: "profileUrl", title: "Profile URL" },
    ],
  });

  await csvWriter.writeRecords(results);
  console.log("✅ Saved to profs/kth.csv");
}

scrapeKTH();
