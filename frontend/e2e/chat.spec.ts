import { expect, test } from "@playwright/test";
import { control, isMobile, openApp, openSidebar, reset, send, sidebar } from "./helpers";

test.beforeEach(async ({ page }) => { await reset(page); });

test("welcome screen greets by name, offers suggested prompts and a role illustration", async ({ page }) => {
  await openApp(page, "student");
  await expect(page.getByRole("heading", { name: /Hi Ashu/ })).toBeVisible();
  const prompts = page.getByRole("list", { name: "Suggested prompts" }).getByRole("listitem");
  expect(await prompts.count()).toBeGreaterThanOrEqual(3);
  await prompts.first().click();
  await expect(page.getByTestId("msg-assistant").first()).toContainText("Photosynthesis", { timeout: 10000 });
});

test("streaming reply renders markdown, appears in Recents, and survives reload", async ({ page }) => {
  await openApp(page, "teacher");
  await send(page, "Explain photosynthesis");
  await expect(page.getByTestId("msg-user")).toContainText("Explain photosynthesis");
  await expect(page.getByTestId("msg-assistant")).toContainText("from sunlight, water and carbon dioxide.", { timeout: 10000 });
  await expect(page.getByTestId("msg-assistant").locator("strong")).toHaveText("sunlight");
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}/);
  await openSidebar(page);
  await expect(page.locator("[data-testid=recents]:visible").getByText("Explain photosynthesis").first()).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("msg-assistant")).toContainText("carbon dioxide.");
});

test("message actions: copy, feedback, regenerate, read aloud", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
  await openApp(page, "student");
  await send(page, "Hi Guruji");
  const a = page.getByTestId("msg-assistant"); await expect(a).toContainText("carbon dioxide.", { timeout: 10000 });
  await a.getByRole("button", { name: "Copy" }).click();
  await expect(page.getByText(/Copied/i).first()).toBeVisible();
  await a.getByRole("button", { name: "Good answer" }).click(); await expect(a.getByRole("button", { name: "Good answer" })).toHaveAttribute("aria-pressed", "true");
  await a.getByRole("button", { name: "Bad answer" }).click(); await expect(a.getByRole("button", { name: "Bad answer" })).toHaveAttribute("aria-pressed", "true");
  await expect(a.getByRole("button", { name: "Good answer" })).toHaveAttribute("aria-pressed", "false");
  const tts = page.waitForResponse((r) => r.url().includes("/voice/tts") && r.status() === 200);
  await a.getByRole("button", { name: "Read aloud" }).click(); await tts;
  await a.getByRole("button", { name: /Stop reading|Read aloud/ }).click();
  await a.getByRole("button", { name: "Regenerate" }).click();
  await expect(a).toContainText("carbon dioxide.", { timeout: 10000 }); await expect(page.getByTestId("msg-assistant")).toHaveCount(1);
});

test("AI failure shows a friendly error, no fake reply, and Try again works", async ({ page }) => {
  await openApp(page, "student");
  await control(page, "fail-next-stream");
  await send(page, "Will this fail?");
  const bubble = page.getByTestId("msg-assistant");
  await expect(bubble).toContainText("Try again", { timeout: 10000 });
  await expect(bubble.getByRole("button", { name: "Copy" })).toHaveCount(0);   // an error is not a reply: no copy/feedback actions
  await expect(bubble).not.toContainText("carbon dioxide");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByTestId("msg-assistant")).toContainText("carbon dioxide.", { timeout: 10000 });
  await expect(page.getByTestId("msg-user")).toHaveCount(1);
});

test("New Chat is visible, starts fresh, and chats are searchable", async ({ page }) => {
  await openApp(page, "parent");
  await send(page, "Alpha topic"); await expect(page.getByTestId("msg-assistant")).toContainText("carbon dioxide.", { timeout: 10000 });
  await openSidebar(page); await sidebar(page).getByRole("button", { name: "New Chat" }).click();
  await expect(page).toHaveURL(/\/chat$/); await expect(page.getByTestId("msg-user")).toHaveCount(0);
  await send(page, "Beta topic"); await expect(page.getByTestId("msg-assistant")).toContainText("carbon dioxide.", { timeout: 10000 });
  await openSidebar(page);
  await sidebar(page).getByRole("button", { name: "Search chats" }).click();
  await sidebar(page).getByLabel("Search chats").last().fill("alpha");
  await expect(page.locator("[data-testid=recents]:visible").getByText("Alpha topic")).toBeVisible();
  await expect(page.locator("[data-testid=recents]:visible").getByText("Beta topic")).toHaveCount(0);
  await sidebar(page).getByLabel("Search chats").last().fill("zzzz");
  await expect(page.getByText("No chats match your search.")).toBeVisible();
});

test("three-dot menu floats over the list (no layout shift); rename persists; delete asks first", async ({ page }) => {
  await openApp(page, "student");
  for (const t of ["One question", "Two question", "Three question"]) {
    await openSidebar(page); await sidebar(page).getByRole("button", { name: "New Chat" }).click();
    await send(page, t); await expect(page.getByTestId("msg-assistant")).toContainText("carbon dioxide.", { timeout: 10000 });
  }
  await openSidebar(page);
  const list = page.locator("[data-testid=recents]:visible");
  const row = (t: string) => list.locator("a", { hasText: t });
  const before = await Promise.all(["One question", "Two question", "Three question"].map(async (t) => (await row(t).boundingBox())!));
  await list.getByRole("button", { name: "Options for Two question" }).click();
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  const after = await Promise.all(["One question", "Two question", "Three question"].map(async (t) => (await row(t).boundingBox())!));
  after.forEach((b, i) => { expect(b.y).toBeCloseTo(before[i].y, 0); expect(b.height).toBeCloseTo(before[i].height, 0); });
  // it overlays: the menu is a fixed-position portal outside the list
  expect(await menu.evaluate((el) => getComputedStyle(el).position)).toBe("fixed");
  expect(await list.locator("[role=menu]").count()).toBe(0);
  await page.keyboard.press("Escape"); await expect(menu).toHaveCount(0);

  await list.getByRole("button", { name: "Options for Two question" }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await page.getByLabel("Chat title").fill("Renamed chat"); await page.getByRole("button", { name: "Save" }).click();
  await expect(list.getByText("Renamed chat")).toBeVisible(); await expect(list.getByText("Two question")).toHaveCount(0);
  await page.reload(); await openSidebar(page); await expect(page.locator("[data-testid=recents]:visible").getByText("Renamed chat")).toBeVisible();

  await page.locator("[data-testid=recents]:visible").getByRole("button", { name: "Options for Renamed chat" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect(page.getByRole("dialog")).toContainText("This can't be undone");
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await expect(page.locator("[data-testid=recents]:visible").getByText("Renamed chat")).toBeVisible();
  await page.locator("[data-testid=recents]:visible").getByRole("button", { name: "Options for Renamed chat" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.locator("[data-testid=recents]:visible").getByText("Renamed chat")).toHaveCount(0);
  await expect(page.locator("[data-testid=recents]:visible").getByText("One question")).toBeVisible();
  void isMobile;
});
