import nodemailer, { type Transporter } from "nodemailer";
import type { PoolClient } from "pg";
import type { Notice } from "@/core/notices";
import type { Lang, Role, Text } from "@/core/types";
import { say } from "@/i18n/catalog";
import { json } from "./db/json";
import { pool, transaction } from "./db/pool";

/**
 * Email through any SMTP server. Messages are stored in the same transaction as
 * the change they are about, and sent afterwards: a mail server that is down
 * never blocks the app and never loses a message.
 */
export const mailOn = () => Boolean(process.env.SMTP_URL && process.env.MAIL_FROM);

/** Later and later, then every hour: together about five days, so a mail server can be down for a weekend. */
const MAX_ATTEMPTS = 126;
const LONGEST_WAIT = 60;
/** An emergency is sent again every 10 minutes, for at most 2 hours, until someone takes over. */
const ALARM_MINUTES = 10;
/** After this many without anyone taking over, the backup address hears it too. */
const ALARMS_ALONE = 2;
const MAX_ALARMS = 12;

let transport: { url: string; mailer: Transporter } | undefined;
const mailer = () => {
  const url = process.env.SMTP_URL!;
  if (transport?.url !== url) transport = { url, mailer: nodemailer.createTransport(url, { connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000 } as object) };
  return transport!.mailer;
};

/** An address in the app. It opens in Dutch for someone who reads Dutch: their browser may never have been here. */
export function link(path: string, lang: Lang) {
  const url = new URL(`${process.env.APP_URL?.replace(/\/$/, "")}${path}`);
  if (lang !== "en") url.searchParams.set("lang", lang);
  return url.href;
}
export const officeLang = (): Lang => (["en", "nl"] as const).find((l) => l === process.env.MAIL_LANG) ?? "en";

export async function queue(db: PoolClient, org: string, notices: Notice[]) {
  if (!mailOn() || !notices.length) return;
  await db.query(
    `insert into property_manager.outbox (org_id, role, person_id, notice)
     select $1, r.role, r.person_id, r.notice from jsonb_to_recordset($2::jsonb) as r (role text, person_id text, notice jsonb)`,
    [org, json(notices.map((n) => ({ role: n.to.role, person_id: n.to.id ?? null, notice: n })))],
  );
}

type Row = { id: string; org_id: string; role: Role; person_id: string | null; notice: Notice; attempts: number; alarms: number };

/** Addresses as they are now. Someone who moved out still hears about what is left, when they can sign in to see it. */
async function recipients(db: PoolClient, row: Row): Promise<{ to: string[]; lang: Lang }> {
  if (row.role === "tenant") {
    const { rows } = await db.query<{ email: string; lang: Lang }>(
      `select data->>'email' as email, data->>'lang' as lang from property_manager.records r
       where org_id = $1 and kind = 'residents' and id = $2 and (data->>'status' = 'active'
         or (data->>'status' = 'moved_out' and exists (select 1 from property_manager.members m where m.org_id = r.org_id and m.role = 'tenant' and m.person_id = r.id)))`, [row.org_id, row.person_id]);
    return { to: rows.map((r) => r.email), lang: rows[0]?.lang ?? "en" };
  }
  const { rows } = await db.query<{ email: string }>(
    `select u.email from property_manager.members m join property_manager."user" u on u.id = m.user_id
     where m.org_id = $1 and m.role = $2 and ($3::text is null or m.person_id = $3)`, [row.org_id, row.role, row.person_id]);
  return { to: rows.map((r) => r.email), lang: officeLang() };
}

async function sendMail(to: string[], subject: string, text: string) {
  // Colleagues do not need each other's address, and a renter never sees one.
  await mailer().sendMail({ from: process.env.MAIL_FROM, ...(to.length === 1 ? { to } : { to: process.env.MAIL_FROM, bcc: to }), subject: subject.replace(/\s+/g, " "), text });
}

/** Sends one message. Returns false when nothing is waiting. Several servers can run this at once. */
const sendNext = () =>
  transaction(async (db) => {
    const { rows } = await db.query<Row>(
      `select id, org_id, role, person_id, notice, attempts, alarms from property_manager.outbox where next_at <= now()
       order by (notice->>'alarm') is null, id limit 1 for update skip locked`);
    const row = rows[0];
    if (!row) return false;
    const drop = () => db.query("delete from property_manager.outbox where id = $1", [row.id]);
    const { alarm } = row.notice;
    if (alarm && (row.alarms > 0 || row.attempts > 0)) {
      const waiting = await db.query("select 1 from property_manager.records where org_id = $1 and kind = 'tickets' and id = $2 and data->>'acknowledged' = 'false' and data->>'status' <> 'closed'", [row.org_id, alarm]);
      if (!waiting.rowCount) { await drop(); return true; }
    }
    const org = await db.query<{ name: string; backup: string | null }>("select settings->>'orgName' as name, settings->>'backupEmail' as backup from property_manager.orgs where id = $1", [row.org_id]);
    const { to, lang } = await recipients(db, row);
    const backup = org.rows[0]?.backup;
    if (alarm && backup && !to.includes(backup) && (row.alarms >= ALARMS_ALONE || !to.length)) to.push(backup);
    if (!to.length) { await drop(); return true; }
    const t = (text: Text) => say(text, lang);
    try {
      await sendMail(to, t(row.notice.subject), `${t(row.notice.body)}\n\n${link(row.notice.path, lang)}\n\n${org.rows[0]?.name ?? ""}`);
      if (alarm && row.alarms + 1 < MAX_ALARMS) await db.query("update property_manager.outbox set alarms = alarms + 1, attempts = 0, next_at = now() + make_interval(mins => $2) where id = $1", [row.id, ALARM_MINUTES]);
      else await drop();
    } catch (e) {
      console.error(`email failed: ${(e as { code?: string }).code ?? "error"} (attempt ${row.attempts + 1})`);
      // An emergency keeps trying every minute; other messages wait longer each time.
      if (!alarm && row.attempts + 1 >= MAX_ATTEMPTS) await drop();
      else await db.query("update property_manager.outbox set attempts = attempts + 1, next_at = now() + make_interval(mins => $2) where id = $1", [row.id, alarm ? 1 : Math.min(2 ** Math.min(row.attempts, 10), LONGEST_WAIT)]);
    }
    return true;
  });

let running: Promise<void> | undefined;
/** Sends everything that is due. One run at a time per server. */
export function deliver(): Promise<void> {
  if (!mailOn()) return Promise.resolve();
  return (running ??= (async () => {
    for (let n = 0; n < 200 && (await sendNext()); n++);
  })()
    .catch((e: { code?: string }) => console.error(`email queue failed: ${e.code ?? "error"}`))
    .finally(() => (running = undefined)));
}

/** An invitation is a personal link: it is sent straight away and never stored. */
export async function mailInvitation(email: string, orgName: string, url: string, lang: Lang): Promise<boolean> {
  if (!mailOn()) return false;
  try {
    await sendMail([email], say({ k: "mail.invite", p: { org: orgName } }, lang), `${say({ k: "mail.inviteText", p: { org: orgName } }, lang)}\n\n${url}\n\n${orgName}`);
    return true;
  } catch (e) {
    console.error(`invitation email failed: ${(e as { code?: string }).code ?? "error"}`);
    return false;
  }
}

export const waitingMail = async () => Number((await pool().query("select count(*) as n from property_manager.outbox")).rows[0].n);

/** Messages of one organisation that failed several times in a row, so a manager finds out that email does not work. */
export const stuckMail = async (org: string) => (mailOn() ? Number((await pool().query("select count(*) as n from property_manager.outbox where org_id = $1 and attempts >= 3", [org])).rows[0].n) : 0);
