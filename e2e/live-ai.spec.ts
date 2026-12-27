import { expect, test } from "@playwright/test";

// The build with an AI model switched on, against the stand-in in fake-ai.mjs.
test.use({ baseURL: `http://localhost:${Number(process.env.E2E_PORT ?? 43217) + 2}` });

test("a model collects a repair, the renter still confirms it", async ({ page }) => {
  await page.goto("/demo");
  await page.getByTestId("role-tenant").click();
  const box = page.getByLabel("Describe a problem or ask a question...");
  await box.fill("My shower keeps dripping");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Model: How bad is it?")).toBeVisible();
  await page.getByRole("button", { name: "Just a little" }).click();
  await expect(page.getByText("Model: I have enough.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Send to manager" }).click();
  await expect(page.getByText("Request T-105 is with your manager", { exact: false })).toBeVisible();
});

test("the scripted agent answers when the model fails, and safety never waits for it", async ({ page }) => {
  await page.goto("/demo");
  await page.getByTestId("role-tenant").click();
  await page.getByLabel("Describe a problem or ask a question...").fill("My radiators are cold, are you overloaded?");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Tap the room on your floor plan")).toBeVisible();
  let asked = false;
  page.on("request", (r) => { if (r.url().endsWith("/api/agent")) asked = true; });
  await page.getByLabel("Message the AI agent...").fill("I smell gas");
  await page.keyboard.press("Enter");
  await expect(page.getByText("0800-9009", { exact: false })).toBeVisible();
  expect(asked).toBe(false);
});

test("the model endpoint refuses other sites, bad input and large bodies", async ({ request }) => {
  const post = (data: unknown, headers = {}) => request.post("/api/agent", { data, headers }).then((r) => r.status());
  expect(await post({}, { "sec-fetch-site": "cross-site" })).toBe(403);
  expect(await post({}, { origin: "https://example.com" })).toBe(403);
  expect(await post({ text: "hi" })).toBe(400);
  expect(await post({ text: "x".repeat(800_000) })).toBe(400);
});

test("the model hands a question to a person, and the manager hears when it stops answering", async ({ page }) => {
  await page.goto("/demo");
  await page.getByTestId("role-tenant").click();
  await page.getByLabel("Describe a problem or ask a question...").fill("Can I get a dog?");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Model: shall I pass it on?")).toBeVisible();
  await page.getByRole("button", { name: "Ask my manager" }).click();
  await expect(page.getByText("is with your manager. They will answer here.", { exact: false })).toBeVisible();

  await page.goto("/demo");
  await page.getByTestId("role-tenant").click();
  await page.getByLabel("Describe a problem or ask a question...").fill("My radiators are cold, are you overloaded?");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Tap the room on your floor plan")).toBeVisible();
  await page.getByLabel("Message the AI agent...").fill("the bedroom, overloaded again");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Is the whole home cold, or just part of it?")).toBeVisible();
  await page.goto("/demo");
  await page.getByTestId("role-manager").click();
  await expect(page.getByText("The AI model doesn't answer.", { exact: false })).toBeVisible();
});
