import { expect, test } from "@playwright/test";

test("student journey: register, browse, practise by text, end, view mocked feedback and history", async ({
  page,
}) => {
  const email = `e2e-${Date.now()}@test.local`;

  // 1. Register a test account
  await page.goto("/register");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Display name").fill("E2E Student");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("e2e-password-123");
  await page.getByLabel("I confirm I am 18 or over.").check();
  await page.getByText("I understand PsychCoach is an educational simulation").click();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole("heading", { name: /Welcome, E2E/ })).toBeVisible();

  // 2. Browse scenarios
  await page.goto("/scenarios");
  await expect(page.getByText("5 scenarios")).toBeVisible();
  await page.getByLabel("Difficulty").selectOption("advanced");
  await expect(page.getByText("1 scenario", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.getByRole("link", { name: /The Anxious Student/ }).click();
  await expect(page.getByRole("heading", { name: "The Anxious Student" })).toBeVisible();
  await expect(page.getByText("Build initial rapport")).toBeVisible();

  // 3. Start a text simulation (acknowledgement required)
  const start = page.getByRole("button", { name: "Start session" });
  await expect(start).toBeDisabled();
  await page
    .getByLabel("I understand this is a training simulation with a fictional client.")
    .check();
  await start.click();
  await expect(page).toHaveURL(/\/session\//);
  await expect(page.getByText("Demo simulator", { exact: true })).toBeVisible();

  // 4. Send messages and receive scenario-aware replies
  const composer = page.getByLabel("Your response to Leah");
  const say = async (text: string, expected: RegExp) => {
    await composer.fill(text);
    await composer.press("Enter");
    await expect(page.getByRole("log").getByText(expected).last()).toBeVisible();
  };
  await say(
    "Hi Leah, I'm a trainee counsellor. We have about 20 minutes and this is confidential. What brings you here today?",
    /exams/,
  );
  await say(
    "It sounds like the exams have been weighing on you. How has your sleep been?",
    /sleeping/,
  );
  await say("That sounds exhausting. What goes through your mind when you lie awake?", /go blank/);

  // 5. End the session
  await page.getByRole("button", { name: "End session" }).click();
  await page.getByRole("button", { name: "End and get feedback" }).click();
  await expect(page).toHaveURL(/\/sessions\/[^/]+$/);

  // 6. Mocked assessment is generated and rendered with verbatim evidence
  await expect(page.getByRole("heading", { name: "Reflective feedback" })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByText("Demo feedback · rule-based", { exact: true })).toBeVisible();
  await expect(page.getByText("“What brings you here today?”").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Scenario debrief" })).toBeVisible();

  // 7. Report appears in session history
  await page.goto("/sessions");
  await expect(page.getByRole("link", { name: "The Anxious Student" })).toBeVisible();
  await page.getByRole("link", { name: "Transcript & report" }).first().click();
  await expect(page.getByRole("heading", { name: "Reflective feedback" })).toBeVisible();
});

test("protected routes redirect signed-out visitors to login", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/);
});

test("guest can practise without registering", async ({ page }) => {
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  const guestButton = page.getByRole("button", { name: "Continue as guest" });
  await expect(guestButton).toBeDisabled();
  await page.getByText("I confirm I am 18 or over and understand").click();
  await guestButton.click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByText("(guest)").first()).toBeVisible();
  await page.goto("/scenarios/anxious-student");
  await page
    .getByLabel("I understand this is a training simulation with a fictional client.")
    .check();
  await page.getByRole("button", { name: "Start session" }).click();
  await expect(page).toHaveURL(/\/session\//);
  const composer = page.getByLabel("Your response to Leah");
  await composer.fill("Hi Leah, what brings you here today?");
  await composer.press("Enter");
  await expect(page.getByRole("log").getByText(/exams/).last()).toBeVisible();
});

test("guided practice shows a word-only indicator on beginner scenarios", async ({ page }) => {
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.getByText("I confirm I am 18 or over and understand").click();
  await page.getByRole("button", { name: "Continue as guest" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto("/scenarios/anxious-student");
  await page
    .getByLabel("I understand this is a training simulation with a fictional client.")
    .check();
  await page.getByRole("button", { name: "Start session" }).click();
  await expect(page).toHaveURL(/\/session\//);
  await page.getByLabel(/Guided practice/).check();
  const composer = page.getByLabel("Your response to Leah");
  await composer.fill("Hi Leah, what brings you here today?");
  await composer.press("Enter");
  await expect(page.getByText("Leah seems:")).toBeVisible();
  await expect(page.getByText("(guided practice aid)")).toBeVisible();
});
