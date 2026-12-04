import { expect, test } from "@playwright/test";
import { openApp, reset } from "./helpers";

test.beforeEach(async ({ page }) => { await reset(page); });

test("voice mode: connect, listen, speak, transcript, pause/resume, end saves the conversation to Recents", async ({ page }) => {
  await openApp(page, "student");
  await page.getByRole("button", { name: "Start voice conversation" }).click();
  const dlg = page.getByRole("dialog", { name: "Voice conversation" });
  await expect(dlg).toBeVisible();
  await expect(dlg.getByTestId("voice-status")).toHaveText(/Listening|Guruji is speaking/, { timeout: 15000 });
  await expect(dlg).toContainText("Headphones work best");
  await dlg.getByRole("button", { name: "Show transcript" }).click();
  const tr = dlg.getByTestId("voice-transcript");
  await expect(tr).toContainText("what is gravity", { timeout: 10000 });
  await expect(tr).toContainText("Gravity pulls things together.", { timeout: 10000 });
  await dlg.getByRole("button", { name: "Pause" }).click();
  await expect(dlg.getByTestId("voice-status")).toHaveText(/Paused/);
  await dlg.getByRole("button", { name: "Resume" }).click();
  await expect(dlg.getByTestId("voice-status")).toHaveText(/Listening|speaking/);
  await dlg.getByRole("button", { name: "End conversation" }).click();
  await expect(dlg).toHaveCount(0);
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}/, { timeout: 10000 });
  await expect(page.getByTestId("msg-user")).toContainText("what is gravity");
  await expect(page.getByTestId("msg-assistant")).toContainText("Gravity pulls things together.");
});

test("voice mode: blocked microphone shows guidance and a 'use typing instead' path", async ({ browser }) => {
  const ctx = await browser.newContext({ baseURL: "http://localhost:5174", permissions: [] });
  const page = await ctx.newPage();
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("denied", "NotAllowedError")); });
  await reset(page); await openApp(page, "parent");
  await page.getByRole("button", { name: "Start voice conversation" }).click();
  const dlg = page.getByRole("dialog", { name: "Voice conversation" });
  await expect(dlg.getByRole("heading", { name: "Microphone is blocked" })).toBeVisible();
  await expect(dlg).toContainText("Set Microphone to");
  await dlg.getByRole("button", { name: "Use typing instead" }).click();
  await expect(dlg).toHaveCount(0);
  await page.getByRole("textbox", { name: "Message" }).fill("typing works"); await expect(page.getByRole("button", { name: "Send message" })).toBeEnabled();
  await ctx.close();
});

test("voice mode: a missing microphone is explained", async ({ browser }) => {
  const ctx = await browser.newContext({ baseURL: "http://localhost:5174" }); const page = await ctx.newPage();
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("none", "NotFoundError")); });
  await reset(page); await openApp(page, "teacher");
  await page.getByRole("button", { name: "Start voice conversation" }).click();
  await expect(page.getByRole("heading", { name: "No microphone found" })).toBeVisible(); await ctx.close();
});

test("voice typing: dictated text lands in the editable message box, never auto-sent", async ({ page }) => {
  await page.addInitScript(() => {
    class FakeSR { lang = ""; continuous = false; interimResults = false; onresult: any; onend: any; onerror: any;
      start() { setTimeout(() => { this.onresult?.({ resultIndex: 0, results: Object.assign([Object.assign([{ transcript: "what is an atom" }], { isFinal: true })], { length: 1 }) }); this.onend?.(); }, 150); }
      stop() { this.onend?.(); } abort() { this.onend?.(); } }
    (window as any).webkitSpeechRecognition = FakeSR; (window as any).SpeechRecognition = FakeSR;
  });
  await openApp(page, "student");
  await page.getByRole("button", { name: /Start voice typing|Voice typing/ }).first().click();
  await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue(/what is an atom/);
  await expect(page.getByTestId("msg-user")).toHaveCount(0);
  await page.getByRole("textbox", { name: "Message" }).fill("what is an atom exactly?");
  await page.getByRole("button", { name: "Send message" }).click(); await expect(page.getByTestId("msg-user")).toContainText("exactly?");
});
