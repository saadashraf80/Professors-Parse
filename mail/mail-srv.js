import fs from "fs";
import path from "path";
import csv from "csv-parser";
import nodemailer from "nodemailer";
import "dotenv/config";

// === CONFIG ===
const CSV_PATH = path.resolve("test.csv");   // professors file
const CV_PATH = path.resolve("resume.pdf");         // your CV
const SENT_LOG = path.resolve("sent.json");         // track sent emails
const BATCH_SIZE = 10;                              // send 10 per run
const DELAY_MS = 30000;                             // 30s between emails

// === SMTP CONFIG ===
// Use Gmail with App Password, or replace with SendGrid/Mailgun settings
const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
});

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
  if (!fs.existsSync(SENT_LOG)) return [];
  return JSON.parse(fs.readFileSync(SENT_LOG, "utf-8"));
}

function saveSent(list) {
  fs.writeFileSync(SENT_LOG, JSON.stringify(list, null, 2));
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
  const mailOptions = {
    from: `"Waqas Ali Qureshi" <${process.env.SMTP_USER}>`,
    to: prof.email,
    subject: "Prospective MSc Student — interest in your research",
    text: buildEmailBody(prof),
    attachments: [
      { filename: "Waqas_Ali_Qureshi_CV.pdf", path: CV_PATH }
    ]
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log(`✅ Sent to ${prof.email}`);
    return true;
  } catch (err) {
    console.error(`❌ Error sending to ${prof.email}: ${err.message}`);
    return false;
  }
}

// main function
async function main() {
  const profs = await loadProfs();
  const sent = loadSent();

  const toSend = profs.filter(p => !sent.includes(p.email)).slice(0, BATCH_SIZE);

  console.log(`📧 Sending ${toSend.length} emails...`);

  for (const prof of toSend) {
    const ok = await sendEmail(prof);
    if (ok) {
      sent.push(prof.email);
      saveSent(sent);
      await new Promise(r => setTimeout(r, DELAY_MS));
    }
  }

  console.log("✅ Done.");
}

main().catch(console.error);
