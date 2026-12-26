import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { pool } from "@/server/db/pool";
import { removeManager } from "@/server/team";
import { createOrg, inviteManager, migrate, resetLink } from "@/server/setup";

const HELP = `Creates or updates the tables, and optionally adds people. Needs DATABASE_URL, BETTER_AUTH_SECRET and APP_URL.

  setup                                        only create or update the tables
  setup --org "Canal Homes" --email a@b.com    new organisation, prints an invitation for its manager
  setup --org-id <id> --email a@b.com          extra manager for an existing organisation
  setup --reset a@b.com                        link to choose a new password
  setup --remove a@b.com                       end the access of a manager`;

async function main() {
  const { values } = parseArgs({ options: { org: { type: "string" }, "org-id": { type: "string" }, email: { type: "string" }, reset: { type: "string" }, remove: { type: "string" }, help: { type: "boolean" } } });
  if (values.help) return console.log(HELP);
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set.");
  if ((values.org || values["org-id"]) && !values.email) throw new Error("Add --email with the manager's email address.");
  await migrate(readFileSync(process.env.SCHEMA_FILE ?? join(process.cwd(), "src/server/db/schema.sql"), "utf8"));
  console.log("Tables are up to date.");
  if (values.reset) console.log(`New password link, valid for 7 days:\n${await resetLink(values.reset)}`);
  if (values.remove) {
    await removeManager(values.remove);
    console.log("This manager can no longer sign in.");
  }
  if (values.org || values["org-id"]) {
    const org = values["org-id"] ?? (await createOrg(values.org!, values.email!));
    console.log(`Organisation: ${org}\nInvitation for the manager, valid for 7 days and usable once:\n${await inviteManager(org, values.email!)}`);
  }
}

main()
  .catch((e: Error) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => process.env.DATABASE_URL && pool().end());
