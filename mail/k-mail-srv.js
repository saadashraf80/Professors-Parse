import fs from "fs";
import path from "path";
import csv from "csv-parser";
import nodemailer from "nodemailer";
import "dotenv/config";

// === CONFIG ===
const CSV_PATH = path.resolve("k-final.csv");      // professors file
const CV_PATH = path.resolve("resume.pdf");     // your CV
const SENT_LOG = path.resolve("k-sent.json");     // track sent emails
const BATCH_SIZE = 10;                          // max per run
const BASE_DELAY_MS = 60000 * 5;                    // 5min base delay
const JITTER_MS = 60000;                        // ±1min random delay
const DAILY_LIMIT = 100;                        // max emails per day

// === SMTP CONFIG ===
const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
});

// === HELPERS ===
function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function randomDelay(base, jitter) {
  return base + Math.floor(Math.random() * jitter * 2) - jitter;
}

function getTodayKey() {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD
}

// load professors from CSV
function loadProfs() {
  return new Promise((resolve, reject) => {
    const rows = [];
    fs.createReadStream(CSV_PATH)
      .pipe(csv())
      .on("data", (row) => rows.push(row))
      .on("end", () => resolve(rows))
      .on("error", reject);
  });
}

// load sent log
function loadSent() {
  if (!fs.existsSync(SENT_LOG)) {
    return { sentEmails: [], dailyCount: {} };
  }
  return JSON.parse(fs.readFileSync(SENT_LOG, "utf-8"));
}

function saveSent(data) {
  fs.writeFileSync(SENT_LOG, JSON.stringify(data, null, 2));
}

function buildEmailBody(prof) {
  const universityEmailMap = {
    "gist.ac.kr": { name: "Gwangju Institute of Science and Technology (GIST)", country: "South Korea" },
    "jbnu.ac.kr": { name: "Jeonbuk National University (JBNU)", country: "South Korea" },
    "knu.ac.kr": { name: "Kyungpook National University (KNU)", country: "South Korea" },
    "skku.edu": { name: "Sungkyunkwan University (SKKU)", country: "South Korea" },
    "snu.ac.kr": { name: "Seoul National University (SNU)", country: "South Korea" },
    "unist.ac.kr": { name: "Ulsan National Institute of Science and Technology (UNIST)", country: "South Korea" },
    "yonsei.ac.kr": { name: "Yonsei University", country: "South Korea" }
  };

  // Extract domain and find matching university
  const emailDomain = prof.email.split('@')[1].toLowerCase();
  const universityInfo =
    Object.entries(universityEmailMap).find(([domain]) =>
      emailDomain.endsWith(domain)
    )?.[1] || { name: "your university", country: "South Korea" };

  // Clean and format research field
  let formattedResearch = prof.research ? prof.research.trim() : null;
  if (formattedResearch && formattedResearch.includes(',')) {
    const parts = formattedResearch.split(',').map(p => p.trim()).filter(Boolean);
    if (parts.length > 1)
      formattedResearch = parts.slice(0, -1).join(', ') + ' and ' + parts.slice(-1);
  }

  // Compose the combined sentence for research + lab
  let researchAndLab = "";
  if (formattedResearch && prof.lab) {
    researchAndLab = `I was particularly drawn to your research on <b>${formattedResearch}</b> conducted at the <b>${prof.lab}</b>.`;
  } else if (formattedResearch) {
    researchAndLab = `I was especially interested in your research on <b>${formattedResearch}</b>.`;
  } else if (prof.lab) {
    researchAndLab = `I found the work being done at your <b>${prof.lab}</b> very inspiring.`;
  } else {
    researchAndLab = `I was very interested to read about your research directions.`;
  }

  const locationText = `${universityInfo.name}, ${universityInfo.country}`;

  return `
<p>Dear Professor ${prof.name.split(" ").slice(-1)[0]},</p>

<p>My name is <b>Waqas Ali Qureshi</b>, and I am pursuing a B.E. in Software Engineering at the <b>National University of Sciences and Technology (NUST)</b>, Pakistan (CGPA 3.18/4, 7th semester). ${researchAndLab} It aligns strongly with my interests in artificial intelligence, multimodal learning, and intelligent software systems.</p>

<p>I am currently researching <b>multimodal survival analysis for cardiovascular risk prediction</b>, integrating ECG signals, echocardiography, and clinical data using deep learning. My final year project involves developing an <b>AI-driven lead generation system</b> that automates over 70% of the process through large language models and a “Lead Memory Vault” for personalized outreach. Additionally, I have contributed to scalable systems through internships at <b>Markaz (YC W22)</b>—Pakistan’s second-largest marketplace—and <b>Ehsaas</b>.</p>

<p>I aspire to pursue a <b>Master’s degree at ${locationText}</b> to deepen my expertise at the intersection of <b>AI, robotics, and intelligent systems</b>. It would be a great honor to contribute to your research group and learn under your guidance. My CV is attached for your reference.</p>

<p>Would you be open to discussing potential supervision or funded MSc opportunities for a motivated student with my background?</p>

<p>Best regards,<br>
<b>Waqas Ali Qureshi</b><br>
<a href="mailto:waqasali00123@gmail.com">waqasali00123@gmail.com</a> | <a href="mailto:wqureshi.bese22seecs@seecs.edu.pk">wqureshi.bese22seecs@seecs.edu.pk</a> | +92 331 5849858</p>
`;
}





// send one email
async function sendEmail(prof) {
  const bodyText = buildEmailBody(prof);

  const mailOptions = {
    from: `"Waqas Ali Qureshi" <${process.env.SMTP_USER}>`,
    to: prof.email,
    subject: "Prospective MSc Student — interest in your research",
    text: bodyText,
    html: `<pre style="font-family: sans-serif; white-space: pre-wrap;">${bodyText}</pre>`,
    attachments: [
      { filename: "Waqas_Ali_Qureshi_CV.pdf", path: CV_PATH }
    ]
  };

  try {
    await transporter.sendMail(mailOptions);
    console.log(`✅ Sent to ${prof.email}`);
    return true;
  } catch (err) {
    console.error(`❌ Error sending to ${prof.email}: ${err.message}`);
    return false;
  }
}

// main service loop
async function main() {
  console.log("here we go again :(")
  while (true) {
    const profs = await loadProfs();
    const sent = loadSent();
    const today = getTodayKey();
    const countToday = sent.dailyCount[today] || 0;

    if (countToday >= DAILY_LIMIT) {
      console.log("✅ Daily limit reached.");
      break;
    }

    const remainingToday = DAILY_LIMIT - countToday;

    const toSend = profs
      .filter(p => !sent.sentEmails.includes(p.email))
      .slice(0, Math.min(BATCH_SIZE, remainingToday));

    if (toSend.length === 0) {
      console.log("🎉 All professors emailed!");
      break;
    }

    console.log(`📧 Sending ${toSend.length} emails (remaining today: ${remainingToday})`);

    for (const prof of toSend) {
      const ok = await sendEmail(prof);
      if (ok) {
        sent.sentEmails.push(prof.email);
        sent.dailyCount[today] = (sent.dailyCount[today] || 0) + 1;
        saveSent(sent);

        if (sent.dailyCount[today] >= DAILY_LIMIT) break;
      }

      const sleepTime = randomDelay(BASE_DELAY_MS, JITTER_MS) 
      console.log(`Sending next in ${(sleepTime / 60000).toFixed(1)} minutes...`);
      await sleep(sleepTime);
    }
  }
  // console.log("hellow")
}

main().catch(console.error);
