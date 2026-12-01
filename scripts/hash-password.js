// Prints a scrypt hash for the ADMIN_PASSWORD_HASH environment variable.
// Usage: npm run hash-password -- "new password"
import { hashPassword } from '../src/auth.js';

const password = process.argv[2];
if (!password) {
  console.error('Usage: npm run hash-password -- "new password"');
  process.exit(1);
}
console.log(hashPassword(password));
