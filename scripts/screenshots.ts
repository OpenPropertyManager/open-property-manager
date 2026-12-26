import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Browser, type Locator, type Page } from "@playwright/test";
import type { Lang } from "@/core/types";
import { say, type Key } from "@/i18n/catalog";
import { COPY } from "@/site/content";

/**
 * Makes the pictures of the website, the README and the social banner from the
 * demo itself, so they show what the app really does.
 *
 *   npm run build && npx next start -p 43390     in one terminal
 *   npx tsx scripts/screenshots.ts               in another; needs `cwebp`
 */
const SITE = process.env.DEMO_URL ?? "http://localhost:43390";
const tmp = mkdtempSync(join(tmpdir(), "shots-"));
let browser: Browser;

async function take(lang: Lang) {
  const t = (k: Key) => say({ k }, lang);
  const open = async (width: number, height: number, role: string) => {
    const page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, reducedMotion: "reduce" })).newPage();
    await page.goto(`${SITE}/demo?lang=${lang}`);
    await page.getByTestId(`role-${role}`).click();
    await page.locator("#content").waitFor();
    return page;
  };
  const save = async (target: Page | Locator, name: string, width: number, clip?: { x: number; y: number; width: number; height: number }) => {
    const png = join(tmp, `${lang}-${name}.png`);
    await (clip ? (target as Page).screenshot({ path: png, clip }) : target.screenshot({ path: png }));
    execFileSync("cwebp", ["-quiet", "-q", "84", "-resize", String(width), "0", png, "-o", `src/site/shots/${lang}/${name}.webp`]);
  };
  const chat = (page: Page, k: Key) => page.locator("#content").getByRole("button", { name: t(k) }).click();
  const quiet = (page: Page) => page.waitForTimeout(500);

  /** The page below the header, cut off at a height. */
  const content = async (page: Page, name: string, small: boolean, height: number) => {
    await page.getByRole("heading", { level: 1 }).first().waitFor();
    await quiet(page);
    const box = (await page.locator("#content").boundingBox())!;
    await save(page, small ? `${name}-small` : name, small ? 780 : 1200, small ? { x: 0, y: box.y, width: 390, height } : { x: box.x, y: box.y, width: box.width, height });
  };

  const start = await open(1280, 800, "manager");
  await start.getByRole("heading", { level: 1 }).waitFor();
  await quiet(start);
  await save(start, "overview", 1920);

  const chatting = await open(390, 780, "tenant");
  await chat(chatting, "starter.leak");
  await chat(chatting, "topic.leak.fine");
  await chatting.getByRole("button", { name: t("chat.sendRequest") }).waitFor();
  await quiet(chatting);
  await save(chatting, "phone", 780);

  // Everything else twice: for a wide screen, and as it looks on a phone.
  for (const small of [false, true]) {
    const size = (width: number, height: number) => (small ? ([390, 1400] as const) : ([width, height] as const));
    const name = (n: string) => (small ? `${n}-small` : n);

    let page = await open(...size(1280, 800), "manager");
    await page.goto(`${SITE}/dashboard/admin/invoices`);
    await page.getByRole("button", { name: t("bank.open") }).click();
    await page.getByRole("button", { name: t("imp.sample") }).click();
    await quiet(page);
    const dialog = (await page.getByRole("dialog").boundingBox())!;
    await (small ? save(page, "bank-small", 780, { ...dialog, height: Math.min(560, dialog.height) }) : save(page.getByRole("dialog"), "bank", 1200));

    page = await open(...size(1000, 800), "owner");
    await page.goto(`${SITE}/dashboard/owner/statement?id=S-90`);
    await content(page, "statement", small, 560);

    page = await open(...size(1000, 900), "tenant");
    await page.goto(`${SITE}/dashboard/documents/view?id=D-3`);
    await content(page, "sign", small, 640);

    page = await open(...size(1000, 900), "manager");
    await page.goto(`${SITE}/dashboard/admin/inspections`);
    await page.getByRole("button", { name: t("insp.new") }).click();
    await page.locator("#homeId").selectOption("h1");
    await page.locator("#kind").selectOption("out");
    await page.getByRole("button", { name: t("insp.start") }).click();
    const conditions = page.locator("fieldset");
    await conditions.nth(1).waitFor();
    await conditions.nth(0).getByText(t("cond.good"), { exact: true }).click();
    await conditions.nth(1).getByText(t("cond.bad"), { exact: true }).click();
    await content(page, "inspect", small, 640);

    page = await open(...size(1280, 800), "manager");
    await page.goto(`${SITE}/dashboard/admin/tickets/view?id=T-100`);
    await page.getByRole("button", { name: new RegExp(`^${t("smp.quote")}`) }).click();
    await page.getByTestId("pdf-page-1").locator("canvas").waitFor();
    await quiet(page);
    const paper = (await page.getByRole("dialog").boundingBox())!;
    await save(page, name("quote"), small ? 780 : 1200, { ...paper, height: Math.min(560, paper.height) });

    page = await open(...size(1000, 1100), "tenant");
    await page.evaluate(() => localStorage.setItem("property-manager-actor", JSON.stringify({ role: "tenant", id: "r2" })));
    await page.goto(`${SITE}/dashboard/chat?ticket=T-100`);
    await page.locator('[role="log"] img').first().waitFor();
    await quiet(page);
    await page.evaluate(() => { window.scrollTo(0, 0); document.querySelector('[role="log"]')!.scrollTop = 0; });
    await quiet(page);
    const talk = (await page.locator('[role="log"]').boundingBox())!;
    await save(page, name("photo"), small ? 780 : 1200, { x: talk.x, y: talk.y, width: talk.width, height: Math.min(small ? 640 : 560, talk.height) });

    page = await open(...size(1280, 1000), "tenant");
    await chat(page, "starter.leak");
    await chat(page, "topic.leak.fine");
    await chat(page, "chat.sendRequest");
    await page.getByTestId("demo-bar").getByRole("button", { name: t("demo.go") }).click();
    const card = page.locator('[data-slot="card"]', { hasText: t("assign.best") });
    await card.scrollIntoViewIfNeeded();
    await quiet(page);
    const area = (await card.boundingBox())!;
    await (small ? save(page, "assign-small", 780, { ...area, height: Math.min(560, area.height, 1400 - area.y) }) : save(card, "assign", 1200));

    page = await open(...size(1000, 900), "tenant");
    await chat(page, "starter.gas");
    const steps = page.locator('[role="log"] ol').last();
    await steps.waitFor();
    await quiet(page);
    const log = (await page.locator('[role="log"]').boundingBox())!;
    const end = (await steps.locator("..").boundingBox())!;
    await save(page, name("safety"), small ? 780 : 1200, { x: log.x, y: log.y, width: log.width, height: end.y + end.height + 14 - log.y });
  }
}

async function banner() {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 640 } })).newPage();
  await page.goto(SITE);
  const src = await page.locator("main img").first().getAttribute("src");
  const { hero, facts } = COPY.en;
  await page.evaluate(({ src, h, facts }) => {
    document.body.innerHTML = `<div style="width:1280px;height:640px;overflow:hidden;position:relative;background:#0f1729;color:#fff;box-sizing:border-box;padding:84px 0 0 72px">
      <div style="width:470px"><div style="font-size:24px;font-weight:600;opacity:.9">Open Property Manager</div><div style="font-size:54px;line-height:1.06;font-weight:700;letter-spacing:-.02em;margin-top:26px">${h}</div><div style="font-size:23px;line-height:1.45;margin-top:26px;opacity:.9">Repairs, rent, contractors and owner statements. Free and open source.</div><div style="font-size:19px;margin-top:34px;opacity:.8">${facts.slice(0, 1)} · PostgreSQL · EN, NL</div></div>
      <img src="${src}" style="position:absolute;left:610px;top:88px;width:940px;max-width:none;height:auto;border-radius:14px;box-shadow:0 24px 60px rgba(0,0,0,.4)"></div>`;
  }, { src, h: hero.h, facts });
  await page.waitForTimeout(700);
  await page.screenshot({ path: "public/social.png" });
}

async function main() {
  browser = await chromium.launch({ channel: "chrome" });
  // The banner uses the picture on the website, so build again after new pictures first.
  if (process.argv.includes("--banner")) await banner();
  else await Promise.all((["en", "nl"] as const).map(take));
}
main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(async () => { await browser?.close(); rmSync(tmp, { recursive: true }); });
