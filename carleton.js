// carleton.js
const axios = require("axios");
const cheerio = require("cheerio");
const fs = require("fs");
const path = require("path");
const createCsvWriter = require("csv-writer").createObjectCsvWriter;

const BASE_URL = "https://carleton.ca";
const DIRECTORY_URL = `${BASE_URL}/scs/our-people/faculty/`;

async function scrapeCarletonFaculty() {
  try {
    // Fetch the main faculty directory page
    const { data } = await axios.get(DIRECTORY_URL);
    const $ = cheerio.load(data);

    // Select faculty cards
    const facultyCards = $("div.u-post-reload div.card.card--people-list");

    const facultyData = [];

    for (const el of facultyCards) {


      const card = $(el);

      const name = card.find("h3.card__heading").text().trim();
      const profileUrl = card.find("a.card__link").attr("href");

      if (!profileUrl) continue;

      console.log(`Fetching profile for: ${name} (${profileUrl})`);

      try {
        const { data: profileHtml } = await axios.get(profileUrl);
        const $$ = cheerio.load(profileHtml);

        const main = $$("main.content");

        const profName = main.find("h2.people__heading").text().trim();
        const position = main.find("p.people__subheading").text().trim();

        // Extract email
        const email = main
          .find("table.people__table td.people__table-info a[href^='mailto:']")
          .text()
          .trim();

        // Extract research interests
        let researchInterests = "";

        // Collect both "Research Interests" and "Specific Research Interests"
        main.find("h3").each((i, el) => {
          const heading = $$(el).text().trim().toLowerCase();
          if (
            heading.includes("research interests") ||
            heading.includes("specific research interests")
          ) {
            const next = $$(el).next("p").text().trim();
            if (next) {
              if (researchInterests) researchInterests += "; ";
              researchInterests += next.replace(/\s+/g, " ");
            }
          }
        });

        facultyData.push({
          Name: profName || name,
          Position: position || "",
          Email: email || "",
          ResearchInterests: researchInterests || "",
        });

      } catch (err) {
        console.error(`❌ Failed to fetch profile page for ${name}:`, err.message);
      }
    }

    // Ensure output directory exists
    const outputDir = path.join(__dirname, "profs");
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    // Write to CSV
    const csvWriter = createCsvWriter({
      path: path.join(outputDir, "carleton.csv"),
      header: [
        { id: "Name", title: "Name" },
        { id: "Position", title: "Position" },
        { id: "Email", title: "Email" },
        { id: "ResearchInterests", title: "Research Interests" },
      ],
    });

    await csvWriter.writeRecords(facultyData);
    console.log("✅ Faculty data saved to profs/carleton.csv");

  } catch (err) {
    console.error("Error scraping Carleton faculty directory:", err.message);
  }
}

scrapeCarletonFaculty();
