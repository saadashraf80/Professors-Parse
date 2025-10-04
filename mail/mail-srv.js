import fs from "fs";
import path from "path";
import csv from "csv-parser";
import nodemailer from "nodemailer";
import "dotenv/config";

// === CONFIG ===
const CSV_PATH = path.resolve("test.csv");      // professors file
const CV_PATH = path.resolve("resume.pdf");     // your CV
const SENT_LOG = path.resolve("sent.json");     // track sent emails
const BATCH_SIZE = 10;                          // max per run
const BASE_DELAY_MS = 60000;                    // 60s base delay
const JITTER_MS = 20000;                        // ±20s random delay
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

// personalize email
function buildEmailBody(prof) {
  const interest = prof.research
    ? `I was very interested to see your research in ${prof.research}.`
    : `I was very interested to read about your research areas.`;

  return `
Dear Professor ${prof.name.split(" ").slice(-1)[0]},

My name is Waqas Ali Qureshi — I am completing a B.E. in Software Engineering at NUST (CGPA 3.18/4, currently in my 7th semester). ${interest}

I am applying for a Master's program and would be honored to be supervised by you. My background includes industry experience in software engineering, and I am transitioning into research in multimodal AI (currently focused on computer vision). My CV is attached.

Would you be open to supervising a motivated MSc student with my profile, potentially with funding? I would be grateful for your guidance.

Best regards,  
Waqas Ali Qureshi  
waqasali00123@gmail.com | wqureshi.bese22seecs@seecs.edu.pk | +92 331 5849858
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
  while (true) {
    const profs = await loadProfs();
    const sent = loadSent();
    const today = getTodayKey();
    const countToday = sent.dailyCount[today] || 0;

    if (countToday >= DAILY_LIMIT) {
      console.log("✅ Daily limit reached. Sleeping until tomorrow...");
      await sleep(1000 * 60 * 60); // sleep 1 hour, then recheck
      continue;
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
      await sleep(randomDelay(BASE_DELAY_MS, JITTER_MS));
    }
  }
}

main().catch(console.error);
