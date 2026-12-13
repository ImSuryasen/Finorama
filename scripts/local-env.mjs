import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';

try {
  const secret = () => randomBytes(32).toString('base64url');
  writeFileSync('.dev.vars', `OWNER_PASSWORD=${secret()}\nSESSION_SECRET=${secret()}\n`, {
    flag: 'wx', mode: 0o600,
  });
  console.log('Created private .dev.vars. Use its OWNER_PASSWORD for local sign-in.');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
}
