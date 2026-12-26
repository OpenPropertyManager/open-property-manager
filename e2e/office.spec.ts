import { expect, test, type Page } from "@playwright/test";

/** What an office does when things go differently than planned. */
let problems: string[];
test.beforeEach(({ page }) => {
  problems = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));
});
test.afterEach(() => expect(problems).toEqual([]));

const main = (page: Page) => page.locator("#content");
async function as(page: Page, role: string) {
  await page.goto("/demo");
  await page.getByTestId(`role-${role}`).click();
  await main(page).getByRole("heading", { level: 1 }).first().waitFor();
}
const save = (page: Page) => page.getByRole("dialog").getByRole("button", { name: "Save" }).click();

test("the office enters a job for a contractor who only phones", async ({ page }) => {
  await as(page, "tenant");
  await main(page).getByRole("button", { name: "Water is dripping under my kitchen sink" }).click();
  await page.getByRole("button", { name: "About the same" }).click();
  await page.getByRole("button", { name: "Send to manager" }).click();
  await expect(main(page).getByText("Request T-105 is with your manager")).toBeVisible();
  await as(page, "manager");
  await page.goto("/dashboard/admin/tickets/view?id=T-105");

  // The first guess was wrong, and back again.
  await page.getByRole("button", { name: "Change the kind of work" }).click();
  await page.getByRole("dialog").getByRole("combobox").first().selectOption("heating");
  await save(page);
  await expect(page.getByRole("button", { name: "Approve and offer to De Vries Plumbing" })).toBeHidden();
  await page.getByRole("button", { name: "Change the kind of work" }).click();
  await page.getByRole("dialog").getByRole("combobox").first().selectOption("plumbing");
  await save(page);
  await page.getByRole("button", { name: "Approve and offer to De Vries Plumbing" }).click();

  await page.getByText("Enter it for De Vries Plumbing").click();
  await page.getByRole("button", { name: "Accept job" }).click();
  await page.getByLabel("What did you do?").fill("New seal");
  await page.getByLabel("Bill amount in euros").fill("85,00");
  await page.getByLabel("Your bill number").fill("DV-77");
  await page.getByRole("button", { name: "Mark as done and send bill" }).click();
  await expect(main(page).getByText("“New seal”", { exact: true })).toBeVisible();
  await page.goto("/dashboard/admin/invoices");
  await page.getByRole("tab", { name: /Contractor bills/ }).click();
  await expect(page.getByText("Bill DV-77")).toBeVisible();
  await expect(main(page).getByText("€85.00").first()).toBeVisible();
});

test("a renter pays too much and gets it back", async ({ page }) => {
  await as(page, "manager");
  await page.goto("/dashboard/admin/invoices");
  const row = page.getByRole("row", { name: /F-2001/ });
  await row.getByRole("button", { name: "Record payment" }).click();
  await page.getByRole("dialog").getByLabel("Amount (€)").fill("1200");
  await page.getByRole("dialog").getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await row.getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByRole("dialog").getByText("€56.50 paid too much")).toBeVisible();
  await page.getByRole("dialog").getByLabel("Use it for").selectOption({ label: "Paid back to the renter" });
  await page.getByRole("dialog").getByRole("button", { name: "Record", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await row.getByRole("link", { name: "F-2001" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("F-2001");
});

test("someone who moved out keeps invoices and papers, and nothing else", async ({ page }) => {
  await as(page, "manager");
  await page.goto("/dashboard/admin/residents/view?id=r1");
  await expect(page.getByRole("heading", { name: "Noor Jansen", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Move out" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Move out" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.evaluate(() => localStorage.setItem("property-manager-actor", JSON.stringify({ role: "tenant", id: "r1" })));
  await page.goto("/dashboard/invoices");
  await expect(page.getByText("You moved out.", { exact: false })).toBeVisible();
  await expect(main(page).getByText("F-2001").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Documents", exact: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "My Tickets", exact: true })).toHaveCount(0);
  await page.goto("/dashboard/chat"); // an old bookmark
  await expect(page).toHaveURL(/\/dashboard\/invoices/);
});

test("on a tablet the menu and the wide tables fit", async ({ page }) => {
  for (const width of [768, 1024]) {
    await page.setViewportSize({ width, height: 1024 });
    await as(page, "manager");
    for (const path of ["", "/tickets/view?id=T-104", "/residents", "/invoices", "/leases", "/contractors", "/settings"]) {
      await page.goto(`/dashboard/admin${path}`);
      await main(page).getByRole("heading", { level: 1 }).first().waitFor();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${path} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
});
