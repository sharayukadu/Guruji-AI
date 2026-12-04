import { expect, test } from "@playwright/test";
import { apiSignup, control, goNav, openApp, openSidebar, PASSWORD, reset, sidebar, who, type Role } from "./helpers";

test.beforeEach(async ({ page }) => { await reset(page); });

const ROLES: Role[] = ["student", "teacher", "parent"];

test("signup page shows role cards with avatars and role-specific fields", async ({ page }) => {
  await page.goto("/signup");
  await expect(page.getByRole("radio", { name: /Student/ })).toBeVisible();
  await expect(page.getByLabel("Board")).toBeVisible(); await expect(page.getByLabel("Class")).toBeVisible(); await expect(page.getByLabel("Medium of education")).toBeVisible();
  await page.getByRole("radio", { name: /Teacher/ }).click();
  await expect(page.getByLabel("Board")).toBeVisible(); await expect(page.getByLabel("Class", { exact: true })).toHaveCount(0);
  await page.getByRole("radio", { name: /Parent/ }).click();
  await expect(page.getByLabel("Board")).toHaveCount(0);
  await expect(page.getByLabel("Full name")).toBeVisible();
});

test("signup requires the consent checkbox and validates fields", async ({ page }) => {
  await page.goto("/signup");
  await page.getByRole("radio", { name: /Parent/ }).click();
  await page.getByRole("button", { name: /Create Parent account/ }).click();
  await expect(page.getByText("Please enter your name.")).toBeVisible();
  await expect(page.getByText("Please accept the privacy notice to continue.")).toBeVisible();
  await page.getByLabel("Full name").fill("Ravi Kumar"); await page.getByLabel("Email").fill("ravi@example.com"); await page.getByLabel("Password", { exact: true }).fill("short");
  await page.getByRole("button", { name: /Create Parent account/ }).click();
  await expect(page.getByText("At least 8 characters, with a letter and a number.", { exact: false }).first()).toBeVisible();
  await expect(page).toHaveURL(/signup/);
  await page.getByRole("button", { name: "privacy notice" }).click();
  await expect(page.getByRole("dialog")).toBeVisible(); await page.keyboard.press("Escape"); await expect(page.getByRole("dialog")).toHaveCount(0);
});

for (const role of ROLES) {
  test(`${role}: sign up through the form lands in chat with the right avatar and profile heading`, async ({ page }) => {
    await page.goto("/signup");
    await page.getByRole("radio", { name: new RegExp(role, "i") }).click();
    await page.getByLabel("Full name").fill(who(role).name); await page.getByLabel("Email").fill(who(role).email); await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    if (role !== "parent") await page.getByLabel("Board").selectOption("CBSE");
    if (role === "student") { await page.getByLabel("Class", { exact: true }).selectOption("7"); await page.getByLabel("Medium of education").selectOption("English"); }
    await page.getByLabel(/I have read and accept/).check();
    await page.getByRole("button", { name: /Create .* account/ }).click();
    await expect(page).toHaveURL(/\/chat/);
    await openSidebar(page);
    await expect(sidebar(page).getByRole("img", { name: `${role[0].toUpperCase()}${role.slice(1)} avatar` })).toBeVisible();
    await sidebar(page).getByRole("link", { name: "Profile" }).click();
    await expect(page.getByRole("heading", { name: `${role[0].toUpperCase()}${role.slice(1)} Profile` })).toBeVisible();
    await expect(page.getByTestId("profile-info")).toContainText(who(role).email);
  });
}

test("login: wrong password is a friendly error; correct role+password works; wrong role is refused", async ({ page }) => {
  await apiSignup(page, "teacher"); await page.context().clearCookies();
  await page.goto("/login");
  await expect(page).toHaveURL(/login/);
  await page.getByRole("radio", { name: "Teacher" }).click();
  await page.getByLabel("Email").fill(who("teacher").email); await page.getByLabel("Password", { exact: true }).fill("Wrong-pass1");
  await page.getByRole("button", { name: /Log in as Teacher/ }).click();
  await expect(page.getByRole("alert")).toBeVisible(); await expect(page).toHaveURL(/login/);
  // same email but as a Student: the role is chosen by the user, never inferred, so no teacher account is exposed
  await page.getByRole("radio", { name: "Student" }).click(); await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: /Log in as Student/ }).click();
  await expect(page.getByRole("alert")).toBeVisible(); await expect(page).toHaveURL(/login/);
  await page.getByRole("radio", { name: "Teacher" }).click();
  await page.getByRole("button", { name: /Log in as Teacher/ }).click();
  await expect(page).toHaveURL(/\/chat/);
});

test("a student may sign up with a parent's email, and both accounts coexist with separate data", async ({ page }) => {
  await apiSignup(page, "parent", { email: "family@example.com" });
  await apiSignup(page, "student", { email: "family@example.com" });
  await page.context().clearCookies(); await page.goto("/login");
  await page.getByRole("radio", { name: "Parent" }).click(); await page.getByLabel("Email").fill("family@example.com"); await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: /Log in as Parent/ }).click();
  await expect(page).toHaveURL(/\/chat/);
  await openSidebar(page); await expect(sidebar(page).getByRole("img", { name: "Parent avatar" })).toBeVisible();
});

test("session survives a reload; logout (at the bottom of Profile) ends it and protects routes", async ({ page }) => {
  await openApp(page, "student");
  await page.reload(); await expect(page.getByRole("button", { name: "New Chat" }).first()).toBeVisible();
  await goNav(page, "Profile");
  const logout = page.getByRole("button", { name: "Log out" });
  const nameBox = await page.getByRole("heading", { name: "Student Profile" }).boundingBox(); const outBox = await logout.boundingBox();
  expect(outBox!.y).toBeGreaterThan(nameBox!.y + 200);   // logout sits at the bottom of the page
  await logout.click(); await page.getByRole("dialog").getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/login/);
  await page.goto("/settings"); await expect(page).toHaveURL(/login/);
  await page.reload(); await expect(page).toHaveURL(/login/);
});

test("expired session: access token rejected and refresh revoked -> login page with a notice", async ({ page }) => {
  await openApp(page, "student", "/profile");
  await control(page, "revoke-sessions");
  await page.route("**/api/v1/users/me", (r) => r.request().method() === "PATCH"
    ? r.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: { code: "token_expired", message: "expired", request_id: "x" } }) }) : r.continue());
  await page.getByRole("button", { name: "Edit Profile" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Asha P"); await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/login/);
  await expect(page.getByText("Your session expired. Please log in again.")).toBeVisible();
});
