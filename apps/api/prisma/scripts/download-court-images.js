import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
export const COURT_IMAGES_DIR = path.resolve(scriptDir, "../assets/court-images");

export const COURT_IMAGE_SOURCES = [
  {
    slug: "al-seef",
    file: "Court_de_padel_de_Horgues_(Hautes-Pyrénées)_1.jpg"
  },
  {
    slug: "pearl",
    file: "Padel_court,_Regent's_Park_-_geograph.org.uk_-_7406779.jpg"
  },
  {
    slug: "manama",
    file: "Padel_Tennis_Arena_ISPO_2014.jpg"
  },
  {
    slug: "royal",
    file: "Mobile padel court in Stockholm 2021 - 01.jpg"
  },
  {
    slug: "marina",
    file: "Cancha_de_Padel_en_Complejo_Centro_Militar_Salinas_-_panoramio.jpg"
  },
  {
    slug: "harbour",
    file: "Padel court.jpg"
  }
];

async function resolveCommonsImageUrl(fileTitle) {
  const params = new URLSearchParams({
    action: "query",
    titles: `File:${fileTitle}`,
    prop: "imageinfo",
    iiprop: "url",
    iiurlwidth: "1280",
    format: "json"
  });
  const response = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`, {
    headers: { "user-agent": "PadelClubSeeder/1.0 (local development seed)" }
  });
  if (!response.ok) {
    throw new Error(`Wikimedia API failed for ${fileTitle}: ${response.status}`);
  }
  const payload = await response.json();
  const page = Object.values(payload.query?.pages ?? {})[0];
  if (!page || page.missing) {
    throw new Error(`Wikimedia file not found: ${fileTitle}`);
  }
  const imageInfo = page.imageinfo?.[0];
  const url = imageInfo?.thumburl ?? imageInfo?.url;
  if (!url) {
    throw new Error(`No download URL for ${fileTitle}`);
  }
  return url.split("?")[0];
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function downloadToFile(url, targetPath) {
  let response;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    response = await fetch(url, {
      headers: { "user-agent": "PadelClubSeeder/1.0 (local development seed)" }
    });
    if (response.status !== 429) break;
    await sleep(1500 * (attempt + 1));
  }
  if (!response.ok) {
    throw new Error(`Download failed (${response.status}) for ${url}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length < 10_000) {
    throw new Error(`Downloaded file is too small (${buffer.length} bytes) for ${targetPath}`);
  }
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.writeFile(targetPath, buffer);
  return buffer.length;
}

export async function downloadCourtImages({ force = false } = {}) {
  const results = [];
  for (const source of COURT_IMAGE_SOURCES) {
    const targetPath = path.join(COURT_IMAGES_DIR, `${source.slug}.jpg`);
    if (!force) {
      try {
        const existing = await fs.stat(targetPath);
        if (existing.size >= 10_000) {
          results.push({ slug: source.slug, path: targetPath, bytes: existing.size, skipped: true });
          continue;
        }
      } catch {
        // Download missing or invalid file.
      }
    }

    const url = await resolveCommonsImageUrl(source.file);
    const bytes = await downloadToFile(url, targetPath);
    results.push({ slug: source.slug, path: targetPath, bytes, skipped: false });
    await sleep(750);
  }
  return results;
}

async function main() {
  const force = process.argv.includes("--force");
  const results = await downloadCourtImages({ force });
  for (const row of results) {
    const action = row.skipped ? "kept" : "saved";
    console.log(`${action} ${row.slug}.jpg (${row.bytes} bytes)`);
  }
  console.log(`Court images directory: ${COURT_IMAGES_DIR}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
