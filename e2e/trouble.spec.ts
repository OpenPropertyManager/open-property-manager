import { expect, test, type Page } from "@playwright/test";

/** Things that go wrong in real life: blocked or damaged storage, a server that is down, impatient fingers, two tabs. */
let crashes: string[];
test.beforeEach(({ page }) => {
  crashes = [];
  page.on("pageerror", (e) => crashes.push(e.message));
});

const main = (page: Page) => page.locator("#content");
const title = (page: Page) => main(page).locator("h1").first();
async function as(page: Page, role: "tenant" | "manager" | "contractor" | "owner") {
  await page.goto("/demo");
  await page.getByTestId(`role-${role}`).click();
  await expect(title(page)).toBeVisible();
}
const records = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("property-manager-demo") ?? "null"));
const store = (page: Page, key: string, value: unknown) =>
  page.evaluate(([k, v]) => localStorage.setItem(k, v), [`property-manager-${key}`, typeof value === "string" ? value : JSON.stringify(value)]);

async function writeToOffice(page: Page, text: string) {
  await page.getByLabel("Message").fill(text);
  await page.getByRole("button", { name: "Send message" }).click();
}

test("the demo works when the browser blocks storage", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, "localStorage", { get() { throw new DOMException("denied", "SecurityError"); } }));
  await as(page, "tenant");
  await page.getByRole("link", { name: "Contact", exact: true }).first().click();
  await writeToOffice(page, "Can you hear me?");
  await expect(main(page).getByText("Can you hear me?")).toBeVisible();
  expect(crashes).toEqual([]);
});

test("damaged saved data starts the demo fresh", async ({ page }) => {
  await writeSomething(page);
  const good = await records(page);
  for (const bad of ["{{{", "null", "[]", { version: good.version }, { ...good, residents: null }, { ...good, tickets: {} }]) {
    await store(page, "demo", bad);
    await page.goto("/dashboard/admin");
    await expect(title(page)).toBeVisible();
  }
  expect(crashes).toEqual([]);
});

/** Saves once, so there are records in the browser. */
async function writeSomething(page: Page) {
  await as(page, "tenant");
  await page.goto("/dashboard/contact");
  await writeToOffice(page, "Good morning");
  await expect(main(page).getByText("Good morning")).toBeVisible();
  await as(page, "manager");
}

test("records that can't be shown offer a way back", async ({ page }) => {
  await writeSomething(page);
  const good = await records(page);
  await store(page, "demo", { ...good, homes: [null], residents: [null], tickets: [null] });
  await page.goto("/dashboard/admin");
  await expect(page.getByRole("heading", { name: "This page can't be shown" })).toBeVisible();
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(title(page)).toBeVisible();
});

test("someone who isn't in the records becomes the first renter", async ({ page }) => {
  await page.goto("/demo");
  for (const who of [{ role: "king", id: "x" }, { role: "tenant", id: "r999" }, { role: "toString", id: "r1" }]) {
    await store(page, "actor", who);
    for (const path of ["", "/profile", "/home", "/invoices"]) {
      await page.goto(`/dashboard${path}`);
      await expect(title(page)).toBeVisible();
    }
  }
  expect(crashes).toEqual([]);
});

test("a server that can't answer never shows the made-up records", async ({ page }) => {
  let down = true;
  await page.route("**/api/session", (r) => (down ? r.fulfill({ status: 503, body: "" }) : r.continue()));
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "This page can't be shown" })).toBeVisible();
  await expect(page.getByText("Noor")).toHaveCount(0);
  down = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(title(page)).toBeVisible();
});

test("a full browser says so and keeps what you wrote", async ({ page }) => {
  await as(page, "tenant");
  await page.goto("/dashboard/contact");
  await page.evaluate(() => {
    for (let i = 0, size = 1e6; size > 10; i++)
      try { localStorage.setItem(`x${i}`, "y".repeat(size)); } catch { size = Math.floor(size / 2); }
  });
  await writeToOffice(page, "Hello there");
  await expect(page.getByText("Your browser storage is full")).toBeVisible();
  await expect(page.getByLabel("Message")).toHaveValue("Hello there");
});

test("a double click sends once", async ({ page }) => {
  await as(page, "tenant");
  await page.goto("/dashboard/contact");
  await page.getByLabel("Message").fill("Only once");
  await page.getByRole("button", { name: "Send message" }).dblclick();
  await expect(page.getByText("Your message is with your manager").first()).toBeVisible();
  await expect(main(page).getByText("Only once")).toBeVisible();
  await expect(page).toHaveURL(/contact$/);
  expect((await records(page)).requests.filter((r: { message: string }) => r.message === "Only once")).toHaveLength(1);
});

test("two tabs show the same records", async ({ page, context }) => {
  await as(page, "tenant");
  await page.goto("/dashboard/contact");
  const other = await context.newPage();
  await other.goto("/dashboard/contact");
  await writeToOffice(other, "From the other tab");
  await expect(main(page).getByText("From the other tab")).toBeVisible();
  await writeToOffice(page, "And back");
  await expect(main(other).getByText("And back")).toBeVisible();
  const { requests } = await records(page);
  expect(new Set(requests.map((r: { id: string }) => r.id)).size).toBe(requests.length);
});

test("paying works on a plain address in your own network", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(crypto, "randomUUID", { value: undefined }));
  await as(page, "tenant");
  await page.goto("/dashboard/invoices/pay?id=F-2001");
  await main(page).getByRole("button", { name: /pay/i }).first().click();
  await expect.poll(async () => (await records(page))?.invoices.find((i: { id: string }) => i.id === "F-2001").status).toBe("paid");
});

test("text from people stays text", async ({ page }) => {
  await as(page, "tenant");
  await page.goto("/dashboard/chat");
  await main(page).getByRole("textbox").fill('<img src=x onerror="window.hacked=1"> the kitchen tap leaks {id} $&');
  await page.keyboard.press("Enter");
  await expect(main(page).getByText("onerror").first()).toBeVisible();
  expect(await page.evaluate(() => "hacked" in window)).toBe(false);
});

test("a window gives the keyboard back to the button that opened it", async ({ page }) => {
  await as(page, "manager");
  await page.goto("/dashboard/admin/residents");
  const button = main(page).getByRole("button", { name: /import/i }).first();
  await button.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(button).toBeFocused();
  const search = page.getByRole("button", { name: /^Search/ }).filter({ visible: true });
  await search.click();
  await expect(page.getByRole("combobox")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(search).toBeFocused();
});

test("a renter can always say that it's dangerous, or somewhere else", async ({ page }) => {
  await as(page, "tenant");
  await page.goto("/dashboard/chat");
  const box = main(page).getByRole("textbox");
  await box.fill("Blorp the thingamajig");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "It's dangerous" }).click();
  await expect(main(page).getByText("Call 112", { exact: false }).first()).toBeVisible();

  await page.goto("/dashboard/chat");
  await box.fill("It is leaking");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Somewhere else" }).click();
  await expect(main(page).getByText("Somewhere else").last()).toBeVisible();
  await expect(page.getByRole("button", { name: "Kitchen", exact: true })).toHaveCount(0);
});

test("very long names stay on the screen of a phone", async ({ page }) => {
  await writeSomething(page);
  const long = "Wolfeschlegelsteinhausenbergerdorff".repeat(3);
  const good = await records(page);
  await store(page, "demo", { ...good, residents: good.residents.map((r: object) => ({ ...r, name: long, email: `${long}@example.com` })) });
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ["", "/residents", "/invoices", "/tickets", "/leases", "/contact-requests"]) {
    await page.goto(`/dashboard/admin${path}`);
    await expect(title(page)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
  }
});
