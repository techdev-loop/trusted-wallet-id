import { readFile } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { identityDb } from "../db/pool.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const email = (process.argv[2] ?? "vadymyashen@gmail.com").trim().toLowerCase();

async function run(): Promise<void> {
  const sqlPath = path.resolve(__dirname, "../../sql/grant_super_admin_vadymyashen.sql");
  const sql = await readFile(sqlPath, "utf8");
  const result = await identityDb.query(sql);
  console.log(`Grant SQL applied. Rows updated: ${result.rowCount ?? 0}`);

  const verify = await identityDb.query<{
    email: string;
    role: string;
    admin_capabilities: string[] | null;
  }>(
    `
      SELECT email, role, admin_capabilities
      FROM users
      WHERE lower(trim(email)) = $1
      LIMIT 1
    `,
    [email]
  );

  const row = verify.rows[0];
  if (!row) {
    console.error(`No user found for ${email}`);
    process.exitCode = 1;
    return;
  }

  console.log("User:", row.email);
  console.log("Role:", row.role);
  console.log("Capabilities:", row.admin_capabilities);
}

run()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await identityDb.end();
  });
