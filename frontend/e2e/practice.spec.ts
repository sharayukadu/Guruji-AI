import { expect, test } from "@playwright/test";
import { goNav, openApp, reset, type Role } from "./helpers";

test.beforeEach(async ({ page }) => { await reset(page); });
const ROLES: Role[] = ["student", "teacher", "parent"];

for (const role of ROLES) {
  test(`${role}: Practice shows answers & explanations; Quiz scores and reviews`, async ({ page }) => {
    await openApp(page, role); await goNav(page, "Practice & Quiz");
    await expect(page.getByRole("heading", { name: "Practice & Quiz" })).toBeVisible();
    await expect(page.getByRole("radio", { name: "Practice" })).toBeVisible(); await expect(page.getByRole("radio", { name: "Quiz" })).toBeVisible();
    // Class dropdown is for Teacher/Parent only
    await expect(page.getByLabel("Class")).toHaveCount(role === "student" ? 0 : 1);

    // validation
    await page.getByRole("button", { name: "Start practice" }).click();
    await expect(page.getByText("Enter a subject.")).toBeVisible();

    // ---- Practice
    await page.getByLabel("Subject").fill("Science"); await page.getByLabel("Topic").fill("Photosynthesis");
    await page.getByRole("radio", { name: "Hard" }).click(); await page.getByRole("radio", { name: "3", exact: true }).click();
    if (role !== "student") await page.getByLabel("Class").selectOption("6");
    await page.getByRole("button", { name: "Start practice" }).click();
    await expect(page.getByRole("region", { name: "Question 3" })).toBeVisible();
    await expect(page.getByRole("region", { name: /Question \d/ })).toHaveCount(3);
    const q1 = page.getByRole("region", { name: "Question 1" });
    await expect(q1.getByText("Because 0.")).toHaveCount(0);
    await q1.getByRole("button").nth(0).click();       // Q1 correct index = 0
    await expect(q1.getByText("Correct!")).toBeVisible(); await expect(q1.getByText("Because 0.")).toBeVisible();
    const q2 = page.getByRole("region", { name: "Question 2" });
    await q2.getByRole("button").nth(3).click();       // Q2 correct = 1 -> wrong
    await expect(q2.getByText("Not quite.")).toBeVisible(); await expect(q2.locator('[data-state="correct"]')).toBeVisible(); await expect(q2.locator('[data-state="wrong"]')).toBeVisible();
    const q3 = page.getByRole("region", { name: "Question 3" });
    await q3.getByRole("button", { name: "Show answer" }).click(); await expect(q3.getByText("Because 2.")).toBeVisible();
    await page.getByRole("button", { name: "New practice set" }).click();
    await expect(page.getByLabel("Subject")).toBeVisible();

    // ---- Quiz
    await page.getByRole("radio", { name: "Quiz" }).click();
    await page.getByLabel("Subject").fill("Maths"); await page.getByLabel("Topic").fill("Fractions"); await page.getByRole("radio", { name: "3", exact: true }).click();
    await page.getByRole("button", { name: "Start quiz" }).click();
    await expect(page.getByText("Question 1 of 3")).toBeVisible();
    await expect(page.getByText("Because")).toHaveCount(0);                     // no answers leak during the quiz
    await page.getByRole("radio", { name: /A0/ }).click();                       // correct
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByRole("radio", { name: /D1/ }).click();                       // wrong (correct=B1)
    await page.getByRole("button", { name: "Go to question 3" }).click();       // dot navigation; leave Q3 unanswered
    await page.getByRole("button", { name: "Submit quiz" }).click();
    await expect(page.getByRole("dialog")).toContainText("answered 2 of 3");
    await page.getByRole("dialog").getByRole("button", { name: "Submit" }).click();
    await expect(page.getByTestId("score")).toHaveText("1/3");
    await expect(page.getByRole("region", { name: "Review question 1" })).toContainText("Because 0.");
    await expect(page.getByRole("region", { name: "Review question 3" })).toContainText("You skipped this question.");
    await page.getByRole("button", { name: "Take another quiz" }).click();
    await expect(page.getByLabel("Subject")).toBeVisible();
  });
}

test("quiz generation failure is a friendly message with the form kept", async ({ page }) => {
  await openApp(page, "student", "/practice-quiz");
  await page.route("**/api/v1/practice", (r) => r.fulfill({ status: 502, contentType: "application/json", body: JSON.stringify({ error: { code: "bad_ai_output", message: "x", request_id: "r" } }) }));
  await page.getByLabel("Subject").fill("Science"); await page.getByLabel("Topic").fill("Light");
  await page.getByRole("button", { name: "Start practice" }).click();
  await expect(page.getByRole("alert")).toContainText("try again"); await expect(page.getByLabel("Topic")).toHaveValue("Light");
});
