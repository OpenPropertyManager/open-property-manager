import { expect, test, type Page } from "@playwright/test";

/** What people do on a phone, on a phone. Runs with a touch screen of 412 pixels wide. */
async function as(page: Page, role: string) {
  await page.goto("/demo");
  await page.getByTestId(`role-${role}`).tap();
  await page.locator("#content h1").first().waitFor();
}
const bar = (page: Page) => page.getByRole("navigation", { name: "Main menu" });

test("the tab bar and More lead everywhere", async ({ page }) => {
  await as(page, "manager");
  await bar(page).getByRole("link", { name: "Invoices" }).tap();
  await expect(page.getByRole("heading", { name: "Invoices", level: 1 })).toBeVisible();
  await expect(bar(page).getByRole("link", { name: "Invoices" })).toHaveAttribute("aria-current", "page");
  await bar(page).getByRole("button", { name: "More" }).tap();
  await page.getByRole("link", { name: "Inspections" }).tap();
  await expect(page.getByRole("heading", { name: "Inspections", level: 1 })).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("a conversation fills the screen and keeps the newest message in sight", async ({ page }) => {
  await as(page, "tenant");
  await page.locator("#content").getByRole("button", { name: "Water is dripping under my kitchen sink" }).tap();
  await expect(bar(page)).toBeHidden();
  await page.getByRole("button", { name: "About the same" }).tap();
  const send = page.getByRole("button", { name: "Send to manager" });
  await expect(send).toBeInViewport();
  await expect(page.getByLabel("Message the AI agent...")).toBeInViewport();
  // Not hidden behind the message box.
  const room = async () => (await page.getByLabel("Message the AI agent...").boundingBox())!.y - (await send.evaluate((e) => e.getBoundingClientRect().bottom));
  await expect.poll(room).toBeGreaterThan(8);
  // The header stays at the very top.
  expect(await page.locator("header").first().evaluate((e) => Math.round(e.getBoundingClientRect().top))).toBe(0);
  await send.tap();
  await expect(page.getByText("Request T-105 is with your manager")).toBeInViewport();
  await page.getByRole("link", { name: "View past tickets" }).first().tap();
  await expect(bar(page)).toBeVisible();
});

test("a conversation with photos opens at the newest message", async ({ page }) => {
  await as(page, "tenant");
  await page.evaluate(() => localStorage.setItem("property-manager-actor", JSON.stringify({ role: "tenant", id: "r2" })));
  await page.goto("/dashboard/chat?ticket=T-100");
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - innerHeight - scrollY)).toBeLessThan(4);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.reload();
  await expect.poll(() => page.getByRole("log").evaluate((e) => e.scrollHeight - e.clientHeight - e.scrollTop)).toBeLessThan(40);
});

test("a bank file can be matched without scrolling sideways", async ({ page }) => {
  await as(page, "manager");
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/dashboard/admin/invoices");
  await page.getByRole("button", { name: "Import bank statement" }).tap();
  await page.getByRole("button", { name: "Use sample data" }).tap();
  const list = page.getByRole("region", { name: "Import a bank statement" });
  await expect(list.locator("select").first()).toBeVisible();
  // The heading row is there for screen readers only, one pixel wide.
  expect(await list.evaluate((e) => [e, ...e.querySelectorAll("*")].filter((x) => x.clientWidth > 1 && x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).overflowX !== "visible" && x.tagName !== "SELECT").map((x) => x.outerHTML.slice(0, 120)))).toEqual([]);
});

test("the buttons of a long form stay in sight", async ({ page }) => {
  await as(page, "manager");
  await page.goto("/dashboard/admin/documents");
  await page.getByRole("button", { name: "Write from a template" }).tap();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("button", { name: "Save" })).toBeInViewport({ ratio: 1 });
  await sheet.getByText("not legal advice", { exact: false }).scrollIntoViewIfNeeded();
  await expect(sheet.getByRole("button", { name: "Save" })).toBeInViewport({ ratio: 1 });
  const box = (await sheet.boundingBox())!;
  expect(Math.round(box.x)).toBe(0);
  expect(Math.round(box.y + box.height)).toBe(page.viewportSize()!.height);
  await sheet.getByRole("button", { name: "Save" }).tap();
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("Documents");
});

test("an inspection is done with one thumb", async ({ page }) => {
  await as(page, "manager");
  await page.goto("/dashboard/admin/inspections");
  await page.getByRole("button", { name: "New inspection" }).tap();
  await page.getByRole("dialog").getByRole("button", { name: "Start" }).tap();
  const finish = page.getByRole("button", { name: "Finish and share" });
  await expect(finish).toBeInViewport();
  for (const good of await page.getByRole("group", { name: /^Condition of/ }).getByText("Good", { exact: true }).all()) await good.tap();
  await finish.tap();
  await expect(page.getByText("Inspection finished")).toBeVisible();
});

const PAGES: Record<string, string[]> = {
  tenant: ["", "/chat", "/tickets", "/home", "/invoices", "/invoices/view?id=F-2001", "/documents", "/documents/view?id=D-3", "/profile", "/contact", "/faq"],
  manager: ["/admin", "/admin/tickets", "/admin/tickets/view?id=T-104", "/admin/residents", "/admin/homes", "/admin/homes/view?id=h1", "/admin/leases", "/admin/owners", "/admin/contractors", "/admin/invoices", "/admin/documents", "/admin/inspections", "/admin/tasks", "/admin/contact-requests", "/admin/knowledge", "/admin/settings", "/admin/settings/team", "/admin/settings/integrations", "/admin/settings/appearance"],
  contractor: ["/jobs"], owner: ["/owner", "/owner/statement?id=S-90"],
};
for (const [role, paths] of Object.entries(PAGES))
  test(`everything fits and is large enough to tap (${role})`, async ({ page }) => {
    test.setTimeout(90_000);
    const report: string[] = [];
    await as(page, role);
    // The narrowest phones, in the language with the longest words.
    await page.evaluate(() => localStorage.setItem("property-manager-lang", "nl"));
    for (const width of [320, 412]) {
      await page.setViewportSize({ width, height: 800 });
      for (const path of paths) {
        await page.goto(`/dashboard${path}`);
        await page.locator("#content h1").first().waitFor();
        report.push(...await page.evaluate((where) => {
          const found: string[] = [];
          const wide = document.documentElement.scrollWidth - window.innerWidth;
          if (wide > 0) found.push(`${where}: ${wide}px too wide`);
          for (const e of document.querySelectorAll<HTMLElement>("button, a, select, input:not([type=file]), [role=tab]")) {
            const target = e.closest("label") ?? e;
            const r = target.getBoundingClientRect();
            const style = getComputedStyle(e);
            // Links inside a sentence and things only a screen reader sees do not count.
            if (r.width < 2 || r.height < 2 || style.display === "inline" || style.visibility === "hidden" || e.closest("[aria-hidden=true]") || (target === e && e.matches(".sr-only"))) continue;
            if (r.height < 40) found.push(`${where}: ${(e.ariaLabel ?? e.textContent ?? "").trim().slice(0, 40)} is ${Math.round(r.height)}px high`);
          }
          return found;
        }, `${path || "/"} @${width}`));
      }
    }
    expect(report).toEqual([]);
  });
