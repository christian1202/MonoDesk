/**
 * Deletes the local D1 state so the next migrate + seed starts from a clean database.
 * Only the local development database under .wrangler/state/v3/d1 is removed.
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const target = path.resolve(root, ".wrangler", "state", "v3", "d1");

if (!target.startsWith(path.resolve(root) + path.sep) || path.basename(target) !== "d1") {
  console.error(`Refusing to delete unexpected path: ${target}`);
  process.exit(1);
}

if (!fs.existsSync(target)) {
  console.log("No local database state to remove.");
} else {
  console.log(`Removing local D1 state: ${target}`);
  fs.rmSync(target, { recursive: true, force: true });
}

console.log("Local database reset. Run npm run db:migrate && npm run db:seed.");
