const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const fastcsv = require('fast-csv');

const folder = path.join(__dirname, 'profs');
const outputFile = path.join(folder, 'k-final.csv');

const files = [
  'gist.csv',
  'jbnu.csv',
  'knu.csv',
  'skku.csv',
  'snu.csv',
  'unist.csv',
  'yonsei.csv',
];

async function mergeCSVs() {
  let allRows = [];
  let headers = null;

  for (const file of files) {
    const filePath = path.join(folder, file);
    console.log(`Reading: ${filePath}`);

    const rows = await new Promise((resolve, reject) => {
      const results = [];
      fs.createReadStream(filePath)
        .pipe(csv())
        .on('headers', (h) => {
          if (!headers) headers = h; // only keep the first file’s headers
        })
        .on('data', (data) => results.push(data))
        .on('end', () => resolve(results))
        .on('error', (err) => reject(err));
    });

    allRows = allRows.concat(rows);
  }

  console.log(`Merging ${allRows.length} total records...`);

  const ws = fs.createWriteStream(outputFile);
  fastcsv
    .write(allRows, { headers: true })
    .pipe(ws)
    .on('finish', () => console.log(`✅ Merged CSV written to ${outputFile}`));
}

mergeCSVs().catch(console.error);
