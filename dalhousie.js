// dalhousie.js
const cheerio = require("cheerio");
const fs = require("fs");
const createCsvWriter = require("csv-writer").createObjectCsvWriter;

const BASE_URL = "https://www.dal.ca";
const START_URL = `${BASE_URL}/faculty/computerscience/faculty-staff.html`;

async function scrapeDalhousie() {
  console.log("Fetching Dalhousie faculty staff page...");
  const response = await fetch(START_URL); // native fetch
  const html = await response.text();
  const $ = cheerio.load(html);

  const professorsHeading = $("h2")
    .filter((i, el) => $(el).text().trim() === "Professors")
    .first();

  const professorsTable = professorsHeading.next("table");
  if (!professorsTable.length) {
    console.error("Could not find Professors table!");
    return;
  }

  const rows = professorsTable.find("tbody tr");
  let professors = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows.eq(i);
    const cols = row.find("td");
    if (!cols.length) continue;

    const nameLink = cols.eq(0).find("a").last();
    const name = nameLink.text().trim();
    const profileUrl = BASE_URL + nameLink.attr("href");

    console.log(`Processing: ${name} -> ${profileUrl}`);

    try {
      const profDetails = await scrapeProfessor(profileUrl);
      professors.push(profDetails);
    } catch (err) {
      console.error(`Failed for ${name}:`, err.message);
    }
  }

  if (!fs.existsSync("profs")) {
    fs.mkdirSync("profs");
  }

  const csvWriter = createCsvWriter({
    path: "profs/dalhousie.csv",
    header: [
      { id: "name", title: "Name" },
      { id: "title", title: "Title" },
      { id: "email", title: "Email" },
      { id: "research", title: "Research Topics" },
    ],
  });

  await csvWriter.writeRecords(professors);
  console.log("Saved to profs/dalhousie.csv");
}

async function scrapeProfessor(url) {
  const response = await fetch(url);
  const html = await response.text();
  const $ = cheerio.load(html);

  const container = $(".facultyProfileContainer");

  const name = container.find("h1.pageTitle").text().replace(/\s+/g, " ").trim();
  const title = container.find("h2[itemprop='jobTitle']").text().trim();
  const email = container.find("a.facultyProfileEmail span[itemprop='email']").text().trim();

  let researchTopics = [];
  container.find("b:contains('Research Topics:')").nextAll("ul").each((i, ul) => {
    $(ul).find("li").each((j, li) => {
      let topic = $(li).text().trim();
      if (topic) researchTopics.push(topic);
    });
  });

  return { name, title, email, research: researchTopics.join("; ") };
}

scrapeDalhousie();
