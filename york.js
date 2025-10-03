// york.js
const axios = require("axios");
const cheerio = require("cheerio");
const fs = require("fs");
const path = require("path");
const createCsvWriter = require("csv-writer").createObjectCsvWriter;

const BASE_URL = "https://www.cs.york.ac.uk/people/";

async function scrapeYorkFaculty() {
  try {
    // Fetch the main people directory page
    const { data } = await axios.get(BASE_URL);
    const $ = cheerio.load(data);

    const rows = $("#tabs > table > tbody > tr");
    const facultyData = [];

    for (const row of rows) {
      const r = $(row);

      // Skip header rows with only <th>
      if (r.find("th").length > 0) continue;

      const name = r.find("td.white a").text().trim();
      const position = r.find("td.white em").text().trim();
      const profilePath = r.find("td.white a").attr("href");

      if (!profilePath) continue;

      const profileUrl = new URL(profilePath, BASE_URL).href;
      console.log(`Fetching profile for: ${name} (${profileUrl})`);

      try {
        const { data: profileHtml } = await axios.get(profileUrl);
        const $$ = cheerio.load(profileHtml);

        const md = $$("#mdcolumn");
        const rh = $$("#rhcolumn");

        // Extract name and position from h1
        const h1Text = md.find("h1").text().trim().replace(/\s+/g, " ");
        let profName = name;
        let profPosition = position;
        if (h1Text) {
          // h1 has "Name <br> Position"
          const parts = h1Text.split("\n").map((s) => s.trim());
          if (parts.length >= 2) {
            profName = parts[0];
            profPosition = parts[1];
          }
        }

        // Extract research interests
        let researchInterests = [];
        md.find("h3").each((i, el) => {
          const heading = $$(el).text().trim().toLowerCase();
          if (heading.includes("interest")) {
            // Collect following <ul><li>
            $$(el).nextAll("ul").each((j, ul) => {
              const items = [];
              $$(ul)
                .find("li")
                .each((k, li) => {
                  items.push($$(li).text().trim());
                });
              if (items.length > 0) {
                researchInterests.push(...items);
              } else {
                // stop if next section starts
                return false;
              }
            });
          }
        });

        // Extract email, phone, office
        const email = rh.find("strong:contains('E-mail')").next("a").attr("href")
          ? rh.find("strong:contains('E-mail')").next("a").attr("href")
          : "";
        const phone = rh.find("p:contains('Phone')").text().replace("Phone:", "").trim();
        const office = rh.html().match(/Office:<\/strong>\s*([^<]+)/)
          ? rh.html().match(/Office:<\/strong>\s*([^<]+)/)[1].trim()
          : "";

        facultyData.push({
          Name: profName,
          Position: profPosition,
          Email: email.startsWith("mailto:") ? email.replace("mailto:", "") : "",
          Phone: phone,
          Office: office,
          ResearchInterests: researchInterests.join("; "),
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
      path: path.join(outputDir, "york.csv"),
      header: [
        { id: "Name", title: "Name" },
        { id: "Position", title: "Position" },
        { id: "Email", title: "Email" },
        { id: "Phone", title: "Phone" },
        { id: "Office", title: "Office" },
        { id: "ResearchInterests", title: "Research Interests" },
      ],
    });

    await csvWriter.writeRecords(facultyData);
    console.log("✅ Faculty data saved to profs/york.csv");
  } catch (err) {
    console.error("Error scraping York faculty directory:", err.message);
  }
}

scrapeYorkFaculty();
