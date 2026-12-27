import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { server as fakeAi } from "../../e2e/fake-ai.mjs";
import { fakePay } from "../../e2e/fake-pay.mjs";
import { fakeSmtp } from "../../e2e/fake-smtp.mjs";
import { dice, next } from "@/testing/robot";
import { initialState } from "@/core/seed";
import { addDays, dayOf } from "@/core/time";
import { WorkflowError } from "@/core/kit";
import { apply } from "@/core/workflow";
import type { Command, State } from "@/core/types";
import { auth, memberOf, type Member } from "./auth";
import { CommandSchema } from "./command-schema";
import { inOrg, pool } from "./db/pool";
import { changeState, readState } from "./db/store";
import { balanceOf } from "@/core/rent";
import { typeOf } from "./file-type";
import { cleanFiles, readFile, storeFile } from "./files";
import { maySignIn, mayAct, signInFailed } from "./limits";
import { deliver, stuckMail, waitingMail } from "./mail";
import { acceptInvitation, inviteColleague, invitePerson, previewInvitation } from "./invitations";
import { settlePayment, startPayment } from "./payments";
import { currentState, runCommand } from "./service";
import { createOrg, inviteManager, migrate, resetLink } from "./setup";
import { listTeam, removeColleague, removeManager } from "./team";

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
    await Promise.all([migrate(schema), migrate(schema)]); // two servers starting at once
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

  it("creates the rent of a month once when two people press at the same time", async () => {
    const month = initialState().invoices[0].month;
    const next = addDays(`${month}-28`, 10).slice(0, 7);
    const { state } = await readState(b);
    const leaseIds = state.leases.map((l) => l.id);
    await Promise.allSettled([1, 2, 3].map(() => runCommand(otherBoss, { type: "rent.run", month: next, leaseIds })));
    const made = (await readState(b)).state.invoices.filter((i) => i.month === next && i.leaseId);
    expect(made.length).toBeGreaterThan(0);
    expect(new Set(made.map((i) => i.leaseId)).size).toBe(made.length);
  });

  it("stores any text people send, also half an emoji and invisible characters", async () => {
    for (const message of ["Null \u0000 in the middle", "Half an emoji \ud83d", `${"x".repeat(999)}😀`, "\u202eabc 👩‍👩‍👧 مرحبا"]) {
      const { state } = await runCommand(noor, CommandSchema.parse({ type: "request.send", message }));
      expect(String(state!.requests[0].message).slice(0, 4)).toBe(message.slice(0, 4));
    }
  });

  it("keeps exactly what the rules decided, whatever people press", async () => {
    const c = await createOrg("Robot", mail("robot"), initialState());
    try {
      const d = dice(7);
      let clock = Date.now();
      let { state } = await readState(c);
      let saved = 0;
      for (let step = 0; step < 400; step++) {
        if (d.chance(0.2)) clock += Math.floor(d.next() * 4 * 864e5);
        const now = new Date(clock).toISOString();
        const { actor, command } = next(d, state, dayOf(now, state.settings.timeZone));
        let after: State;
        try { after = apply(state, command, { actor, now }); } catch (e) { if (e instanceof WorkflowError) continue; throw e; }
        await changeState(c, actor, { command: command.type }, () => after);
        const stored = (await readState(c)).state;
        expect(stored, `step ${step}: ${command.type}`).toEqual(JSON.parse(JSON.stringify(after)));
        state = stored;
        saved++;
      }
      expect(saved).toBeGreaterThan(100);
    } finally {
      await pool().query("delete from property_manager.orgs where id = $1", [c]);
    }
  }, 60_000);

  it("sends nothing when nothing changed", async () => {
    const { rev } = await currentState(boss, -1);
    expect(await currentState(boss, rev)).toEqual({ rev, state: null });
  });

  it("invites once, for the right person, who only keeps their papers after moving out", async () => {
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
    expect(await memberOf(request)).toMatchObject({ actor: { id: "r6" } });
    await expect(runCommand(tim, { type: "ticket.start", text: "The tap drips" })).rejects.toThrow("error.forbidden");
    const left = (await currentState(tim, -1)).state!;
    expect(left.homes[0]).toMatchObject({ rooms: [], assets: [] });
    await expect(invitePerson(a, "tenant", "r1")).rejects.toThrow("error.status"); // already active
    await expect(invitePerson(a, "manager", "m1")).rejects.toThrow("error.required");
  });

  it("gives an account of someone who left to the same person when they come back, and to nobody else", async () => {
    const back = { name: "Tim Again", email: mail("r6"), phone: "", homeId: "h2", leaseStart: "2030-01-01", lang: "en" as const };
    const id = (await runCommand(boss, CommandSchema.parse({ type: "resident.save", resident: back }))).state!.residents.find((r) => r.name === back.name)!.id;
    await runCommand(boss, { type: "resident.invite", residentId: id });
    const old = await signIn(mail("r6"));
    // Another organisation can't take the account, and nobody can by typing the address.
    await expect(inviteColleague(b, mail("r6"))).rejects.toThrow("error.emailTaken");
    await expect(acceptInvitation(token(await inviteManager(b, mail("r6"))), PASSWORD, null)).rejects.toThrow("error.emailTaken");
    await pool().query("delete from property_manager.invitations where org_id = $1", [b]);
    await runCommand(boss, { type: "contractor.save", contractor: { name: "Typed Co", trades: ["general"], gasCertified: false, roundTheClock: false, hourlyRate: 50 } });
    const typed = (await readState(a)).state.contractors.at(-1)!.id;
    await expect(acceptInvitation(token((await invitePerson(a, "contractor", typed)).url), PASSWORD, mail("r6"))).rejects.toThrow("error.emailTaken");

    await acceptInvitation(token((await invitePerson(a, "tenant", id)).url), "a brand new password", null);
    expect(await memberOf(old)).toBeNull(); // the old session ended
    expect(await memberOf(await signIn(mail("r6"), "a brand new password"))).toMatchObject({ actor: { role: "tenant", id } });
    // In use again, so it can't be taken a second time.
    await expect(inviteColleague(a, mail("r6"))).rejects.toThrow("error.emailTaken");
    await expect(acceptInvitation("made-up", PASSWORD, null)).rejects.toThrow("auth.badInvite");
  });

  it("shows who can manage and takes access away, but never from the last one", async () => {
    await expect(listTeam(noor)).rejects.toThrow("error.forbidden");
    await expect(removeColleague(noor, boss.actor.id)).rejects.toThrow("error.forbidden");
    await expect(removeColleague(boss, boss.actor.id)).rejects.toThrow("error.lastManager");
    await expect(removeManager(mail("boss"))).rejects.toThrow("only manager");
    const invite = token((await inviteColleague(a, mail("kim"))).url);
    expect(await listTeam(boss)).toEqual([{ id: boss.actor.id, email: mail("boss"), you: true, waiting: false }, expect.objectContaining({ email: mail("kim"), waiting: true })]);
    await acceptInvitation(invite, PASSWORD, null);
    const request = await signIn(mail("kim"));
    const kim = (await memberOf(request))!;
    await expect(removeColleague(otherBoss, kim.actor.id)).rejects.toThrow("error.notFound");
    // Clicked twice: once is enough.
    const twice = await Promise.allSettled([removeColleague(boss, kim.actor.id), removeColleague(boss, kim.actor.id)]);
    expect(twice.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await memberOf(request)).toBeNull();
    expect((await pool().query(`select 1 from property_manager.account x join property_manager."user" u on u.id = x."userId" where u.email = $1`, [mail("kim")])).rowCount).toBe(0);
    expect((await pool().query("select count(*)::int as n from property_manager.session where \"userId\" = $1", [kim.userId])).rows[0].n).toBe(0);
    expect(await listTeam(boss)).toHaveLength(1);
    // An open invitation can be taken back, also from the command line.
    const second = token((await inviteColleague(a, mail("kim"))).url);
    await removeManager(mail("kim"));
    await expect(previewInvitation(second)).rejects.toThrow("auth.badInvite");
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
      expect(await stuckMail(a)).toBe(0); // one failure is nothing special
      for (let n = 0; n < 2; n++) { await later(); await deliver(); }
      expect([await stuckMail(a), await stuckMail(b)]).toEqual([1, 0]);
      // An ordinary message waits an hour at most, and is still there after a weekend.
      await pool().query("update property_manager.outbox set next_at = now() + interval '1 day' where org_id = $1", [a]);
      await runCommand(boss, { type: "invoice.create", residentId: "r1", month: "2031-07", due: "2031-07-01", lines: [{ label: "Key", cents: 900 }] });
      await pool().query("update property_manager.outbox set attempts = 70 where org_id = $1 and notice->>'alarm' is null", [a]);
      await deliver();
      const { rows: waiting } = await pool().query("select id, attempts, next_at - now() < interval '61 minutes' as soon from property_manager.outbox where org_id = $1 and notice->>'alarm' is null", [a]);
      expect(waiting).toEqual([expect.objectContaining({ attempts: 71, soon: true })]);
      await pool().query("update property_manager.outbox set attempts = 125, next_at = now() where id = $1", [waiting[0].id]);
      await deliver();
      expect((await pool().query("select 1 from property_manager.outbox where id = $1", [waiting[0].id])).rowCount).toBe(0);
      down = false;
      await later(); await deliver();
      await later(); await deliver();
      expect(smtp.mails.map((m) => m.to)).toEqual([[mail("boss")], [mail("boss")]]); // repeated, and never to the other organisation
      expect(smtp.mails[0].data).toContain("Subject: EMERGENCY at Molenpad 7: Possible gas leak");
      // Still nobody after 20 minutes: the backup address hears it too, also without an account.
      await runCommand(boss, { type: "settings.save", settings: { ...(await currentState(boss, -1)).state!.settings, backupEmail: "backup@example.com" } });
      await later(); await deliver();
      expect(smtp.mails[2].to).toEqual(expect.arrayContaining([mail("boss"), "backup@example.com"]));
      await runCommand(boss, { type: "ticket.acknowledge", ticketId: state!.tickets.find((t) => t.urgency === "emergency")!.id });
      await later(); await deliver();
      expect(smtp.mails).toHaveLength(3);
      expect(await waitingMail()).toBe(0);
      // In the renter's own language, once.
      await runCommand(boss, { type: "invoice.remind", invoiceId: "F-2003" });
      await Promise.all([deliver(), deliver()]);
      expect(smtp.mails).toHaveLength(4);
      expect(smtp.mails[3].to).toEqual([mail("r3")]);
      expect(smtp.mails[3].data).toContain("Herinnering");
      expect(smtp.mails[3].data).toContain("lang=3Dnl"); // the link opens the app in Dutch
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

  it("keeps files for the people who may see the document", async () => {
    const pdf = Buffer.from("%PDF-1.7 a lease");
    await expect(storeFile(as(a, "owner", "o1"), pdf)).rejects.toThrow("error.forbidden");
    await expect(storeFile(boss, Buffer.from("<html><script>"))).rejects.toThrow("error.file");
    await expect(storeFile(boss, null)).rejects.toThrow("error.file");
    const file = await storeFile(boss, pdf);
    expect(file).toMatchObject({ mime: "application/pdf", size: pdf.length });
    await expect(readFile(boss, file.id)).rejects.toThrow("error.notFound"); // not part of anything yet
    const document = { name: "Lease", kind: "lease" as const, residentId: "r1", shared: false, sign: false, file };
    const saved = (await runCommand(boss, CommandSchema.parse({ type: "document.save", document }))).state!.documents[0];
    expect((await readFile(boss, file.id)).bytes.equals(pdf)).toBe(true);
    await expect(readFile(noor, file.id)).rejects.toThrow("error.notFound");
    await runCommand(boss, { type: "document.save", document: { ...document, id: saved.id, shared: true } });
    expect((await readFile(noor, file.id)).mime).toBe("application/pdf");
    for (const stranger of [as(a, "tenant", "r2"), as(a, "contractor", "c1"), as(a, "owner", "o1"), otherBoss, as(b, "tenant", "r1")]) await expect(readFile(stranger, file.id)).rejects.toThrow("error.notFound");
    expect((await inOrg(b, (db) => db.query("select 1 from property_manager.files"))).rowCount).toBe(0);

    // Nothing refers to it any more: it goes after a day, and files in use stay.
    const loose = await storeFile(boss, pdf);
    await pool().query("update property_manager.files set created_at = now() - interval '2 days' where org_id = $1", [a]);
    await cleanFiles(a);
    const left = (await pool().query("select id from property_manager.files where org_id = $1", [a])).rows.map((r) => r.id);
    expect(left).toContain(file.id);
    expect(left).not.toContain(loose.id);
  });

  it("keeps the files of a repair, and shows a quote only to the office and its contractor", async () => {
    const pdf = Buffer.from("%PDF-1.7 a quote");
    const id = (await runCommand(noor, { type: "ticket.start", text: "The tap in the bathroom drips" })).state!.tickets[0].id;
    const vries = as(a, "contractor", "c1");
    await runCommand(boss, { type: "ticket.log", homeId: "h1", description: "Tap", trade: "plumbing", urgency: "routine", roomId: "bathroom" });
    const job = (await readState(a)).state.tickets.find((t) => t.homeId === "h1" && t.status === "awaiting_approval")!.id;
    await runCommand(boss, { type: "ticket.offer", ticketId: job, contractorId: "c1" });
    const quote = await storeFile(vries, pdf);
    await expect(readFile(vries, quote.id)).rejects.toThrow("error.notFound"); // not part of anything yet
    await runCommand(vries, CommandSchema.parse({ type: "ticket.attach", ticketId: job, name: "Quote", file: quote }));
    for (const who of [boss, vries]) expect((await readFile(who, quote.id)).bytes.equals(pdf)).toBe(true);
    for (const stranger of [noor, as(a, "contractor", "c2"), as(a, "owner", "o1"), otherBoss]) await expect(readFile(stranger, quote.id)).rejects.toThrow("error.notFound");
    await expect(runCommand(vries, { type: "ticket.attach", ticketId: id, name: "x", file: quote })).rejects.toThrow("error.forbidden");
    // Cleaning up leaves it, until it is removed from the repair.
    const old = () => pool().query("update property_manager.files set created_at = now() - interval '2 days' where org_id = $1", [a]);
    await old();
    await cleanFiles(a);
    expect((await readFile(boss, quote.id)).mime).toBe("application/pdf");
    const attachmentId = (await readState(a)).state.tickets.find((t) => t.id === job)!.files![0].id;
    await runCommand(boss, { type: "ticket.detach", ticketId: job, attachmentId });
    await cleanFiles(a);
    expect((await pool().query("select 1 from property_manager.files where org_id = $1 and id = $2", [a, quote.id])).rowCount).toBe(0);
  });

  it("gives the model a photo from earlier, and says who answered", async () => {
    await new Promise<void>((r) => fakeAi.listen(0, r));
    const asked: string[] = [];
    fakeAi.on("request", (req) => { let body = ""; req.on("data", (c: Buffer) => (body += c)); req.on("end", () => asked.push(JSON.stringify(JSON.parse(body).messages.at(-1)))); });
    vi.stubEnv("ANTHROPIC_BASE_URL", `http://localhost:${(fakeAi.address() as { port: number }).port}`);
    vi.stubEnv("ANTHROPIC_API_KEY", "test");
    const quiet = [vi.spyOn(console, "error"), vi.spyOn(console, "info")].map((s) => s.mockImplementation(() => {}));
    const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(90, 7)]).toString("base64");
    try {
      const first = (await runCommand(noor, { type: "ticket.start", text: "", photo: `data:image/jpeg;base64,${jpg}` })).state!.tickets[0];
      expect(first.messages.at(-1)).toMatchObject({ text: "Model: hello", by: "model" });
      const say = async (text: string) => (await runCommand(noor, { type: "ticket.say", ticketId: first.id, text })).state!.tickets.find((t) => t.id === first.id)!.messages.at(-1);
      expect(await say("My shower drips")).toMatchObject({ by: "model" });
      expect(asked).toHaveLength(2);
      for (const body of asked) expect(body).toContain(jpg);
      expect(await say("are you overloaded")).toMatchObject({ by: "failed" });
      vi.stubEnv("AI_DAILY_LIMIT", "0");
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      expect(await say("Since today")).toMatchObject({ by: "limit" });
      expect(warn).toHaveBeenCalledTimes(1);
      warn.mockRestore();
    } finally {
      quiet.forEach((s) => s.mockRestore());
      vi.stubEnv("ANTHROPIC_API_KEY", "");
      vi.stubEnv("AI_DAILY_LIMIT", "");
      fakeAi.close();
    }
  });

  it("keeps pictures out of the records, for the people who may see them", async () => {
    const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(900, 7)]);
    const photo = `data:image/jpeg;base64,${jpg.toString("base64")}`;
    const { state } = await runCommand(noor, { type: "ticket.start", text: "The tap in the bathroom drips", photo });
    const ticket = state!.tickets[0];
    const url = ticket.messages.find((m) => m.photo)!.photo!;
    expect(url).toMatch(/^\/api\/files\/[\w-]{36}$/);
    const id = url.split("/")[3];
    expect((await readFile(noor, id)).bytes.equals(jpg)).toBe(true);
    expect((await readFile(boss, id)).mime).toBe("image/jpeg");
    for (const stranger of [as(a, "tenant", "r2"), as(a, "contractor", "c1"), as(a, "owner", "o1"), otherBoss]) await expect(readFile(stranger, id)).rejects.toThrow("error.notFound");
    // A plan, and a picture that an older version kept in the record itself.
    await runCommand(boss, { type: "home.plan", homeId: "h1", image: photo });
    await pool().query("update property_manager.records set data = jsonb_set(data, '{planImage}', to_jsonb($2::text)) where org_id = $1 and kind = 'homes' and id = 'h2'", [a, photo]);
    await runCommand(boss, { type: "task.save", task: { title: "Check the roof", due: "2031-01-01", repeat: "none" } });
    const { rows } = await pool().query("select id from property_manager.records where org_id = $1 and data::text like '%base64%'", [a]);
    expect(rows).toEqual([]);
    const plan = (await readState(a)).state.homes.find((h) => h.id === "h2")!.planImage!.split("/")[3];
    // Cleaning up leaves everything that is in use.
    await pool().query("update property_manager.files set created_at = now() - interval '2 days' where org_id = $1", [a]);
    await cleanFiles(a);
    expect((await readFile(boss, plan)).bytes.equals(jpg)).toBe(true);
    expect((await readFile(boss, id)).bytes.equals(jpg)).toBe(true);
    await runCommand(boss, { type: "home.plan", homeId: "h2", image: null });
    await cleanFiles(a);
    expect((await pool().query("select 1 from property_manager.files where org_id = $1 and id = $2", [a, plan])).rowCount).toBe(0);
  });

  it("records an online payment once, and trusts only the provider", async () => {
    const provider = await fakePay();
    vi.stubEnv("MOLLIE_API_KEY", "test_key");
    vi.stubEnv("MOLLIE_API_URL", provider.url);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { state } = await runCommand(boss, { type: "invoice.create", residentId: "r1", month: "2031-05", due: "2031-05-01", lines: [{ label: "Key", cents: 1995 }] });
      const id = state!.invoices[0].id;
      const now = async () => (await readState(a)).state.invoices.find((i) => i.id === id)!;
      await expect(startPayment(as(a, "tenant", "r2"), id)).rejects.toThrow("error.notFound");
      await expect(startPayment(boss, id)).rejects.toThrow("error.forbidden");
      expect((await startPayment(noor, id)).url).toContain("/checkout/");
      const p = [...provider.payments.values()][0];
      expect(p).toMatchObject({ amount: { currency: "EUR", value: "19.95" }, webhookUrl: "http://localhost/api/payments/webhook", metadata: { org: a, invoiceId: id } });
      await settlePayment(p.id); // still open
      await settlePayment("tr_unknown");
      await settlePayment("../orders");
      expect(balanceOf(await now())).toBe(1995);
      provider.pay(p.id);
      await Promise.all([settlePayment(p.id), settlePayment(p.id), settlePayment(p.id)]);
      expect((await now()).payments).toHaveLength(1);
      expect(await now()).toMatchObject({ status: "paid" });
      await expect(startPayment(noor, id)).rejects.toThrow("error.status");
      // Part goes back, the provider says so twice, and then the bank takes the rest.
      provider.pay(p.id, { amountRefunded: { currency: "EUR", value: "5.00" } });
      await Promise.all([settlePayment(p.id), settlePayment(p.id)]);
      expect((await now()).payments!.map((x) => x.cents)).toEqual([1995, -500]);
      expect(await now()).toMatchObject({ status: "open" });
      provider.pay(p.id, { amountChargedBack: { currency: "EUR", value: "14.95" } });
      await settlePayment(p.id);
      expect(balanceOf(await now())).toBe(1995);
      // Taken off by a manager: it stays off, whatever is reported afterwards.
      await runCommand(boss, { type: "payment.remove", invoiceId: id, paymentId: (await now()).payments![0].id });
      provider.pay(p.id, { amountRefunded: undefined, amountChargedBack: undefined });
      await settlePayment(p.id);
      expect(await now()).toMatchObject({ payments: [], status: "open" });
      vi.stubEnv("MOLLIE_API_KEY", "wrong");
      await expect(settlePayment(p.id)).rejects.toThrow("error.payment"); // so the provider tries again
      vi.stubEnv("MOLLIE_API_KEY", "");
      await expect(startPayment(noor, id)).rejects.toThrow("error.forbidden");
    } finally {
      provider.close();
      error.mockRestore();
    }
  });

  it("resets a password and ends old sessions", async () => {
    const request = await signIn(mail("boss"));
    await acceptInvitation(token(await resetLink(mail("boss"))), "another long password", null);
    expect(await memberOf(request)).toBeNull();
    expect((await auth().api.signInEmail({ body: { email: mail("boss"), password: PASSWORD }, asResponse: true })).status).toBe(401);
    expect((await memberOf(await signIn(mail("boss"), "another long password")))?.org).toBe(a);
  });
});

describe("limits", () => {
  it("stops guessing one password from many places, and starts again later", () => {
    const now = Date.now();
    for (let n = 0; n < 20; n++) { expect(maySignIn("x@example.com", now)).toBe(true); signInFailed("x@example.com", now); }
    expect(maySignIn("x@example.com", now)).toBe(false);
    expect(maySignIn("y@example.com", now)).toBe(true);
    expect(maySignIn("x@example.com", now + 16 * 60_000)).toBe(true);
  });
  it("stops one account from filling the database", () => {
    const now = Date.now();
    for (let n = 0; n < 40; n++) expect(mayAct("p", true, now)).toBe(true);
    expect(mayAct("p", true, now)).toBe(false);
    expect(mayAct("p", false, now)).toBe(true);
    expect(mayAct("p", true, now + 25 * 3600_000)).toBe(true);
  });
});

describe("file check", () => {
  it("knows a file by its first bytes, not by its name", () => {
    expect(typeOf(Buffer.from("%PDF-1.4"))).toBe("application/pdf");
    expect(typeOf(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(typeOf(Buffer.from("RIFF1234WEBPVP8 "))).toBe("image/webp");
    for (const bad of ["", "<svg onload=x>", "<!DOCTYPE html>", "PK zip", " %PDF-"]) expect(typeOf(Buffer.from(bad))).toBeNull();
  });
});

describe("command check", () => {
  it("refuses unknown commands and wrong shapes", () => {
    expect(CommandSchema.safeParse({ type: "org.delete" }).success).toBe(false);
    expect(CommandSchema.safeParse({ type: "ticket.reply", ticketId: "T-1", text: { k: "agent.sent" } }).success).toBe(false);
    expect(CommandSchema.safeParse({ type: "ticket.submit", ticketId: "T-1" }).success).toBe(true);
  });
});
