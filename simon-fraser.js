// scrape-faculty.js
const axios = require("axios");
const cheerio = require("cheerio");
const fs = require("fs");
const path = require("path");
const createCsvWriter = require("csv-writer").createObjectCsvWriter;

const BASE_URL = "https://www.sfu.ca";
const DIRECTORY_URL = `${BASE_URL}/fas/computing/people/faculty.html`;

async function scrapeFaculty() {
  try {
    // Fetch the main faculty directory page
    const { data } = await axios.get(DIRECTORY_URL);
    const $ = cheerio.load(data);

    // Find faculty list
    const facultyItems = $(
      "div.listclf3.parbase.section ul.sfu-list.clf-list.custom.faculty-directory.show-thumbnails li"
    );

    const facultyData = [];

    for (const el of facultyItems) {
      const item = $(el);

      // Extract name and profile URL
      const name = item.find("a.faculty-name").text().trim();
      let profilePath = item.find("a.faculty-name").attr("href");
      if (!profilePath) continue;

      const profileUrl = profilePath.startsWith("http")
        ? profilePath
        : BASE_URL + profilePath;

      console.log(`Fetching profile for: ${name} (${profileUrl})`);

      // Fetch faculty profile page
      try {
        const { data: profileHtml } = await axios.get(profileUrl);
        const $$ = cheerio.load(profileHtml);

        const container = $$("div.faculty-profile-container.show-image");

        // Extract profile details
        const profName = container.find("h1").text().trim();
        const email = container
          .find("a.faculty-profile-icon.email span")
          .text()
          .trim();

        // Extract "Areas of interest"
        let areasHtml = container
          .find("div.faculty-profile-container--additional-info p")
          .first()
          .html();

        let areas = "";
        if (areasHtml) {
          // Replace <br> with "; " for CSV-friendly formatting
          areas = areasHtml
            .replace(/<br\s*\/?>/gi, "; ")
            .replace(/\s+/g, " ")
            .trim();
        }

        facultyData.push({
          Name: profName || name,
          Email: email || "",
          AreasOfInterest: areas || "",
        });
        
      } catch (err) {
        console.error(`Failed to fetch profile page for ${name}:`, err.message);
      }
    }

    // Ensure output directory exists
    const outputDir = path.join(__dirname, "profs");
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    // Write results to CSV
    const csvWriter = createCsvWriter({
      path: path.join(outputDir, "simon-fraser.csv"),
      header: [
        { id: "Name", title: "Name" },
        { id: "Email", title: "Email" },
        { id: "AreasOfInterest", title: "Areas of Interest" },
      ],
    });

    await csvWriter.writeRecords(facultyData);
    console.log("✅ Faculty data saved to profs/simon-fraser.csv");

  } catch (err) {
    console.error("Error scraping faculty directory:", err.message);
  }
}

scrapeFaculty();
