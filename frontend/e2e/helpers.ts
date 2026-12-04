import { expect, type Page } from "@playwright/test";

export type Role = "student" | "teacher" | "parent";
export const PASSWORD = "Passw0rd!x";
const BODY: Record<Role, object> = {
  student: { role: "student", name: "Asha Patil", nickname: "Ashu", email: "asha@example.com", board: "CBSE", class_level: 7, medium: "English" },
  teacher: { role: "teacher", name: "Meena Rao", email: "meena@example.com", board: "ICSE", teaching_classes: [6, 7] },
  parent: { role: "parent", name: "Ravi Kumar", email: "ravi@example.com" },
};
export const who = (r: Role) => BODY[r] as { name: string; email: string };

const BACKEND = `http://127.0.0.1:${process.env.E2E_PORT ?? "8100"}`;
export async function reset(page: Page) { expect((await page.request.post(`${BACKEND}/__e2e__/reset`)).ok()).toBeTruthy(); }
export const control = (page: Page, path: string) => page.request.post(`${BACKEND}/__e2e__/${path}`);

/** Create an account through the real API (fast), leaving the browser logged in via the refresh cookie. */
export async function apiSignup(page: Page, role: Role, over: object = {}) {
  const r = await page.request.post("/api/v1/auth/signup", { data: { ...BODY[role], password: PASSWORD, consent_accepted: true, ...over } });
  expect(r.status(), await r.text()).toBe(201);
}
export async function openApp(page: Page, role: Role, path = "/chat", over: object = {}) {
  await apiSignup(page, role, over); await page.goto(path);
  await expect(page.getByRole("button", { name: "New Chat" }).first()).toBeVisible();
}

export const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1280) < 768;
/** On mobile the sidebar is a drawer: open it first. */
export async function openSidebar(page: Page) {
  if (isMobile(page)) { await page.getByRole("button", { name: "Open menu" }).click(); await expect(page.getByRole("button", { name: "New Chat" }).first()).toBeVisible(); }
}
export const sidebar = (page: Page) => (isMobile(page) ? page.locator("div.fixed.inset-0.z-50 >> div.absolute.inset-y-0") : page.getByRole("complementary", { name: "Sidebar" }));
export async function goNav(page: Page, name: string) { await openSidebar(page); await sidebar(page).getByRole("link", { name }).click(); }

export async function send(page: Page, text: string) {
  await page.getByRole("textbox", { name: "Message" }).fill(text); await page.getByRole("button", { name: "Send message" }).click();
}
