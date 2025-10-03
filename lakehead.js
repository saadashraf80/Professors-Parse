// lakehead.js
import fetch from "node-fetch";
import * as cheerio from "cheerio";
import fs from "fs";
import { createObjectCsvWriter } from "csv-writer";

const START_URL = "https://www.lakeheadu.ca/programs/departments/computer-science/faculty-staff";

async function scrapeLakehead() {
  console.log("Fetching Lakehead CS faculty page...");
  const response = await fetch(START_URL);
  const html = await response.text();
  const $ = cheerio.load(html);

  const professors = [];

  $(".staff-listing").each((i, el) => {
    const firstName = $(el).find("h2").first().text().trim();
    const lastName = $(el).find("h2").eq(1).text().trim();
    const name = `${firstName} ${lastName}`.trim();

    const role = $(el).find("h3").text().trim();
    const email = $(el).find("p:contains('Email')").text().replace("Email:", "").trim();

    if (name && email) {
      professors.push({ name, role, email });
    }
  });

  console.log(`Found ${professors.length} faculty/staff.`);

  if (!fs.existsSync("profs")) fs.mkdirSync("profs");

  const csvWriter = createObjectCsvWriter({
    path: "profs/lakehead.csv",
    header: [
      { id: "name", title: "Name" },
      { id: "role", title: "Role" },
      { id: "email", title: "Email" },
    ],
  });

  await csvWriter.writeRecords(professors);
  console.log("✅ Saved to profs/lakehead.csv");
}

scrapeLakehead();
