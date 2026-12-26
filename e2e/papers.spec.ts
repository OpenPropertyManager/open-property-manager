import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { Pdf } from "@/core/pdf";
import type { State } from "@/core/types";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
let problems: string[];
test.beforeEach(({ page }) => {
  problems = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));
});
test.afterEach(() => expect(problems).toEqual([]));

async function as(page: Page, role: "tenant" | "manager") {
  await page.goto("/demo");
  await page.getByTestId(`role-${role}`).click();
  await page.locator("#content h1").first().waitFor();
}
const dialog = (page: Page) => page.getByRole("dialog");

test("a document is written from a template, signed by the renter and then fixed", async ({ page }) => {
  await as(page, "manager");
  await page.getByRole("link", { name: "Documents", exact: true }).click();
  await page.getByRole("button", { name: "Write from a template" }).click();
  await page.getByLabel("Renter", { exact: true }).selectOption({ label: "Noor Jansen" });
  await page.getByLabel("Language").selectOption({ label: "English" });
  await expect(page.getByLabel("Text", { exact: true })).toHaveValue(/Renter: Noor Jansen/);
  await page.getByLabel("Name", { exact: true }).fill("Lease 2027");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "Lease 2027", level: 1 })).toBeVisible();
  await expect(page.getByText("Waiting for Noor Jansen")).toBeVisible();

  await as(page, "tenant");
  await page.getByRole("link", { name: /Waiting for your signature \(2\)/ }).click();
  await page.getByRole("link", { name: /Lease 2027/ }).click();
  await expect(page.getByRole("button", { name: "Sign", exact: true })).toBeDisabled();
  await page.getByLabel("Your full name").fill("Noor Jansen");
  await page.getByRole("button", { name: "Sign", exact: true }).click();
  await expect(page.getByText(/Noor Jansen signed on/)).toBeVisible();
  await expect(page.getByLabel("Your full name")).toBeHidden();

  await as(page, "manager");
  await page.goto("/dashboard/admin/documents");
  await page.getByRole("link", { name: /Lease 2027/ }).click();
  await expect(page.getByText(/Noor Jansen signed on/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit" })).toBeHidden();
});

test("an uploaded file stays, and the demo forgets it after a reset", async ({ page }) => {
  await as(page, "manager");
  await page.goto("/dashboard/admin/documents");
  await page.getByRole("button", { name: "Upload a file" }).click();
  await page.getByLabel("File", { exact: true }).setInputFiles({ name: "Energy label.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Energy label");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("img", { name: "Energy label" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("img", { name: "Energy label" })).toBeVisible();
  await page.getByTestId("user-menu").click();
  await page.getByRole("menuitem", { name: "Start over" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Start over" }).click();
  const count = () => page.evaluate(() => new Promise<number>((done) => { const open = indexedDB.open("property-manager-files", 1); open.onsuccess = () => { const r = open.result.transaction("files").objectStore("files").count(); r.onsuccess = () => { open.result.close(); done(r.result); }; }; }));
  await expect.poll(count).toBe(0);
});

test("a template can be changed and brought back", async ({ page }) => {
  await as(page, "manager");
  await page.goto("/dashboard/admin/documents");
  await page.getByRole("tab", { name: /Templates/ }).click();
  await page.getByRole("button", { name: "Edit: Landlord reference" }).click();
  await page.getByLabel("Text", { exact: true }).fill("Dear reader, {{renter}} pays on time.");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Changed by you")).toBeVisible();
  await page.getByRole("button", { name: "Bring back the example: Landlord reference" }).click();
  await expect(page.getByText("Changed by you")).toBeHidden();
});

test("a move-out inspection is compared with the move-in, shared and answered", async ({ page }) => {
  await as(page, "manager");
  await page.getByRole("link", { name: "Inspections", exact: true }).click();
  await page.getByRole("button", { name: "New inspection" }).click();
  await page.getByLabel("Home", { exact: true }).selectOption({ label: "Lindengracht 42B" });
  await page.getByLabel("Reason").selectOption({ label: "Move-out" });
  await dialog(page).getByRole("button", { name: "Start" }).click();
  await expect(page.getByText(/Compared with the move-in inspection/)).toBeVisible();
  await page.getByTestId("photo-kitchen").setInputFiles({ name: "k.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByRole("img", { name: "Photo 1 of Kitchen" })).toBeVisible();
  await page.getByLabel("What do you see? Kitchen").fill("Worktop is burnt");
  const rooms = page.getByRole("group", { name: /^Condition of/ });
  for (const room of await rooms.all()) await room.getByText((await room.textContent())!.includes("Kitchen") ? "Damaged" : "Good", { exact: true }).click();
  await expect(page.getByText("6 of 6 rooms done")).toBeVisible();
  await page.reload(); // everything was saved along the way
  await expect(page.getByLabel("What do you see? Kitchen")).toHaveValue("Worktop is burnt");
  await expect(page.getByRole("img", { name: "Photo 1 of Kitchen" })).toBeVisible();
  await page.getByLabel("Electricity").fill("20111");
  await page.getByRole("button", { name: "Finish and share" }).click();
  await expect(page.getByText("Worse than at move-in")).toHaveCount(1);
  await expect(page.getByText("20111")).toBeVisible();
  await page.getByRole("button", { name: "Log a repair: Kitchen" }).click();
  await expect(page.getByLabel("What is wrong?")).toHaveValue("Worktop is burnt");
  await page.keyboard.press("Escape");

  await as(page, "tenant");
  await page.getByRole("link", { name: "Documents", exact: true }).click();
  await page.getByRole("link", { name: /Move-out: Lindengracht/ }).click();
  await page.getByLabel(/Your remark/).fill("That was there already");
  await page.getByLabel("Your full name").fill("Noor Jansen");
  await page.getByRole("button", { name: "Sign", exact: true }).click();
  await expect(page.getByText("That was there already")).toBeVisible();
});

test("service costs are settled, and the renter sees how", async ({ page }) => {
  await as(page, "manager");
  await page.goto("/dashboard/admin/invoices");
  await page.getByRole("tab", { name: "Service costs" }).click();
  await page.getByRole("button", { name: "Settle a year" }).click();
  await expect(page.getByRole("button", { name: "Send settlements (0)" })).toBeDisabled();
  await page.getByLabel("Amount of cost 1 (€)").fill("7000");
  await page.getByLabel(/^Paid in advance by Noor Jansen/).fill("100");
  await page.getByRole("button", { name: /^Send settlements \([1-9]/ }).click();
  await expect(page.getByText(/^Settlements sent/)).toBeVisible();
  await expect(page.locator("#content li", { hasText: "Noor Jansen" })).toContainText("Pays €");
  await as(page, "tenant");
  await page.getByRole("link", { name: "Documents", exact: true }).click();
  await page.getByRole("link", { name: /Service costs 20/ }).click();
  await expect(page.getByRole("row", { name: /You still pay/ })).toBeVisible();
  await page.getByRole("link", { name: /^Invoice F-/ }).click();
  await expect(page.getByRole("row", { name: /Paid in advance/ })).toContainText("-€100.00");
});

test("a renter pays in the demo, and the office sees it", async ({ page }) => {
  await as(page, "tenant");
  await page.getByRole("link", { name: "My Invoices", exact: true }).first().click();
  await page.getByRole("link", { name: "Pay now" }).first().click();
  await expect(page.getByText("no money moves", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Pretend to pay €1,143.50" }).click();
  await expect(page.getByText("Thank you, invoice F-2001 is paid.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Pay now" })).toBeHidden();
  await as(page, "manager");
  await page.goto("/dashboard/admin/invoices");
  await expect(page.getByRole("row", { name: /F-2001/ })).toContainText("Paid");
});

test("a late fee comes after a reminder, and the export holds it", async ({ page }) => {
  await as(page, "manager");
  await page.goto("/dashboard/admin/invoices");
  await expect(page.getByRole("button", { name: "Add late fee: F-2003" })).toBeHidden();
  await page.getByRole("row", { name: /F-2003/ }).getByRole("button", { name: "Send reminder" }).click();
  await page.evaluate(() => { // fifteen days go by
    const state = JSON.parse(localStorage.getItem("property-manager-demo")!) as State;
    const invoice = state.invoices.find((i) => i.id === "F-2003")!;
    invoice.due = new Date(Date.now() - 20 * 864e5).toISOString().slice(0, 10);
    invoice.remindedAt = [new Date(Date.now() - 15 * 864e5).toISOString()];
    localStorage.setItem("property-manager-demo", JSON.stringify(state));
  });
  await page.reload();
  await page.getByRole("button", { name: "Add late fee: F-2003" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Add late fee" }).click();
  await expect(page.getByText("Fee added")).toBeVisible();
  await page.getByRole("button", { name: "Export for your accountant" }).click();
  await page.getByLabel("From", { exact: true }).fill("2020-01-01");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^ledger-2020-01-01-.*\.csv$/);
  expect(readFileSync(await download.path(), "utf8")).toMatch(/Invoice line,F-2003,.*,Fee for paying late,40\.00/);
});

test("a contractor adds a quote and an invoice, and the renter only sees what the office shares", async ({ page }) => {
  const made = (text: string) => { const pdf = new Pdf(text, "en"); pdf.text(50, 80, text); return { name: `${text}.pdf`, mimeType: "application/pdf", buffer: Buffer.from(pdf.save()) }; };
  await page.goto("/demo");
  await page.getByTestId("role-contractor").click();
  const job = page.locator("#T-103");
  await expect(job.getByAltText("Photo", { exact: false }).first()).toBeVisible();
  await job.getByRole("button", { name: /^Fuse box: which group is what/ }).click();
  await expect(page.getByTestId("pdf-page-1").locator("canvas")).toBeVisible();
  await expect(page.getByTestId("pdf-page-1").locator("xpath=..")).toContainText("Living room outlets, window side");
  await page.keyboard.press("Escape");
  await job.getByRole("button", { name: "Add a file" }).click();
  await dialog(page).getByLabel("File", { exact: true }).setInputFiles(made("Quote for a new cable"));
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(job.getByRole("button", { name: /^Quote for a new cable/ })).toBeVisible();
  await job.getByLabel("What did you do?").fill("New cable to group 5");
  await job.getByLabel(/^Bill amount/).fill("90");
  await job.getByLabel("Your bill number").fill("YE-77");
  await job.getByLabel(/^Your invoice/).setInputFiles(made("Invoice YE-77"));
  await job.getByRole("button", { name: "Mark as done and send bill" }).click();
  await expect(page.getByRole("button", { name: "Open invoice YE-77" })).toBeVisible();

  await as(page, "manager");
  await page.goto("/dashboard/admin/tickets/view?id=T-103");
  await page.getByRole("button", { name: /^Quote for a new cable/ }).click();
  await expect(page.getByTestId("pdf-page-1").locator("canvas")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Add a file" }).click();
  await dialog(page).getByLabel("File", { exact: true }).setInputFiles(made("Letter for the renter"));
  await dialog(page).getByLabel("The renter can open it").check();
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("button", { name: /^Letter for the renter/ })).toBeVisible();
  await page.goto("/dashboard/admin/invoices");
  await page.getByRole("tab", { name: /Contractor bills/ }).click();
  await page.getByRole("button", { name: "Open invoice YE-77" }).click();
  await expect(page.getByTestId("pdf-page-1").locator("canvas")).toBeVisible();

  await page.evaluate(() => localStorage.setItem("property-manager-actor", JSON.stringify({ role: "tenant", id: "r4" })));
  await page.goto("/dashboard/chat?ticket=T-103");
  await expect(page.getByRole("button", { name: /^Letter for the renter/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Quote for a new cable/ })).toHaveCount(0);
});

test("an invoice is saved as a real PDF file", async ({ page }) => {
  await as(page, "tenant");
  await page.goto("/dashboard/invoices/view?id=F-2001");
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  const file = await saved;
  expect(file.suggestedFilename()).toBe("Invoice F-2001.pdf");
  expect(readFileSync(await file.path()).subarray(0, 5).toString()).toBe("%PDF-");
});
