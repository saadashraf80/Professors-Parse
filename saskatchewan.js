// saskatchewan.js
import fetch from "node-fetch";
import * as cheerio from "cheerio";
import fs from "fs";
import { createObjectCsvWriter } from "csv-writer";

const START_URL = "https://www.cs.usask.ca/people/faculty.php";

async function scrapeSaskatchewan() {
  console.log("Fetching Saskatchewan faculty page...");
  const response = await fetch(START_URL);
  const html = await response.text();
  const $ = cheerio.load(html);

  const professors = [];

  // Each professor card
  $(".container-fluid.mb-5 .row.py-4").each((i, el) => {
    const profileUrl = $(el).find("h2 a").attr("href");
    if (!profileUrl) return;

    const name = $(el).find("h2 a").text().trim();
    const role = $(el).find("span.h3").text().trim();
    const email = $(el).find("a[href^='mailto:']").text().trim();

    professors.push({
      name,
      role,
      email,
      profileUrl,
    });
  });

  console.log(`Found ${professors.length} professors.`);

  const enriched = [];
  for (let prof of professors) {
    try {
      const details = await scrapeProfessor(prof.profileUrl);
      enriched.push({ ...prof, ...details });
      console.log(`✓ ${prof.name}`);
    } catch (err) {
      console.error(`Failed ${prof.name}:`, err.message);
      enriched.push(prof);
    }
  }

  if (!fs.existsSync("profs")) fs.mkdirSync("profs");

  const csvWriter = createObjectCsvWriter({
    path: "profs/saskatchewan.csv",
    header: [
      { id: "name", title: "Name" },
      { id: "role", title: "Position" },
      { id: "email", title: "Email" },
      { id: "research", title: "Research Interests" },
    ],
  });

  await csvWriter.writeRecords(enriched);
  console.log("✅ Saved to profs/saskatchewan.csv");
}

async function scrapeProfessor(url) {
  const response = await fetch(url);
  const html = await response.text();
  const $ = cheerio.load(html);

  const name = $("section[role='banner'] h1 span.fw-bold").text().trim();
  const role = $("section[role='banner'] small").text().replace(/\s+/g, " ").trim();
  const email = $("section[role='banner'] a[href^='mailto:']").text().trim();

  const research = [];
  $("#ResearchInterests ul li").each((i, el) => {
    const text = $(el).text().trim();
    if (text) research.push(text);
  });

  return {
    name,
    role,
    email,
    research: research.join("; "),
  };
}

scrapeSaskatchewan();
