import { expect, test } from "@playwright/test";
import { apiSignup, goNav, openApp, openSidebar, PASSWORD, reset, sidebar, who } from "./helpers";

test.beforeEach(async ({ page }) => { await reset(page); });

test("theme toggle lives in the navigation, flips instantly and persists across reload and re-login", async ({ page }) => {
  await openApp(page, "student");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "light");
  await openSidebar(page); await sidebar(page).getByRole("button", { name: "Switch to dark theme" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.reload(); await expect(html).toHaveAttribute("data-theme", "dark");
  await page.evaluate(() => localStorage.clear()); await page.context().clearCookies(); await page.goto("/login");
  await page.getByLabel("Email").fill(who("student").email); await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: /Log in as Student/ }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");   // saved on the account, not only the browser
});

test("age-adaptive design: Class 3 student is 'young', Class 11 'senior', teacher 'adult'", async ({ page }) => {
  await openApp(page, "student", "/chat", { class_level: 3 }); await expect(page.locator("html")).toHaveAttribute("data-age", "young");
  await reset(page); await page.context().clearCookies();
  await openApp(page, "student", "/chat", { class_level: 11 }); await expect(page.locator("html")).toHaveAttribute("data-age", "senior");
  await reset(page); await page.context().clearCookies();
  await openApp(page, "teacher"); await expect(page.locator("html")).toHaveAttribute("data-age", "adult");
});

test("settings: language, voices and speed persist; no profile fields are duplicated", async ({ page }) => {
  await openApp(page, "student"); await goNav(page, "Settings");
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveCount(0); await expect(page.getByLabel("Board")).toHaveCount(0);
  await page.getByRole("radio", { name: "मराठी" }).first().click();
  await expect(page.getByRole("radiogroup", { name: "AI response language" }).getByRole("radio", { name: "मराठी" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("radiogroup", { name: /voices/ })).toHaveCount(3);
  await expect(page.getByRole("radio", { name: /Gauri|Sahil|Meera|Arjun|Aria|Dev/ })).toHaveCount(6);
  await page.getByRole("radiogroup", { name: "Hindi voices" }).getByRole("radio").nth(1).click();
  const speed = page.getByRole("slider", { name: "Speaking speed" });
  await speed.focus(); await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight");
  await page.getByRole("heading", { name: "Settings" }).click();
  const before = await page.getByTestId("speed-value").textContent();
  const saved = await page.request.get("/api/v1/settings"); void saved;
  await page.reload();
  await expect(page.getByRole("radiogroup", { name: "AI response language" }).getByRole("radio", { name: "मराठी" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("radiogroup", { name: "Hindi voices" }).getByRole("radio").nth(1)).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("speed-value")).toHaveText(before!);
  const tts = page.waitForResponse((r) => r.url().includes("/voice/tts"));
  await page.getByRole("button", { name: /Preview Arjun|Preview Meera/ }).first().click(); expect((await tts).status()).toBe(200);
});

test("parents don't get an AI response language option", async ({ page }) => {
  await openApp(page, "parent"); await goNav(page, "Settings");
  await expect(page.getByRole("radiogroup", { name: "AI response language" })).toHaveCount(0);
  await expect(page.getByRole("radiogroup", { name: "English voices" })).toBeVisible();
});

test("change password; delete account removes everything and the old login stops working", async ({ page }) => {
  await openApp(page, "teacher"); await goNav(page, "Settings");
  await page.getByRole("button", { name: "Change password" }).click();
  await page.getByLabel("Current password").fill("Wrong-pass1"); await page.getByLabel("New password").fill("NewPassw0rd");
  await page.getByRole("button", { name: "Change password" }).last().click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByLabel("Current password").fill(PASSWORD); await page.getByRole("button", { name: "Change password" }).last().click();
  await expect(page.getByText(/Password changed/)).toBeVisible();
  await page.getByRole("button", { name: "Delete account" }).click();
  await page.getByLabel("Enter your password to confirm").fill("NewPassw0rd");
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page).toHaveURL(/login/);
  await page.getByRole("radio", { name: "Teacher" }).click(); await page.getByLabel("Email").fill(who("teacher").email); await page.getByLabel("Password", { exact: true }).fill("NewPassw0rd");
  await page.getByRole("button", { name: /Log in as Teacher/ }).click(); await expect(page.getByRole("alert")).toBeVisible(); await expect(page).toHaveURL(/login/);
});

test("profile: edit works for each role-specific field; study material is a real library", async ({ page }) => {
  await openApp(page, "student", "/profile");
  await expect(page.getByTestId("profile-info")).toContainText("Class 7");
  await page.getByRole("button", { name: "Edit Profile" }).click();
  await page.getByLabel("Class", { exact: true }).selectOption("9"); await page.getByLabel("Favourite subjects").fill("Maths, Science");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByTestId("profile-info")).toContainText("Class 9"); await expect(page.getByTestId("profile-info")).toContainText("Maths, Science");
  await expect(page.locator("html")).toHaveAttribute("data-age", "senior");      // class change re-themes the UI
  await goNav(page, "My Study Material");
  await expect(page.getByRole("heading", { name: "My Study Material" })).toBeVisible(); await expect(page.getByTestId("empty-library")).toBeVisible();
  void apiSignup;
});
