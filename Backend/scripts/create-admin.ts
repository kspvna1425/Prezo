/**
 * Create an administrator (or reset an existing account to admin with a new password).
 *   npm run create-admin -- admin@company.com "Strong-Passw0rd" "Your Name"
 */
import { closeDb, initDb } from '../src/db/mongo.js';
import { createUser, getUserByEmail, setPassword, updateUser } from '../src/services/userService.js';

async function main() {
  const [email, password, name = 'Administrator'] = process.argv.slice(2);
  if (!email || !password) {
    console.error('Usage: npm run create-admin -- <email> <password> [name]');
    process.exit(1);
  }
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    console.error('The password must be at least 8 characters and contain letters and numbers.');
    process.exit(1);
  }
  await initDb();
  const existing = await getUserByEmail(email);
  if (existing) {
    await updateUser(existing.id, { role: 'admin', status: 'active' });
    await setPassword(existing.id, password, true);
    console.log(`✔ ${email} is now an active administrator with the new password.`);
  } else {
    await createUser({ email, password, name, role: 'admin', plan: 'business', signupSource: 'bootstrap' });
    console.log(`✔ administrator ${email} created.`);
  }
  await closeDb();
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
