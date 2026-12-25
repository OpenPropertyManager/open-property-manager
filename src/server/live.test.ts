import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { fakeSmtp } from "../../e2e/fake-smtp.mjs";
import { initialState } from "@/core/seed";
import type { Command, State } from "@/core/types";
import { auth, memberOf, type Member } from "./auth";
import { CommandSchema } from "./command-schema";
import { inOrg, pool } from "./db/pool";
import { readState } from "./db/store";
import { deliver, waitingMail } from "./mail";
import { acceptInvitation, invitePerson, previewInvitation } from "./invitations";
import { currentState, runCommand } from "./service";
import { createOrg, inviteManager, migrate, resetLink } from "./setup";

/** Needs an empty PostgreSQL database: TEST_DATABASE_URL=postgres://... npm test */
const url = process.env.TEST_DATABASE_URL;
const token = (link: string) => link.split("#")[1];
const PASSWORD = "a long password";

describe.runIf(url)("accounts and database", () => {
  const run = Date.now().toString(36);
  const mail = (who: string) => `${who}-${run}@example.com`;
  let a: string, b: string;
  let boss: Member, noor: Member, otherBoss: Member;
  const as = (org: string, role: Member["actor"]["role"], id: string): Member => ({ userId: "test", org, actor: { role, id } });

  async function signIn(email: string, password = PASSWORD) {
    const res = await auth().api.signInEmail({ body: { email, password }, asResponse: true });
    const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    return new Request("http://localhost/", { headers: { cookie } });
  }

  beforeAll(async () => {
    vi.stubEnv("DATABASE_URL", url!);
    vi.stubEnv("BETTER_AUTH_SECRET", "test-only-".repeat(4));
    vi.stubEnv("APP_URL", "http://localhost");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    const schema = readFileSync("src/server/db/schema.sql", "utf8");
    await migrate(schema);
    await migrate(schema); // running it again changes nothing
    const demo = () => { const s = initialState(); return { ...s, residents: s.residents.map((r) => ({ ...r, email: mail(r.id) })) } as State; };
    a = await createOrg("Org A", mail("boss"), demo());
    b = await createOrg("Org B", mail("other"), demo());
    await acceptInvitation(token(await inviteManager(a, mail("boss"))), PASSWORD, null);
    await acceptInvitation(token(await inviteManager(b, mail("other"))), PASSWORD, null);
    boss = (await memberOf(await signIn(mail("boss"))))!;
    otherBoss = (await memberOf(await signIn(mail("other"))))!;
    noor = as(a, "tenant", "r1");
  });
  afterAll(async () => {
    if (a) await pool().query("delete from property_manager.orgs where id = any($1)", [[a, b]]);
    await pool().query(`delete from property_manager."user" where email like $1`, [`%-${run}@example.com`]);
    await pool().end();
    vi.unstubAllEnvs();
  });

  it("stores and returns the same data in the same order", async () => {
    const { state } = await readState(a);
    const seed = initialState();
    expect(state.tickets.map((t) => t.id)).toEqual(seed.tickets.map((t) => t.id));
    expect(state.homes).toEqual(seed.homes);
    expect(boss).toMatchObject({ org: a, actor: { role: "manager" } });
  });

  it("runs a repair from report to closed, newest first", async () => {
    const vries = as(a, "contractor", "c1");
    const go = async (m: Member, c: Command) => (await runCommand(m, CommandSchema.parse(c))).state!;
    const first = await go(noor, { type: "ticket.start", text: "Water is dripping under my kitchen sink" });
    const id = first.tickets[0].id;
    expect(id).toBe("T-105");
    await go(noor, { type: "ticket.say", ticketId: id, text: "About the same", choice: "topic.leak.fine" });
    await go(noor, { type: "ticket.submit", ticketId: id });
    await go(boss, { type: "ticket.offer", ticketId: id, contractorId: "c1" });
    await go(vries, { type: "job.accept", ticketId: id, slotId: "1-pm" });
    await go(vries, { type: "job.complete", ticketId: id, note: "New seal", cents: 12000, reference: "DV-9" });
    await go(noor, { type: "ticket.verify", ticketId: id, solved: true, rating: 5 });
    const { state } = await readState(a);
    expect(state.tickets[0]).toMatchObject({ id, status: "closed", rating: 5 });
    expect(state.bills[0]).toMatchObject({ reference: "DV-9" });
    expect(state.contractors.find((c) => c.id === "c1")!.freeSlots).toContain("1-pm");
    const { rows } = await pool().query("select command, target from property_manager.audit where org_id = $1 order by id", [a]);
    expect(rows.at(-1)).toEqual({ command: "ticket.verify", target: id });
  });

  it("keeps organisations apart", async () => {
    const before = JSON.stringify((await readState(b)).state);
    await expect(runCommand(as(b, "tenant", "r1"), { type: "ticket.submit", ticketId: "T-105" })).rejects.toThrow("error.forbidden");
    await expect(runCommand(otherBoss, { type: "ticket.acknowledge", ticketId: "T-105" })).rejects.toThrow("error.notFound");
    expect(JSON.stringify((await readState(b)).state)).toBe(before);
    // Also when a query forgets the organisation, or asks for another one.
    const seen = await inOrg(b, (db) => db.query("select distinct org_id from property_manager.records"));
    expect(seen.rows).toEqual([{ org_id: b }]);
    expect((await inOrg(b, (db) => db.query("select 1 from property_manager.records where org_id = $1", [a]))).rowCount).toBe(0);
    expect((await inOrg(b, (db) => db.query("update property_manager.orgs set seq = 0 where id = $1", [a]))).rowCount).toBe(0);
    await expect(inOrg(b, (db) => db.query("insert into property_manager.records (org_id, kind, id, pos, data) values ($1, 'entries', 'x', 0, '{}')", [a]))).rejects.toThrow(/row-level security/);
    await expect(inOrg(b, (db) => db.query(`select * from property_manager."user"`))).rejects.toThrow(/permission denied/);
    await expect(inOrg(b, (db) => db.query("select * from property_manager.invitations"))).rejects.toThrow(/permission denied/);
  });

  it("shows a renter only their own data", async () => {
    const { state } = await currentState(noor, -1);
    expect(state!.residents.map((r) => r.id)).toEqual(["r1"]);
    expect(state!.tickets.every((t) => t.residentId === "r1")).toBe(true);
    expect(state!.bills).toEqual([]);
  });

  it("handles simultaneous commands one by one, without losing any", async () => {
    const ask = (n: number) => runCommand(noor, { type: "request.send", message: `Message ${n}` });
    await Promise.all(Array.from({ length: 12 }, (_, n) => ask(n)));
    const { state } = await readState(a);
    const mine = state.requests.filter((r) => String(r.message).startsWith("Message "));
    expect(new Set(mine.map((r) => r.id)).size).toBe(12);
  });

  it("sends nothing when nothing changed", async () => {
    const { rev } = await currentState(boss, -1);
    expect(await currentState(boss, rev)).toEqual({ rev, state: null });
  });

  it("invites once, for the right person, and ends access on moving out", async () => {
    await runCommand(boss, { type: "resident.invite", residentId: "r6" });
    const old = token((await invitePerson(a, "tenant", "r6")).url);
    const link = token((await invitePerson(a, "tenant", "r6")).url);
    await expect(previewInvitation(old)).rejects.toThrow("auth.badInvite");
    expect(await previewInvitation(link)).toMatchObject({ role: "tenant", email: mail("r6") });
    await expect(acceptInvitation(link, "short", null)).rejects.toThrow("error.password");
    const twice = await Promise.allSettled([acceptInvitation(link, PASSWORD, "someone@else.com"), acceptInvitation(link, PASSWORD, null)]);
    expect(twice.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const request = await signIn(mail("r6")); // the address in the invitation, not the one sent along
    const tim = (await memberOf(request))!;
    expect(tim.actor).toEqual({ role: "tenant", id: "r6" });
    await runCommand(tim, { type: "onboarding.complete", phone: "06 1", lang: "nl", contactBy: "email" });
    await runCommand(boss, { type: "resident.moveOut", residentId: "r6" });
    expect(await memberOf(request)).toBeNull();
    await expect(invitePerson(a, "tenant", "r1")).rejects.toThrow("error.status"); // already active
    await expect(invitePerson(a, "manager", "m1")).rejects.toThrow("error.required");
  });

  it("refuses expired invitations and email addresses that are taken", async () => {
    await runCommand(boss, { type: "contractor.save", contractor: { name: "New Co", trades: ["general"], gasCertified: false, roundTheClock: false, hourlyRate: 50 } });
    const id = (await readState(a)).state.contractors.at(-1)!.id;
    const link = token((await invitePerson(a, "contractor", id)).url);
    await expect(acceptInvitation(link, PASSWORD, mail("boss"))).rejects.toThrow("error.emailTaken");
    await pool().query("update property_manager.invitations set expires_at = now() - interval '1 minute' where org_id = $1", [a]);
    await expect(acceptInvitation(link, PASSWORD, mail("newco"))).rejects.toThrow("auth.badInvite");
  });

  it("emails the right people, retries, and repeats an emergency until someone takes over", async () => {
    let down: boolean = true;
    const smtp = await fakeSmtp({ refuse: () => down });
    vi.stubEnv("SMTP_URL", smtp.url);
    vi.stubEnv("MAIL_FROM", "Homes <homes@example.com>");
    const later = () => pool().query("update property_manager.outbox set next_at = now() where org_id = $1", [a]);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const elif = as(a, "tenant", "r3");
      const { state } = await runCommand(elif, { type: "ticket.start", text: "I smell gas in the hallway" });
      await deliver();
      expect(smtp.mails).toHaveLength(0); // the mail server is down
      expect(await waitingMail()).toBe(1);
      expect(JSON.stringify(error.mock.calls)).not.toContain("@");
      down = false;
      await later(); await deliver();
      await later(); await deliver();
      expect(smtp.mails.map((m) => m.to)).toEqual([[mail("boss")], [mail("boss")]]); // repeated, and never to the other organisation
      expect(smtp.mails[0].data).toContain("Subject: EMERGENCY at Molenpad 7: Possible gas leak");
      await runCommand(boss, { type: "ticket.acknowledge", ticketId: state!.tickets.find((t) => t.urgency === "emergency")!.id });
      await later(); await deliver();
      expect(smtp.mails).toHaveLength(2);
      expect(await waitingMail()).toBe(0);
      // In the renter's own language, once.
      await runCommand(boss, { type: "invoice.remind", invoiceId: "F-2003" });
      await Promise.all([deliver(), deliver()]);
      expect(smtp.mails).toHaveLength(3);
      expect(smtp.mails[2].to).toEqual([mail("r3")]);
      expect(smtp.mails[2].data).toMatch(/Hat=C4=B1rlatma|=\?UTF-8/i);
    } finally {
      smtp.close();
      error.mockRestore();
      vi.stubEnv("SMTP_URL", "");
    }
  });

  it("stores leases and payments", async () => {
    const { state } = await runCommand(boss, { type: "rent.run", month: "2031-01", leaseIds: ["L-1"] });
    const made = state!.invoices.find((i) => i.month === "2031-01")!;
    await expect(runCommand(boss, { type: "rent.run", month: "2031-01", leaseIds: ["L-1"] })).rejects.toThrow("error.nothingToCharge");
    const row = { invoiceId: made.id, cents: 1000, on: "2026-01-01", reference: "x", bankId: "b1" };
    await Promise.all([1, 2, 3].map(() => runCommand(boss, { type: "payments.record", rows: [row] })));
    expect((await readState(a)).state.invoices.find((i) => i.id === made.id)!.payments).toHaveLength(1);
  });

  it("resets a password and ends old sessions", async () => {
    const request = await signIn(mail("boss"));
    await acceptInvitation(token(await resetLink(mail("boss"))), "another long password", null);
    expect(await memberOf(request)).toBeNull();
    expect((await auth().api.signInEmail({ body: { email: mail("boss"), password: PASSWORD }, asResponse: true })).status).toBe(401);
    expect((await memberOf(await signIn(mail("boss"), "another long password")))?.org).toBe(a);
  });
});

describe("command check", () => {
  it("refuses unknown commands and wrong shapes", () => {
    expect(CommandSchema.safeParse({ type: "org.delete" }).success).toBe(false);
    expect(CommandSchema.safeParse({ type: "ticket.reply", ticketId: "T-1", text: { k: "agent.sent" } }).success).toBe(false);
    expect(CommandSchema.safeParse({ type: "ticket.submit", ticketId: "T-1" }).success).toBe(true);
  });
});
