import axios from "axios";
import * as cheerio from "cheerio";
import { createObjectCsvWriter } from "csv-writer";
import fs from "fs";

const BASE_URL = "https://eecs.gist.ac.kr/m31.php?cate=001001";
const ROOT_URL = "https://eecs.gist.ac.kr/m31_view.php?cate=001001&idx=";

async function getProfessorLinks() {
  const { data } = await axios.get(BASE_URL);
  const $ = cheerio.load(data);

  const links = [];
  $("#contents div.page.m31 div div.list ul li a.con").each((_, el) => {
    const href = $(el).attr("href");
    if (href && href.includes("idx=")) {
      const fullLink = "https://eecs.gist.ac.kr/" + href.replace("./", "");
      links.push(fullLink);
    }
  });

  return links;
}

async function scrapeProfessor(url) {
  try {
    const { data } = await axios.get(url);
    const $ = cheerio.load(data);

    const infoDiv = $("div.info").first();

    const name = infoDiv.find("div.name > div").first().clone().children().remove().end().text().trim();
    const lab = infoDiv.find("div.name p").text().trim();
    const email = infoDiv.find("div.contact div.email").text().trim();

    const research = infoDiv.find("div.numbering ul li")
      .map((_, li) => $(li).text().trim())
      .get()
      .join("; ");

    return { name, email, research, lab };
  } catch (err) {
    console.error("Failed to scrape:", url, err.message);
    return null;
  }
}

async function main() {
  console.log("Fetching professor links...");
  const links = await getProfessorLinks();
  console.log(`Found ${links.length} professors.`);

  const results = [];
  for (const link of links) {
    console.log("Scraping:", link);
    const prof = await scrapeProfessor(link);
    if (prof) results.push(prof);
  }

  const csvWriter = createObjectCsvWriter({
    path: "gist-123.csv",
    header: [
      { id: "name", title: "Name" },
      { id: "email", title: "Email" },
      { id: "research", title: "Research Interests" },
      { id: "lab", title: "Lab" },
    ],
  });

  await csvWriter.writeRecords(results);
  console.log(`✅ Done! Saved ${results.length} records to gist-123.csv`);
}

main();
