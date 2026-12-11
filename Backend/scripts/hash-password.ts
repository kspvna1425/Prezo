/**
 * Prints a bcrypt hash for ADMIN_PASSWORD_HASH, so the real admin password is never stored in .env / Render.
 *   npm run hash-password            (asks for the password; typing is hidden)
 */
import bcrypt from 'bcryptjs';
import readline from 'node:readline';

function ask(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
    const out = rl as unknown as { _writeToOutput?: (s: string) => void; output: NodeJS.WriteStream };
    if (process.stdin.isTTY) out._writeToOutput = (s: string) => { if (s.includes(question)) process.stdout.write(s); else if (!/[\r\n]/.test(s)) process.stdout.write('*'); };
    rl.question(question, (a) => { rl.close(); process.stdout.write('\n'); resolve(a); });
  });
}

async function main() {
  const p1 = await ask('New admin password: ');
  if (p1.length < 8 || !/[A-Za-z]/.test(p1) || !/\d/.test(p1)) { console.error('Use at least 8 characters with letters and numbers.'); process.exit(1); }
  if (process.stdin.isTTY) {
    const p2 = await ask('Type it again: ');
    if (p1 !== p2) { console.error('The two passwords do not match.'); process.exit(1); }
  }
  const hash = await bcrypt.hash(p1, 12);
  console.log('\nPut this in backend/.env (keep the single quotes) or in Render → Environment:\n');
  console.log(`ADMIN_PASSWORD_HASH='${hash}'`);
  console.log('\nThen remove ADMIN_PASSWORD. The hash only creates the first admin; after that you can remove it too.');
}
main().catch((e) => { console.error(e); process.exit(1); });
