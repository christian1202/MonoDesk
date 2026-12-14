import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Downloads product-photo candidates from Shopify Burst (free for commercial use,
 * no attribution required). Candidates go to .cache/run/cand2/ for review.
 */
const CAND = resolve(".cache/run/cand2");
mkdirSync(CAND, { recursive: true });

const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

const TARGETS = [
  { slug: "mono-aluminium-laptop-stand", queries: ["laptop stand", "laptop desk"], match: /laptop|stand/ },
  { slug: "walnut-monitor-riser", queries: ["desk setup", "monitor"], match: /monitor|desk|screen/ },
  { slug: "felt-desk-mat-charcoal", queries: ["desk mat", "workspace"], match: /desk|workspace|keyboard/ },
  { slug: "cable-keeper-set", queries: ["cable", "charger"], match: /cable|charger|wire/ },
  { slug: "contour-mechanical-pencil", queries: ["pencil", "stationery"], match: /pencil|stationery/ },
  { slug: "graphite-rollerball-pen", queries: ["pen", "notebook pen"], match: /pen|notebook|writing/ },
  { slug: "a5-dot-grid-notebook", queries: ["notebook", "journal"], match: /notebook|journal|paper/ },
  { slug: "weekly-desk-pad", queries: ["planner", "notepad"], match: /planner|note|paper|desk/ },
  { slug: "sticky-note-trio", queries: ["sticky notes", "notes"], match: /note|sticky|paper/ },
  { slug: "brass-task-lamp", queries: ["desk lamp", "lamp"], match: /lamp|light/ },
  { slug: "clip-on-reading-light", queries: ["reading light", "book lamp"], match: /lamp|light|book|read/ },
  { slug: "oak-pen-tray", queries: ["pen holder", "wooden desk"], match: /pen|wood|holder|tray/ },
];

async function html(url) {
  const response = await fetch(url, { headers: { "User-Agent": UA } });
  if (!response.ok) throw new Error("HTTP " + response.status + " " + url);
  return response.text();
}

function photoUrls(page) {
  const found = new Set();
  for (const match of page.matchAll(/https:\/\/burst\.shopifycdn\.com\/photos\/[a-z0-9-]+\.jpg/g)) {
    found.add(match[0]);
  }
  return [...found];
}

const manifest = [];
for (const target of TARGETS) {
  const seen = new Set();
  const picked = [];
  for (const query of target.queries) {
    if (picked.length >= 4) break;
    let page;
    try {
      page = await html("https://burst.shopify.com/photos/search?q=" + encodeURIComponent(query));
    } catch (error) {
      console.log("search failed", target.slug, error.message);
      continue;
    }
    for (const url of photoUrls(page)) {
      if (picked.length >= 4) break;
      if (seen.has(url)) continue;
      const name = decodeURIComponent(url.split("/").pop() ?? "");
      if (!target.match.test(name)) continue;
      seen.add(url);
      const index = picked.length;
      const file = resolve(CAND, target.slug + "-" + index + ".jpg");
      try {
        const image = await fetch(url, { headers: { "User-Agent": UA } });
        const buffer = Buffer.from(await image.arrayBuffer());
        if (buffer.length < 30_000) continue;
        writeFileSync(file, buffer);
        picked.push({ url, file });
        manifest.push({ slug: target.slug, index, file, source: url, query });
      } catch (error) {
        console.log("download failed", url, error.message);
      }
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  console.log(target.slug, "->", picked.length);
}

writeFileSync(".cache/run/burst-manifest.json", JSON.stringify(manifest, null, 2));
console.log("total", manifest.length);
