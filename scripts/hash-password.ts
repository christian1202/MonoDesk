/**
 * Generates an ADMIN_PASSWORD_HASH for .dev.vars / Wrangler secrets.
 *
 * Usage: npm run hash:password -- "your-password"
 * Format: pbkdf2-sha256$<iterations>$<salt-base64>$<hash-base64>
 */
import { hashPassword } from "../src/server/lib/password";

const password = process.argv[2];
if (!password) {
  console.error('Usage: npm run hash:password -- "your-password"');
  process.exit(1);
}
if (password.length < 8) {
  console.error("Choose a password with at least 8 characters.");
  process.exit(1);
}
console.log(await hashPassword(password));
