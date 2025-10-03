const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");
const { Parser } = require("json2csv");

const BASE_URL = "https://www.chalmers.se";
const START_URL = `${BASE_URL}/en/departments/cse/our-research/computing-science/`;
const OUTPUT_FILE = path.join(__dirname, "profs", "chalmers.csv");

async function scrape() {
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto(START_URL, { waitUntil: "networkidle2" });

  // Step 1: Extract people info from dynamically rendered page
  const people = await page.evaluate(() => {
    const nodes = document.querySelectorAll("#main-content a.p-4.flex.bg-white");
    return Array.from(nodes).map(el => {
      const name = el.querySelector("strong")?.innerText.trim() || "";
      const role = el.querySelector("ul li span")?.innerText.trim() || "";
      const href = el.getAttribute("href");
      const link = href.startsWith("http") ? href : "https://www.chalmers.se" + href;
      return { name, role, link };
    });
  });

  // Step 2: Visit profile pages to fetch emails for professors/researchers
  for (let person of people) {
    if (/professor|researcher/i.test(person.role)) {
      try {
        await page.goto(person.link, { waitUntil: "networkidle2" });

        const email = await page.evaluate(() => {
          const a = document.querySelector("a.flex.items-center.font-normal.underline.text-west-coast");
          return a && a.href.startsWith("mailto:") ? a.href.replace("mailto:", "") : "";
        });

        person.email = email;
      } catch (err) {
        console.error("Error fetching profile for", person.name, err.message);
        person.email = "";
      }
    } else {
      person.email = "";
    }
  }

  await browser.close();

  // Step 3: Save as CSV
  const fields = ["name", "role", "email", "link"];
  const parser = new Parser({ fields });
  const csv = parser.parse(people);

  fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });
  fs.writeFileSync(OUTPUT_FILE, csv, "utf8");

  console.log(`✅ Data saved to ${OUTPUT_FILE}`);
}

scrape();
