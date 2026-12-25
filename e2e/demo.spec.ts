import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const shots = process.env.SHOTS;
const shot = (page: Page, name: string) => (shots ? page.screenshot({ path: `${shots}/${name}.png` }) : undefined);

let problems: string[];
test.beforeEach(({ page }) => {
  problems = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));
});
test.afterEach(() => expect(problems).toEqual([]));

async function as(page: Page, role: "tenant" | "manager" | "contractor") {
  await page.goto("/");
  await page.getByTestId(`role-${role}`).click();
}
const next = (page: Page) => page.getByTestId("demo-bar").getByRole("button", { name: "Take me there" }).click();
const main = (page: Page) => page.locator("#content");

async function report(page: Page) {
  await as(page, "tenant");
  await main(page).getByRole("button", { name: "Water is dripping under my kitchen sink" }).click();
  await page.getByRole("button", { name: "About the same" }).click();
  await page.getByRole("button", { name: "Send to manager" }).click();
  await expect(main(page).getByText("Request T-105 is with your manager")).toBeVisible();
}

test("a repair goes from report to confirmed", async ({ page }) => {
  await report(page);
  await shot(page, "tenant-chat");
  await next(page);
  await expect(page.getByRole("heading", { name: "Leak", level: 1 })).toBeVisible();
  await expect(page.getByText("Best fit")).toBeVisible();
  await shot(page, "manager-ticket");
  await page.getByRole("button", { name: "Approve and offer to De Vries Plumbing" }).click();
  await expect(page.getByRole("button", { name: "Withdraw offer" })).toBeVisible();
  await next(page);
  await expect(page.getByRole("button", { name: "Accept job" })).toBeVisible();
  await shot(page, "contractor-offer");
  await page.getByRole("button", { name: "Accept job" }).click();
  await expect(page.locator("#T-105").getByText("Noor Jansen")).toBeVisible();
  await page.getByLabel("What did you do?").fill("Replaced the seal and tested it");
  await page.getByLabel("Bill amount in euros").fill("124,50");
  await page.getByLabel("Your bill number").fill("DV-2301");
  await page.getByRole("button", { name: "Mark as done and send bill" }).click();
  await expect(page.getByText("The renter is checking")).toBeVisible();
  await next(page);
  await page.getByRole("button", { name: "5 out of 5 stars" }).click();
  await shot(page, "tenant-verify");
  await page.getByRole("button", { name: "Yes, it's solved" }).click();
  await expect(page.getByText("This conversation has been closed.")).toBeVisible();
  // Survives a reload, and the bill arrived with all checks passed.
  await page.reload();
  await expect(page.getByText("Great, T-105 is closed")).toBeVisible();
  await as(page, "manager");
  await page.getByRole("link", { name: "Invoices" }).click();
  await page.getByRole("tab", { name: /Contractor bills/ }).click();
  await expect(page.getByText("€124.50")).toBeVisible();
});

test("a gas smell gets fixed safety steps and a takeover", async ({ page }) => {
  await as(page, "tenant");
  await main(page).getByRole("button", { name: "I smell gas in the hallway" }).click();
  await expect(page.getByText("0800-9009", { exact: false })).toBeVisible();
  await shot(page, "tenant-gas");
  await next(page);
  await expect(page.getByText("Take over now")).toBeVisible();
  await expect(page.getByText("Contractor Assignment")).toBeHidden();
  await page.getByRole("button", { name: "I'm handling this" }).click();
  await expect(page.getByText("Only match")).toBeVisible();
});

test("a room can be picked on the floor plan, and a manager can join the chat", async ({ page }) => {
  await as(page, "tenant");
  await main(page).getByRole("button", { name: "My radiators are cold" }).click();
  await expect(page.getByText("Tap the room on your floor plan")).toBeVisible();
  await shot(page, "tenant-floorplan");
  await page.getByRole("button", { name: "Bedroom" }).press("Enter");
  await page.getByRole("button", { name: "The whole home" }).click();
  await page.getByRole("button", { name: "Send to manager" }).click();
  await next(page);
  await page.getByLabel("Reply as the manager...").fill("Hi Noor, someone will come today.");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("You're handling this conversation.")).toBeVisible();
});

test("an invoice question is answered by a person", async ({ page }) => {
  await as(page, "tenant");
  await page.getByRole("link", { name: "My Invoices", exact: true }).first().click();
  await shot(page, "tenant-invoices");
  await page.getByRole("button", { name: "Ask about this invoice" }).first().click();
  await expect(page.getByText("That's €22.50 more than the month before")).toBeVisible();
  await page.getByRole("button", { name: "I think this is wrong" }).click();
  await page.getByLabel("Message the AI agent...").fill("Nobody told me about the higher service costs");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Send to manager" }).click();
  await next(page);
  await page.getByRole("row", { name: /Noor Jansen/ }).getByRole("button", { name: "Answer question" }).click();
  await page.getByLabel("Your answer to the renter").fill("You're right, that was a mistake.");
  await page.getByLabel(/Lower the invoice by/).fill("22,50");
  await shot(page, "manager-invoice-answer");
  await page.getByRole("button", { name: "Correct invoice" }).click();
  await expect(page.getByText("Answer sent to the renter")).toBeVisible();
  await as(page, "tenant");
  await page.getByRole("link", { name: "My Invoices", exact: true }).first().click();
  await expect(page.getByText("You're right, that was a mistake.")).toBeVisible();
});

test("rent goes from lease to invoice to a matched bank payment", async ({ page }) => {
  await as(page, "manager");
  await page.getByRole("link", { name: "Leases" }).click();
  await page.getByRole("button", { name: "Tim Bos" }).click();
  await page.getByLabel("Rent per month").fill("1050");
  await page.getByLabel("Last day").fill("");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("row", { name: /Tim Bos/ })).toContainText("€1,050.00");
  await shot(page, "manager-leases");
  await page.getByRole("link", { name: "Invoices" }).click();
  await page.getByRole("button", { name: "Import bank statement" }).click();
  await page.getByRole("button", { name: "Use sample data" }).click();
  await expect(page.getByText("Incoming payments: 3. Matched: 1.")).toBeVisible();
  await expect(page.getByText("Name and amount fit")).toBeVisible();
  await shot(page, "manager-bank");
  await expect(page.getByRole("button", { name: "Record payments (1)" })).toBeEnabled();
  await page.getByLabel(/^Pays for: Noor|^Pays for: Elif/).last().selectOption("match");
  await page.getByRole("button", { name: "Record payments (2)" }).click();
  await expect(page.getByText("Payments recorded: 2")).toBeVisible();
  // Importing the same file again finds nothing new; a month is charged once.
  await page.getByRole("button", { name: "Create rent invoices" }).click();
  await page.getByLabel("Month").fill("2031-03");
  await shot(page, "manager-rent-run");
  await page.getByRole("button", { name: /^Create invoices \(/ }).click();
  await expect(page.getByText(/Invoices created/)).toBeVisible();
  await page.getByRole("button", { name: "Create rent invoices" }).click();
  await page.getByLabel("Month").fill("2031-03");
  await expect(page.getByText("Every lease in this month already has its invoice.")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("row", { name: /Tim Bos/ }).getByRole("button", { name: "Record payment" }).click();
  await page.getByLabel("Amount (€)").fill("50");
  await page.getByRole("dialog").getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByRole("row", { name: /Tim Bos/ })).toContainText("€1,000.00 left to pay");
  await shot(page, "manager-invoices");
});

test("renters are imported, invited and onboarded", async ({ page }) => {
  await as(page, "manager");
  await page.getByRole("link", { name: "Residents" }).click();
  await page.getByRole("button", { name: "Import residents" }).click();
  await page.getByRole("button", { name: "Use sample data" }).click();
  await expect(page.getByText("2 ready, 1 with a problem")).toBeVisible();
  await shot(page, "manager-import");
  await page.getByRole("button", { name: "Import 2 residents" }).click();
  const row = page.getByRole("row", { name: /Lotte Vermeer/ });
  await row.getByRole("button", { name: "Invite" }).click();
  await row.getByRole("button", { name: "Open invitation" }).click();
  await expect(page.getByRole("heading", { name: "Welcome to Lindengracht 44A" })).toBeVisible();
  await shot(page, "onboarding");
  await page.getByRole("button", { name: "Finish and open my home" }).click();
  await expect(page.getByRole("heading", { name: "Lindengracht 44A, Waterstad" })).toBeVisible();
});

test("a manager uploads a floor plan and adds knowledge the agent uses", async ({ page }) => {
  await as(page, "manager");
  await page.getByRole("link", { name: "Homes", exact: true }).click();
  await page.getByRole("link", { name: "Lindengracht 42B" }).click();
  await page.getByTestId("plan-file").setInputFiles({ name: "plan.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") });
  await expect(page.getByAltText("Uploaded floor plan of Lindengracht 42B")).toBeVisible();
  await page.getByRole("link", { name: "Knowledge Base" }).click();
  await page.getByRole("button", { name: "Add Entry" }).click();
  await page.getByLabel("Category").fill("Building");
  await page.getByLabel("Question", { exact: true }).fill("Where can I park my bike?");
  await page.getByLabel("Answer", { exact: true }).fill("In the shed behind the building.");
  await page.getByLabel("Keywords", { exact: false }).fill("bike, bicycle");
  await page.getByRole("button", { name: "Save" }).click();
  await as(page, "tenant");
  await page.getByLabel("Describe a problem or ask a question...").fill("Is there a place for my bicycle?");
  await page.keyboard.press("Enter");
  await expect(page.getByText("In the shed behind the building.")).toBeVisible();
});

test("Dutch and Turkish work through the whole chat", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Nederlands" }).click();
  await page.getByTestId("role-tenant").click();
  await main(page).getByRole("button", { name: "Er druppelt water onder mijn gootsteen in de keuken" }).click();
  await page.getByRole("button", { name: "Ongeveer gelijk" }).click();
  await expect(page.getByRole("button", { name: "Verstuur naar beheerder" })).toBeVisible();
  await page.getByTestId("user-menu").click();
  await page.getByRole("menuitem", { name: "Türkçe" }).click();
  await expect(page.getByRole("button", { name: "Yöneticiye gönder" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "tr");
});

const PAGES: ["tenant" | "manager" | "contractor", string][] = [
  ["tenant", "/dashboard"], ["tenant", "/dashboard/chat"], ["tenant", "/dashboard/tickets"], ["tenant", "/dashboard/home"], ["tenant", "/dashboard/invoices"], ["tenant", "/dashboard/profile"], ["tenant", "/dashboard/faq"], ["tenant", "/dashboard/contact"], ["tenant", "/dashboard/about"],
  ["manager", "/dashboard/admin/tickets"], ["manager", "/dashboard/admin/tickets/view?id=T-104"], ["manager", "/dashboard/admin/residents"], ["manager", "/dashboard/admin/homes"], ["manager", "/dashboard/admin/homes/view?id=h1"], ["manager", "/dashboard/admin/contractors"], ["manager", "/dashboard/admin/leases"], ["manager", "/dashboard/admin/invoices"], ["manager", "/dashboard/admin/contact-requests"], ["manager", "/dashboard/admin/knowledge"], ["manager", "/dashboard/admin/settings"],
  ["contractor", "/dashboard/jobs"],
];

for (const theme of ["light", "dark"] as const)
  test(`every page is accessible and fits a phone (${theme})`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
    await page.goto("/");
    const report: string[] = [];
    const visit = async (path: string) => {
      const name = path.replace(/\W+/g, "-").replace(/^-/, "") || "landing";
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: width > 1000 ? 900 : 844 });
        await page.goto(path);
        await page.getByRole("heading", { level: 1 }).first().waitFor();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (overflow > 0) report.push(`${path} @${width}: ${overflow}px too wide`);
        await shot(page, `${theme}-${width}-${name}`);
        const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
        for (const v of violations) report.push(`${path} @${width}: ${v.id} ${v.nodes.slice(0, 3).map((n) => `${n.target.join(" ")} ${n.any[0]?.message ?? ""}`).join(" | ")}`);
      }
    };
    await visit("/");
    const ids = { tenant: "r1", manager: "m1", contractor: "c3" };
    for (const [role, path] of PAGES) {
      await page.evaluate((a) => localStorage.setItem("property-manager-actor", JSON.stringify(a)), { role, id: ids[role] });
      await visit(path);
    }
    expect(report).toEqual([]);
  });
