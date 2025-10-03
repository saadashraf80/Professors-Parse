// memorial.js
import fetch from "node-fetch";
import * as cheerio from "cheerio";
import fs from "fs";
import { createObjectCsvWriter } from "csv-writer";

const START_URL = "https://www.mun.ca/computerscience/our-people/";

async function scrapeMemorial() {
  console.log("Fetching Memorial CS faculty page...");
  const response = await fetch(START_URL);
  const html = await response.text();
  const $ = cheerio.load(html);

  const professors = [];

  // Select table rows inside #faculty
  const rows = $("#faculty tr").toArray();

  for (let i = 1; i < rows.length; i++) {
    const $row = $(rows[i]);

    // Stop when we hit "Academic Staff Members in Co-operative Education"
    const colspanText = $row.find("td[colspan]").text().trim();
    if (colspanText.includes("Academic Staff Members in Co-operative Education")) break;

    const tds = $row.find("td");

    if (tds.length >= 5) {
      const name = $(tds[0]).text().replace(/\u00a0/g, " ").trim();
      const position = $(tds[1]).text().replace(/\u00a0/g, " ").trim();
      const emailUser = $(tds[3]).text().trim();
      const email = emailUser ? `${emailUser}@mun.ca` : "";
      const phone = $(tds[4]).text().trim();

      if (name) {
        professors.push({ name, position, email, phone });
      }
    }
  }

  console.log(`Found ${professors.length} professors.`);

  if (!fs.existsSync("profs")) fs.mkdirSync("profs");

  const csvWriter = createObjectCsvWriter({
    path: "profs/memorial.csv",
    header: [
      { id: "name", title: "Name" },
      { id: "position", title: "Position" },
      { id: "email", title: "Email" },
      { id: "phone", title: "Phone" },
    ],
  });

  await csvWriter.writeRecords(professors);
  console.log("✅ Saved to profs/memorial.csv");
}

scrapeMemorial();
