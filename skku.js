const axios = require("axios");
const cheerio = require("cheerio");
const { createObjectCsvWriter } = require("csv-writer");

const urls = [
  "https://sw.skku.edu/eng_sw/faculty.do",
  "https://professor.skku.edu/researcher_eng/professorList.do?mode=list&jojikCode1=3178&categoryId=U&srProfessorType="
];

async function fetchHTML(url) {
  try {
    const { data } = await axios.get(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      timeout: 15000,
    });
    return data;
  } catch (err) {
    console.error(`❌ Error fetching ${url}:`, err.message);
    return null;
  }
}

function parseFaculty(html) {
  const $ = cheerio.load(html);
  const professors = [];

  $("div.faculty-info-box").each((_, el) => {
    const name = $(el)
      .find("dd ul li:nth-of-type(2) > span")
      .first()
      .text()
      .trim();

    const email =
      $(el).find("li.mail a").attr("href")?.replace("mailto:", "").trim() || "";

    // Clean up research text: remove line breaks and multiple spaces
    let research = $(el)
      .find("dd p")
      .last()
      .text()
      .replace(/\[Research Interest\]/i, "")
      .replace(/\s*\n\s*/g, "; ") // <-- replace newlines with commas
      .replace(/\s{2,}/g, " ") // <-- collapse multiple spaces
      .trim();

    const lab = $(el).find("div.lab-div span").last().text().trim();

    if (name && email) {
      professors.push({ name, email, research, lab });
    }
  });

  return professors;
}



function removeDuplicates(professors) {
  const unique = new Map();
  for (const prof of professors) {
    const key = prof.email || prof.name.toLowerCase();
    if (!unique.has(key)) {
      unique.set(key, prof);
    }
  }
  return Array.from(unique.values());
}

(async () => {
  let allProfs = [];

  for (const url of urls) {
    console.log(`🌐 Scraping: ${url}`);
    const html = await fetchHTML(url);
    if (html) {
      const profs = parseFaculty(html);
      console.log(`✅ Found ${profs.length} professors`);
      allProfs = allProfs.concat(profs);
    }
  }

  const uniqueProfs = removeDuplicates(allProfs);
  console.log(`🎯 Total unique professors: ${uniqueProfs.length}`);

  const csvWriter = createObjectCsvWriter({
    path: "skku_professors.csv",
    header: [
      { id: "name", title: "Name" },
      { id: "email", title: "Email" },
      { id: "research", title: "Research Interests" },
      { id: "lab", title: "Lab" },
    ],
  });

  await csvWriter.writeRecords(uniqueProfs);
  console.log("📁 CSV file created: skku_professors.csv");
})();
