// This script scrapes Concordia's CS & SE faculty page
// It extracts relevant details (name, position, email, research areas, profile link)
// and saves them into a CSV file located at profs/concordia.csv

const fs = require('fs');
const path = require('path');
const axios = require('axios');
const cheerio = require('cheerio');
const { parse } = require('json2csv');

const URL = 'https://www.concordia.ca/ginacody/computer-science-software-eng/about/faculty-members.html';
const OUTPUT_FILE = path.join('profs', 'concordia.csv');

async function scrapeConcordiaFaculty() {
  try {
    const { data } = await axios.get(URL);
    const $ = cheerio.load(data);

    const faculty = [];

    $('li.c-faculty-profile-list__list-item').each((i, el) => {
      const name = $(el).find('a.c-faculty-profile-list__name').text().trim();
      const profileLink = 'https://www.concordia.ca' + $(el).find('a.c-faculty-profile-list__name').attr('href');
      const position = $(el).find('.c-faculty-profile-list__title ul li').text().trim();
      const email = $(el).find('.c-faculty-profile-list__email a').attr('href')?.replace('mailto:', '') || '';
      const researchAreas = $(el).find('.c-faculty-profile-list__content-block strong').parent().text().replace('Research areas:', '').trim();

      faculty.push({ name, position, email, researchAreas, profileLink });
    });

    // ensure output directory exists
    fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });

    // convert JSON to CSV
    const csv = parse(faculty, { fields: ['name', 'position', 'email', 'researchAreas', 'profileLink'] });
    fs.writeFileSync(OUTPUT_FILE, csv, 'utf-8');

    console.log(`✅ Saved ${faculty.length} faculty records to ${OUTPUT_FILE}`);
  } catch (error) {
    console.error('Error scraping Concordia faculty:', error);
  }
}

scrapeConcordiaFaculty();