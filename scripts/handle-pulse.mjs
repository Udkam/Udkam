import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const author = (process.env.PULSE_AUTHOR || "").trim();
const title = (process.env.PULSE_TITLE || "").trim();
const body = (process.env.PULSE_BODY || "").trim();
const MAX_ENTRIES = 8;

function escapeHtml(text = "") {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function extractNote() {
  const firstBodyLine = body
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(
      (line) =>
        line.length > 0 &&
        !line.toLowerCase().startsWith("leave your short note below"),
    );
  const fromTitle = title.replace(/^pulse:\s*/i, "").trim();
  const raw = firstBodyLine || fromTitle || "Dropped by and said hi!";
  return raw.replace(/\s+/g, " ").slice(0, 96);
}

async function main() {
  if (!author || !/^pulse:/i.test(title)) {
    console.log("Skipped: issue does not match pulse format.");
    return;
  }

  const readmePath = path.join(rootDir, "README.md");
  const readme = await readFile(readmePath, "utf8");
  const match = readme.match(/<!-- GUESTBOOK:START -->([\s\S]*?)<!-- GUESTBOOK:END -->/);
  if (!match) {
    throw new Error("GUESTBOOK markers not found in README.md");
  }

  const existingItems = [...match[1].matchAll(/<li>[\s\S]*?<\/li>/g)]
    .map((m) => m[0])
    .filter((item) => !item.includes("First pulse slot is open"));

  const today = new Date().toISOString().slice(0, 10);
  const safeAuthor = escapeHtml(author);
  const safeNote = escapeHtml(extractNote());
  const newItem = `<li><a href="https://github.com/${safeAuthor}"><strong>@${safeAuthor}</strong></a>: ${safeNote} <sub>(${today})</sub></li>`;

  const nextItems = [newItem, ...existingItems].slice(0, MAX_ENTRIES);
  const replacement = `<!-- GUESTBOOK:START -->\n  <ul>\n    ${nextItems.join("\n    ")}\n  </ul>\n  <!-- GUESTBOOK:END -->`;

  const updated = readme.replace(
    /<!-- GUESTBOOK:START -->[\s\S]*?<!-- GUESTBOOK:END -->/,
    replacement,
  );
  await writeFile(readmePath, updated, "utf8");
  console.log(`Recorded pulse from @${author}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
