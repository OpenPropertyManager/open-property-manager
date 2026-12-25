import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";

test.skip(!existsSync("out/index.html"), "needs npm run build:pages");

test("the demo works as a static site under a base path", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("response", (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  const site = `http://localhost:${Number(process.env.E2E_PORT ?? 43217) + 4}${process.env.PAGES_BASE_PATH ?? "/open-property-manager"}/`;
  await page.goto(site);
  await expect(page.getByRole("link", { name: "View on GitHub" })).toBeVisible();
  await page.getByRole("link", { name: "Nederlands" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "nl");
  await page.getByRole("link", { name: "English" }).click();
  await page.getByRole("link", { name: "Open the demo" }).first().click();
  await page.getByTestId("role-tenant").click();
  await page.locator("#content").getByRole("button", { name: "Water is dripping under my kitchen sink" }).click();
  await page.getByRole("button", { name: "About the same" }).click();
  await page.getByRole("button", { name: "Send to manager" }).click();
  await page.getByTestId("demo-bar").getByRole("button", { name: "Take me there" }).click();
  await expect(page.getByRole("button", { name: "Approve and offer to De Vries Plumbing" })).toBeVisible();
  await expect(page.getByTestId("demo-bar").getByRole("button", { name: "Take me there" })).toBeHidden();
  await page.reload(); // a deep link, straight from the server
  await expect(page.getByRole("heading", { name: "Leak", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "Invoices" }).click();
  await expect(page.getByRole("link", { name: "Invoices" })).toHaveAttribute("aria-current", "page");
  expect(problems).toEqual([]);
});
