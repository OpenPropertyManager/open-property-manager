import { Pdf } from "@/core/pdf";
import { execFileSync } from "node:child_process";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { accountsEnv } from "../playwright.config";

test.skip(!process.env.TEST_DATABASE_URL, "needs TEST_DATABASE_URL");
test.use({ baseURL: accountsEnv.APP_URL, permissions: ["clipboard-read", "clipboard-write"] });

const PASSWORD = "a long password";
const setup = (...args: string[]) => execFileSync("npx", ["tsx", "scripts/setup.ts", ...args], { env: { ...process.env, ...accountsEnv }, encoding: "utf8" });
const linkIn = (out: string) => out.match(/http\S+#\S+/)![0];
const accept = async (page: Page, link: string, email?: string) => {
  await page.goto(link);
  if (email) await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
};
const accessible = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations).toEqual([]);

test("a new organisation: manager, renter and contractor with their own accounts", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const run = Date.now().toString(36);
  const context = { baseURL: accountsEnv.APP_URL, locale: "en-GB" };

  // The manager accepts the invitation from the setup command.
  await accept(page, linkIn(setup("--org", "Canal Homes", "--email", `boss-${run}@example.com`)));
  await expect(page.getByRole("heading", { name: /^Good (morning|afternoon|evening)/, level: 1 })).toBeVisible();
  expect(page.url()).not.toContain("#");
  await expect(page.getByText("First steps")).toBeVisible();
  await expect(page.getByRole("link", { name: "Add your renters and homes" })).toHaveAttribute("href", "/dashboard/admin/residents");

  // Import renters and invite one.
  await page.getByRole("link", { name: "Residents", exact: true }).click();
  await page.getByRole("button", { name: "Import residents" }).click();
  const csv = `name,email,phone,street,number,postal code,city,lease start\nLotte Vermeer,lotte-${run}@example.com,06 5555 0200,Lindengracht,44A,1015 KJ,Waterstad,2027-02-01`;
  await page.locator("input[type=file]").setInputFiles({ name: "renters.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: /^Import 1 resident/ }).click();
  await page.getByRole("row", { name: /Lotte Vermeer/ }).getByRole("button", { name: "Invite" }).click();
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await expect.poll(clipboard).toContain("/invite#");
  const renterLink = await clipboard();

  // Add a contractor.
  await page.getByRole("link", { name: "Contractors", exact: true }).click();
  await page.getByRole("button", { name: "Add Contractor" }).click();
  await page.getByLabel("Name").fill("Leak Fixers");
  await page.getByLabel(/rate/i).fill("60");
  await page.getByLabel("Plumbing").check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByRole("row", { name: /Leak Fixers/ }).getByRole("button", { name: /Copy/ }).click();
  await expect.poll(clipboard).not.toBe(renterLink);
  const contractorLink = await clipboard();

  // The renter signs up, finishes onboarding and reports a leak.
  const renter = await (await browser.newContext(context)).newPage();
  await renter.goto(renterLink);
  await expect(renter.getByText("Canal Homes has invited you", { exact: false })).toBeVisible();
  await accessible(renter);
  await renter.getByLabel("Password").fill(PASSWORD);
  await renter.getByRole("button", { name: "Create account" }).click();
  await renter.getByRole("button", { name: "Finish and open my home" }).click();
  await expect(renter.getByRole("heading", { name: "Lindengracht 44A, Waterstad" })).toBeVisible();
  await expect(renter.getByTestId("role-switcher")).toBeHidden();
  await renter.getByRole("link", { name: "Dashboard" }).click();
  await renter.getByRole("button", { name: "Water is dripping under my kitchen sink" }).click();
  await renter.getByRole("button", { name: "About the same" }).click();
  await renter.getByRole("button", { name: "Send to manager" }).click();
  await expect(renter.getByText("Request T-101 is with your manager", { exact: false })).toBeVisible();

  // The manager offers it, the contractor accepts.
  await page.goto("/dashboard/admin/tickets/view?id=T-101");
  await page.getByRole("button", { name: "Approve and offer to Leak Fixers" }).click();
  await expect(page.getByRole("button", { name: "Withdraw offer" })).toBeVisible();
  const contractor = await (await browser.newContext(context)).newPage();
  await accept(contractor, contractorLink, `fix-${run}@example.com`);
  await contractor.getByRole("button", { name: "Accept job" }).click();
  await expect(contractor.getByText("Lotte Vermeer", { exact: false })).toBeVisible();
  await renter.reload();
  await expect(renter.getByText("Leak Fixers is coming", { exact: false })).toBeVisible();

  // The manager creates an invoice, the renter sees it.
  await page.getByRole("link", { name: "Invoices", exact: true }).click();
  await page.getByRole("button", { name: "New invoice" }).click();
  await page.getByLabel("Rent (€)").fill("985,50");
  await page.getByRole("dialog").getByRole("button", { name: "New invoice" }).click();
  await expect(page.getByRole("cell", { name: "€985.50" })).toBeVisible();
  await renter.getByRole("link", { name: "My Invoices" }).first().click();
  await expect(renter.getByText("€985.50").first()).toBeVisible();

  // ...and pays it online. The provider tells the server, twice.
  await renter.getByRole("button", { name: "Pay now" }).click();
  await expect(renter.getByText(/Thank you, invoice .* is paid/)).toBeVisible({ timeout: 15_000 });

  const rules = new Pdf("House rules", "en");
  rules.text(50, 80, "Quiet after 22:00");
  // A shared file reaches the renter, and nobody who is signed out.
  await page.getByRole("link", { name: "Documents", exact: true }).click();
  await page.getByRole("button", { name: "Upload a file" }).click();
  await page.getByLabel("File", { exact: true }).setInputFiles({ name: "House rules.pdf", mimeType: "application/pdf", buffer: Buffer.from(rules.save()) });
  await page.getByLabel("Belongs to").selectOption({ label: "Renter: Lotte Vermeer" });
  await page.getByLabel("The renter can see it").check();
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("pdf-page-1").locator("canvas")).toBeVisible();
  const fetched = renter.waitForResponse(/\/api\/files\//);
  await renter.goto("/dashboard/documents");
  await renter.getByRole("link", { name: /House rules/ }).click();
  await expect(renter.getByTestId("pdf-page-1").locator("canvas")).toBeVisible();
  const file = await fetched;
  expect(file.headers()).toMatchObject({ "content-disposition": "attachment", "x-content-type-options": "nosniff" });
  const stranger = await browser.newContext(context);
  expect((await stranger.request.get(file.url())).status()).toBe(403);

  // Another organisation starts empty and cannot open this ticket.
  const other = await (await browser.newContext(context)).newPage();
  await accept(other, linkIn(setup("--org", "Other Homes", "--email", `other-${run}@example.com`)));
  await expect(other.getByRole("heading", { name: /^Good (morning|afternoon|evening)/, level: 1 })).toBeVisible();
  await other.goto("/dashboard/admin/tickets/view?id=T-101");
  await expect(other.getByTestId("user-menu")).toContainText("Other Homes");
  await expect(other.getByText("Lotte Vermeer")).toHaveCount(0);

  // A colleague gets access, and loses it again.
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByRole("link", { name: "Team & roles" }).click();
  await page.getByLabel("Invite a colleague").fill(`kim-${run}@example.com`);
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  await expect(page.getByRole("listitem").filter({ hasText: `kim-${run}` })).toContainText("Invited");
  await expect(page.getByRole("listitem").filter({ hasText: `boss-${run}` })).toContainText("you");
  const kim = await (await browser.newContext(context)).newPage();
  await accept(kim, await clipboard());
  await expect(kim.getByRole("heading", { name: /^Good (morning|afternoon|evening)/, level: 1 })).toBeVisible();
  await accessible(page);
  await page.getByRole("button", { name: `Take away access: kim-${run}@example.com` }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Take away access" }).click();
  await expect(page.getByText(`kim-${run}@example.com`)).toHaveCount(0);
  await kim.reload();
  await expect(kim.getByRole("heading", { name: "Welcome back" })).toBeVisible();

  // Sign out, a used link, and sign in again.
  await page.getByTestId("user-menu").click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await accessible(page);
  await page.goto(renterLink);
  await expect(page.getByText("This invitation has expired or was already used", { exact: false })).toBeVisible();
  await page.goto("/nl"); // the website is not part of an installation
  await expect(page).toHaveURL(/\/$/);
  await page.getByLabel("Email").fill(`boss-${run}@example.com`);
  await page.getByLabel("Password").fill("not the password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That email and password don't match.")).toBeVisible();
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: /^Good (morning|afternoon|evening)/, level: 1 })).toBeVisible();
});

test("the server refuses strangers, other sites and unused login features", async ({ request }) => {
  expect((await request.get("/api/state")).status()).toBe(403);
  expect((await request.get("/api/team")).status()).toBe(403);
  expect((await request.delete("/api/team", { data: { id: "m1" } })).status()).toBe(403);
  expect(await (await request.get("/api/health")).json()).toEqual({ ok: true });
  expect((await request.post("/api/command", { data: { type: "ticket.submit", ticketId: "T-101" } })).status()).toBe(403);
  expect((await request.post("/api/files", { data: "%PDF-" })).status()).toBe(403);
  expect((await request.get("/api/files/x")).status()).toBe(403);
  expect((await request.post("/api/payments", { data: { invoiceId: "F-1" } })).status()).toBe(403);
  expect((await request.post("/api/payments/webhook", { form: { id: "tr_unknown" } })).status()).toBe(200);
  expect((await request.post("/api/invitations", { data: { role: "tenant", personId: "r1" } })).status()).toBe(403);
  expect((await request.post("/api/auth/sign-up/email", { data: { email: "x@example.com", password: PASSWORD, name: "x" } })).status()).toBe(404);
  expect((await request.post("/api/auth/sign-in/email", { data: {}, headers: { origin: "https://example.com" } })).status()).toBe(403);
  expect((await request.post("/api/agent", { data: {} })).status()).toBe(403);
});
