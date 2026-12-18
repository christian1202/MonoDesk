import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync, rmSync } from "node:fs";
import { resolve, join } from "node:path";

/**
 * Assembles the Playwright screen recordings in docs/evidence/video into a single
 * H.264 MP4 suitable for the assessment submission.
 *
 *   node scripts/assemble-video.mjs
 *
 * - The desktop clip (1280x800) becomes the main track.
 * - The mobile clip (390x844) is scaled to 720 px tall and centred on the same
 *   1280x800 canvas, so the two can be concatenated without a second re-encode.
 * - If the total runs longer than TARGET_SECONDS the whole thing is sped up just
 *   enough to land inside the 3-5 minute brief.
 */

const DIR = resolve("docs/evidence/video");
const OUT = join(DIR, "monodesk-demo.mp4");
const TARGET_SECONDS = 290;

const ff = (args) =>
  execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: "inherit" });
const probe = (file, entry) =>
  Number(
    execFileSync("ffprobe", [
      "-v",
      "error",
      "-select_streams",
      "v:0",
      "-show_entries",
      "stream=" + entry,
      "-of",
      "csv=p=0",
      file,
    ])
      .toString()
      .trim(),
  );
// WebM streams often have no per-stream duration; the container carries it.
const probeDuration = (file) =>
  Number(
    execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file])
      .toString()
      .trim(),
  );

if (!existsSync(DIR)) {
  console.error("no docs/evidence/video directory - run: npm run evidence:video");
  process.exit(1);
}

const clips = readdirSync(DIR)
  .filter((name) => name.endsWith(".webm"))
  .map((name) => join(DIR, name))
  .sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs)
  .map((file) => ({ file, width: probe(file, "width"), duration: probeDuration(file) }))
  .filter((clip) => clip.duration > 3);

if (clips.length === 0) {
  console.error("no usable .webm recordings found in docs/evidence/video");
  process.exit(1);
}

const work = join(DIR, ".work");
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

const total = clips.reduce((sum, clip) => sum + clip.duration, 0);
const speed = total > TARGET_SECONDS ? Math.ceil((total / TARGET_SECONDS) * 100) / 100 : 1;
if (speed > 1) console.log("total " + total.toFixed(1) + "s -> speeding up " + speed + "x to fit the brief");

const parts = clips.map((clip, index) => {
  const out = join(work, "part-" + index + ".mp4");
  const limit = speed > 1 ? ",setpts=PTS/" + speed : "";
  const filter =
    clip.width >= 1000
      ? "scale=1280:800:flags=lanczos,setsar=1" + limit
      : "scale=-2:720:flags=lanczos,pad=1280:800:(ow-iw)/2:(oh-ih)/2:color=0x17181a,setsar=1" + limit;

  ff([
    "-i",
    clip.file,
    "-vf",
    filter,
    "-r",
    "30",
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    "24",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    out,
  ]);
  console.log(
    "  part " +
      (index + 1) +
      "/" +
      clips.length +
      "  " +
      clip.width +
      "px  " +
      clip.duration.toFixed(1) +
      "s  -> " +
      out,
  );
  return out;
});

const listFile = join(work, "concat.txt");
writeFileSync(listFile, parts.map((part) => "file '" + part + "'").join("\n") + "\n");

ff(["-f", "concat", "-safe", "0", "-i", listFile, "-c", "copy", "-movflags", "+faststart", OUT]);
rmSync(work, { recursive: true, force: true });

const size = (statSync(OUT).size / (1024 * 1024)).toFixed(1);
console.log("\nwrote " + OUT + "  (" + size + " MB, " + probeDuration(OUT).toFixed(1) + "s)");
