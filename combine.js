const fs = require("fs");
const path = require("path");
const csv = require("csv-parser");
const { parse } = require("json2csv");

const folderPath = path.join(__dirname, "profs");
const outputFile = path.join(folderPath, "final.csv");

async function processCSVs() {
  const files = fs.readdirSync(folderPath).filter(f => f.endsWith(".csv") && f !== "final.csv");

  let results = [];

  for (const file of files) {
    const filePath = path.join(folderPath, file);
    const rows = await readCSV(filePath);

    rows.forEach(row => {
      if (row.email && row.email.trim() !== "") {
        console.log(`pushing --> ${row.name} with email ${row.email} and research interests ${row.research}`)
        results.push({
          name: row.name || "",
          email: row.email || "",
          research: row.research || ""
        });
      }
    });
  }

  if (results.length > 0) {
    const csvData = parse(results, { fields: ["name", "email", "research"] });
    fs.writeFileSync(outputFile, csvData, "utf8");
    console.log(`✅ Combined CSV written to ${outputFile} with ${results.length} entries.`);
  } else {
    console.log("⚠️ No valid data found (no emails).");
  }
}

function readCSV(filePath) {
  return new Promise((resolve, reject) => {
    const results = [];
    fs.createReadStream(filePath)
      .pipe(csv())
      .on("data", data => results.push(data))
      .on("end", () => resolve(results))
      .on("error", err => reject(err));
  });
}

processCSVs().catch(err => console.error(err));
