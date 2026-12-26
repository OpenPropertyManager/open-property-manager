import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function manager(page: Page, look?: object) {
  await page.addInitScript((l) => {
    localStorage.setItem("property-manager-actor", JSON.stringify({ role: "manager", id: "m1" }));
    if (l && !localStorage.getItem("property-manager-look")) localStorage.setItem("property-manager-look", l);
  }, look && JSON.stringify(look));
  await page.goto("/dashboard/admin");
  await page.getByRole("heading", { level: 1 }).waitFor();
}

test("search finds a home and opens it with the keyboard", async ({ page }) => {
  await manager(page);
  await page.keyboard.press("Control+k");
  const box = page.getByRole("combobox", { name: "Search" });
  await box.fill("zzzz");
  await expect(page.getByText("Nothing found for “zzzz”.")).toBeVisible();
  await box.fill("lindengracht 42b");
  await expect(page.getByRole("option", { name: /^Noor Jansen/ })).toHaveAttribute("aria-selected", "true");
  expect((await new AxeBuilder({ page }).include("[role=dialog]").analyze()).violations).toEqual([]);
  await box.press("ArrowDown");
  await box.press("Enter");
  await expect(page.getByRole("heading", { name: "Lindengracht 42B", level: 1 })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "You are here" })).toContainText("HomesLindengracht 42B");
});

test("the bell lists what waits, and new things are made from anywhere", async ({ page }) => {
  await manager(page);
  await page.getByRole("button", { name: /^Notifications: \d+/ }).click();
  await page.getByRole("menuitem", { name: /Invoice questions to answer/ }).click();
  await expect(page.getByRole("heading", { name: "Invoices", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Create new" }).click();
  await page.getByRole("menuitem", { name: /^Home/ }).click();
  await expect(page.getByRole("dialog").getByLabel("Street")).toBeVisible();
});

test("the appearance is saved, applied before the page shows, and can be reset", async ({ page }) => {
  await manager(page);
  await page.getByRole("button", { name: "Appearance" }).click();
  const panel = page.getByRole("dialog");
  await panel.locator("label").filter({ hasText: "Violet" }).click();
  await panel.getByRole("group", { name: "Colour mode" }).locator("label").filter({ hasText: "Dark" }).click();
  await panel.locator("label").filter({ hasText: "Icons only" }).click();
  await page.reload({ waitUntil: "commit" });
  await expect(page.locator("html")).toHaveAttribute("data-accent", "violet");
  await expect(page.locator("html")).toHaveClass(/dark/);
  // With only icons, the settings pages are behind a menu.
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("menuitem", { name: "Appearance" }).click();
  await page.getByRole("button", { name: "Reset to defaults" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-accent", "blue");
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await expect(page.getByRole("link", { name: "Team & roles" })).toBeVisible();
});

const LOOKS = [
  { accent: "indigo", side: "accent" }, { accent: "violet", side: "light" }, { accent: "ocean", side: "accent", size: "large" }, { accent: "teal", side: "accent" },
  { accent: "green", side: "accent", density: "compact" }, { accent: "orange", side: "accent", size: "small" }, { accent: "pink", side: "accent", menu: "collapsed" }, { accent: "blue", side: "accent", width: "boxed", font: "system" },
];
for (const theme of ["light", "dark"])
  test(`every colour stays readable (${theme})`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
    await manager(page);
    for (const look of LOOKS) {
      await page.evaluate((l) => localStorage.setItem("property-manager-look", JSON.stringify(l)), look);
      for (const path of ["/dashboard/admin", "/dashboard/admin/settings/appearance"]) {
        await page.goto(path);
        await page.getByRole("heading", { level: 1 }).waitFor();
        const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
        expect(violations.map((v) => `${v.id} ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`), `${look.accent} ${path}`).toEqual([]);
      }
    }
  });
