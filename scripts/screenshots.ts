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

  let page = await open(1280, 800, "manager");
  await page.getByRole("heading", { level: 1 }).waitFor();
  await quiet(page);
  await save(page, "overview", 1920);

  await page.goto(`${SITE}/dashboard/admin/invoices`);
  await page.getByRole("button", { name: t("bank.open") }).click();
  await page.getByRole("button", { name: t("imp.sample") }).click();
  await quiet(page);
  await save(page.getByRole("dialog"), "bank", 1200);

  page = await open(1000, 800, "owner");
  await page.goto(`${SITE}/dashboard/owner/statement?id=S-90`);
  await page.getByRole("heading", { level: 1 }).waitFor();
  await quiet(page);
  const box = (await page.locator("#content").boundingBox())!;
  await save(page, "statement", 1200, { x: box.x, y: box.y, width: box.width, height: Math.min(560, 800 - box.y) });

  page = await open(390, 780, "tenant");
  await chat(page, "starter.leak");
  await chat(page, "topic.leak.fine");
  await page.getByRole("button", { name: t("chat.sendRequest") }).waitFor();
  await quiet(page);
  await save(page, "phone", 520);

  page = await open(1280, 1000, "tenant");
  await chat(page, "starter.leak");
  await chat(page, "topic.leak.fine");
  await chat(page, "chat.sendRequest");
  await page.getByTestId("demo-bar").getByRole("button", { name: t("demo.go") }).click();
  const card = page.locator('[data-slot="card"]', { hasText: t("assign.best") });
  await card.scrollIntoViewIfNeeded();
  await quiet(page);
  await save(card, "assign", 1200);

  page = await open(1100, 900, "tenant");
  await chat(page, "starter.gas");
  const steps = page.locator('[role="log"] ol').last();
  await steps.waitFor();
  await quiet(page);
  const log = (await page.locator('[role="log"]').boundingBox())!;
  const end = (await steps.boundingBox())!;
  await save(page, "safety", 1200, { x: log.x, y: log.y, width: Math.min(log.width, 680), height: end.y + end.height + 36 - log.y });
}

async function banner() {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 640 } })).newPage();
  await page.goto(SITE);
  const src = await page.locator("main img").first().getAttribute("src");
  const { hero, facts } = COPY.en;
  await page.evaluate(({ src, h, facts }) => {
    document.body.innerHTML = `<div style="width:1280px;height:640px;overflow:hidden;position:relative;background:#003f5c;color:#fff;box-sizing:border-box;padding:84px 0 0 72px">
      <div style="width:470px"><div style="font-size:24px;font-weight:600;opacity:.9">Open Property Manager</div><div style="font-size:54px;line-height:1.06;font-weight:700;letter-spacing:-.02em;margin-top:26px">${h}</div><div style="font-size:23px;line-height:1.45;margin-top:26px;opacity:.9">Repairs, rent, contractors and owner statements. Free and open source.</div><div style="font-size:19px;margin-top:34px;opacity:.8">${facts.slice(0, 1)} · PostgreSQL · EN, NL, TR</div></div>
      <img src="${src}" style="position:absolute;left:610px;top:88px;width:940px;max-width:none;height:auto;border-radius:14px;box-shadow:0 24px 60px rgba(0,0,0,.4)"></div>`;
  }, { src, h: hero.h, facts });
  await page.waitForTimeout(700);
  await page.screenshot({ path: "public/social.png" });
}

async function main() {
  browser = await chromium.launch({ channel: "chrome" });
  // The banner uses the picture on the website, so build again after new pictures first.
  if (process.argv.includes("--banner")) await banner();
  else await Promise.all((["en", "nl", "tr"] as const).map(take));
}
main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(async () => { await browser?.close(); rmSync(tmp, { recursive: true }); });
