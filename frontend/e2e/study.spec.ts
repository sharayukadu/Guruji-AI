import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { apiSignup, goNav, isMobile, openApp, openSidebar, reset, sidebar, type Role } from "./helpers";

test.beforeEach(async ({ page }) => { await reset(page); });
const ROLES: Role[] = ["student", "teacher", "parent"];
const PDF = path.join(process.cwd(), "e2e", "fixtures", "chapter.pdf");
const NOTES = "Photosynthesis is the process by which green plants make food. Chlorophyll in the leaves absorbs sunlight and helps to turn carbon dioxide and water into glucose.";

async function fillForm(page: Page, role: Role, chapter: string, text = NOTES, subject = "Science") {
  if (role !== "student") { await page.getByLabel("Board").selectOption("CBSE"); await page.getByLabel("Class", { exact: true }).selectOption("7"); }
  await page.getByLabel("Subject", { exact: true }).selectOption(subject);
  await page.getByLabel("Chapter or topic name").fill(chapter);
  if (text) await page.getByLabel("Paste text").fill(text);
}

for (const role of ROLES) {
  test(`${role}: add (validation) -> ask -> content -> search/filter -> edit -> delete`, async ({ page }) => {
    await openApp(page, role); await goNav(page, "My Study Material");
    await expect(page.getByRole("heading", { name: "My Study Material" })).toBeVisible();
    await expect(page.getByText("Coming soon")).toHaveCount(0);
    await expect(page.getByTestId("empty-library")).toBeVisible();

    await page.getByRole("button", { name: "Add your first material" }).click();
    await expect(page).toHaveURL(/study-material\/new/);
    if (role === "student") { await expect(page.getByLabel("Board")).toHaveValue("CBSE"); await expect(page.getByLabel("Class", { exact: true })).toHaveValue("7"); }   // prefilled from the profile

    // validation: nothing saved without a valid content source
    await page.getByRole("button", { name: "Save to my library" }).click();
    await expect(page.getByText("Choose or enter a subject.")).toBeVisible(); await expect(page.getByText("Enter the chapter or topic name.")).toBeVisible();
    await expect(page.getByText("Paste your study content, upload a PDF, or both.")).toBeVisible();
    await fillForm(page, role, "Photosynthesis", "too short");
    await page.getByRole("button", { name: "Save to my library" }).click();
    await expect(page.getByText(/Add at least 30 characters/)).toBeVisible(); await expect(page).toHaveURL(/study-material\/new/);

    // save pasted text only
    await page.getByLabel("Paste text").fill(NOTES);
    await page.getByRole("button", { name: "Save to my library" }).click();
    await expect(page.getByTestId("material-title")).toHaveText("Photosynthesis");
    await expect(page.getByText(/Science · Class 7 · CBSE · Pasted text/)).toBeVisible();

    // ask Guruji about it (answer is grounded: the scripted provider echoes the passage it was given)
    await expect(page.getByRole("heading", { name: /Ask about “Photosynthesis”/ })).toBeVisible();
    await page.getByRole("listitem").filter({ hasText: "Summarize this chapter" }).click();
    await expect(page.getByTestId("msg-assistant").last()).toContainText("From your material: Photosynthesis is the process by which green plants");
    await page.getByRole("textbox", { name: "Ask a question about this material" }).fill("What does chlorophyll do?");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByTestId("msg-assistant")).toHaveCount(2);
    // the conversation survives a reload (and stays out of Recents)
    await page.reload();
    await expect(page.getByTestId("msg-user")).toHaveCount(2);
    await expect(page.getByTestId("msg-user").last()).toContainText("What does chlorophyll do?");

    // content tab
    await page.getByRole("radio", { name: "Content" }).click();
    await expect(page.getByTestId("material-content")).toContainText("Chlorophyll in the leaves absorbs sunlight");

    // library: search + filters
    await page.goto("/study-material");
    await expect(page.getByTestId("material-list").getByRole("listitem")).toHaveCount(1);
    await page.getByRole("button", { name: "Add material" }).click();
    await expect(page.getByRole("heading", { name: "Add study material" })).toBeVisible();
    await fillForm(page, role, "The Mughal Empire", "The Mughal Empire was founded by Babur in 1526 after the Battle of Panipat. Akbar later expanded it.", "History");
    await page.getByRole("button", { name: "Save to my library" }).click();
    await expect(page.getByTestId("material-title")).toHaveText("The Mughal Empire");
    await page.goto("/study-material");
    await expect(page.getByTestId("material-list").getByRole("listitem")).toHaveCount(2);
    await page.getByLabel("Search study material").fill("chlorophyll");        // searches inside the content
    await expect(page.getByTestId("material-list").getByRole("listitem")).toHaveCount(1);
    await expect(page.getByRole("link", { name: "Open Photosynthesis" })).toBeVisible();
    await page.getByLabel("Search study material").fill("nothing-matches-this");
    await expect(page.getByTestId("no-results")).toBeVisible();
    await page.getByRole("button", { name: "Clear search and filters" }).click();
    await page.getByLabel("Filter by subject").selectOption("History");
    await expect(page.getByTestId("material-list").getByRole("listitem")).toHaveCount(1);
    await expect(page.getByRole("link", { name: "Open The Mughal Empire" })).toBeVisible();
    await page.getByLabel("Filter by subject").selectOption("");

    // edit
    await page.getByRole("link", { name: "Edit Photosynthesis" }).click();
    await expect(page.getByLabel("Chapter or topic name")).toHaveValue("Photosynthesis");
    await page.getByLabel("Chapter or topic name").fill("Photosynthesis - revised");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByTestId("material-title")).toHaveText("Photosynthesis - revised");

    // delete (confirmation first)
    await page.goto("/study-material");
    await page.getByRole("button", { name: "Delete The Mughal Empire" }).click();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByTestId("material-list").getByRole("listitem")).toHaveCount(2);
    await page.getByRole("button", { name: "Delete The Mughal Empire" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
    await expect(page.getByTestId("material-list").getByRole("listitem")).toHaveCount(1);
    await page.reload();
    await expect(page.getByTestId("material-list").getByRole("listitem")).toHaveCount(1);
  });
}

test("PDF only, PDF + text, replace/remove, and bad files", async ({ page }) => {
  await openApp(page, "teacher", "/study-material/new");
  await fillForm(page, "teacher", "Plants chapter", "");
  // wrong file type is refused before upload
  await page.getByLabel("Upload a PDF").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  await expect(page.getByText("Please choose a PDF file.")).toBeVisible();
  // a scanned/empty "PDF" is rejected by the server with a clear message
  await page.getByLabel("Upload a PDF").setInputFiles({ name: "bad.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\nnot really a pdf") });
  await page.getByRole("button", { name: "Save to my library" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /PDF|read/i }).first()).toBeVisible(); await expect(page).toHaveURL(/study-material\/new/);
  // good PDF only
  await page.getByLabel("Upload a PDF").setInputFiles(PDF);
  await expect(page.getByTestId("pdf-chosen")).toContainText("chapter.pdf");
  await page.getByRole("button", { name: "Save to my library" }).click();
  await expect(page.getByTestId("material-title")).toHaveText("Plants chapter");
  await expect(page.getByText(/PDF \(2 pages\)/)).toBeVisible();
  await page.getByRole("radio", { name: "Content" }).click();
  await expect(page.getByTestId("material-content")).toContainText("Page 2"); await expect(page.getByTestId("material-content")).toContainText("Stomata are tiny pores");
  // the answer is grounded in the PDF text
  await page.getByRole("radio", { name: "Ask Guruji" }).click();
  await page.getByRole("listitem").filter({ hasText: "Summarize this chapter" }).click();
  await expect(page.getByTestId("msg-assistant").last()).toContainText("From your material: Chapter 5: Photosynthesis in Plants");

  // edit: add pasted text next to the PDF (both), then remove the PDF
  await page.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByTestId("pdf-saved")).toContainText("chapter.pdf");
  await page.getByLabel("Paste text").fill(NOTES);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(/Text \+ PDF/)).toBeVisible();
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByRole("button", { name: "Remove saved PDF" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(/Pasted text/).first()).toBeVisible(); await expect(page.getByText(/PDF \(/)).toHaveCount(0);
  // removing the only remaining source is refused
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Paste text").fill("");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Paste your study content, upload a PDF, or both.").first()).toBeVisible();
});

test("a question the material can't answer gets a clear 'not covered' reply", async ({ page }) => {
  await openApp(page, "student", "/study-material/new");
  const long = Array.from({ length: 120 }, (_, i) => `Fact ${i}: the mitochondria is the powerhouse of the cell and produces energy for plants and animals.`).join(" ");
  await fillForm(page, "student", "Cells", long, "Biology");
  await page.getByRole("button", { name: "Save to my library" }).click();
  await expect(page.getByTestId("material-title")).toHaveText("Cells");
  await page.getByRole("textbox", { name: "Ask a question about this material" }).fill("Who won the football world cup in Brazil?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByTestId("msg-assistant").last()).toContainText("isn't covered in your saved material");
});

test("materials are private: another account cannot see or open them", async ({ page }) => {
  await openApp(page, "student", "/study-material/new");
  await fillForm(page, "student", "Secret notes");
  await page.getByRole("button", { name: "Save to my library" }).click();
  await expect(page.getByTestId("material-title")).toHaveText("Secret notes");
  const url = page.url();
  // switch to a different account (signup sets a new session cookie)
  await page.request.post("/api/v1/auth/logout");
  await apiSignup(page, "parent");
  await page.goto("/study-material");
  await expect(page.getByTestId("empty-library")).toBeVisible();
  await page.goto(url);
  await expect(page.getByRole("heading", { name: "We couldn't find that material" })).toBeVisible();
});

test("age-adaptive: playful for Class 1-5 students, plain for older students", async ({ page }) => {
  await openApp(page, "student", "/study-material", { class_level: 3 });
  await expect(page.locator("html")).toHaveAttribute("data-age", "young");
  await expect(page.getByRole("heading", { name: /My Study Material/ }).locator(".only-young")).toBeVisible();
  await page.request.post("/api/v1/auth/logout"); await reset(page);
  await openApp(page, "student", "/study-material", { class_level: 11 });
  await expect(page.locator("html")).toHaveAttribute("data-age", "senior");
  await expect(page.getByRole("heading", { name: /My Study Material/ }).locator(".only-young")).toBeHidden();
});

test("branding: nav bar shows logo + tagline; no logo on the home screen; login and signup brand identically", async ({ page }) => {
  await openApp(page, "student", "/chat");
  const side = sidebar(page);
  if (isMobile(page)) await openSidebar(page);
  await expect(side.getByText("Guruji AI", { exact: true })).toBeVisible();
  await expect(side.getByText("Learn. Ask. Understand.")).toBeVisible();
  const navWord = await side.getByText("Guruji AI", { exact: true }).evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  expect(navWord).toBeGreaterThan(21);                                   // was 21px before; now slightly larger
  if (isMobile(page)) await page.keyboard.press("Escape");
  // no extra logo in the home/chat area, greeting untouched
  const hero = page.getByTestId("conversation");
  await expect(hero.getByRole("heading", { name: /Hi Ashu/ })).toBeVisible();
  await expect(hero.getByText("Guruji AI", { exact: true })).toHaveCount(0);
  await expect(hero.getByText("Learn. Ask. Understand.")).toHaveCount(0);
  // other feature pages carry no logo either
  for (const url of ["/practice-quiz", "/study-material"]) { await page.goto(url); await expect(page.locator("main").getByText("Guruji AI", { exact: true })).toHaveCount(0); }
  // login and signup: identical logo, wordmark and tagline
  await page.request.post("/api/v1/auth/logout");
  const measure = async (u: string) => { await page.goto(u); const w = page.getByText("Guruji AI", { exact: true }).first(); const t = page.getByText("Learn. Ask. Understand.");
    await expect(t).toBeVisible(); const a = await w.boundingBox(); const b = await t.boundingBox(); return JSON.stringify([a, b]); };
  expect(await measure("/login")).toBe(await measure("/signup"));
});
