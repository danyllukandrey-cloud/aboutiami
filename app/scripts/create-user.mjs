// Prints SQL that creates a login/password user directly, bypassing sign-up
// rules (e.g. the minimum password length). For temporary/service accounts.
//
//   node scripts/create-user.mjs <username> <password> | docker compose exec -T db psql -U <user> -d <db>
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";

const [username, password] = process.argv.slice(2);
if (!username || !password) {
  console.error("usage: node scripts/create-user.mjs <username> <password>");
  process.exit(1);
}

const login = username.toLowerCase();
const id = randomUUID();
const hash = await hashPassword(password);
const q = (s) => `'${String(s).replaceAll("'", "''")}'`;

console.log(`begin;
insert into "user" (id, name, email, email_verified, username, display_username)
values (${q(id)}, ${q(username)}, ${q(`${login}@iami.local`)}, true, ${q(login)}, ${q(username)});
insert into account (id, account_id, provider_id, user_id, password)
values (${q(randomUUID())}, ${q(id)}, 'credential', ${q(id)}, ${q(hash)});
commit;`);
