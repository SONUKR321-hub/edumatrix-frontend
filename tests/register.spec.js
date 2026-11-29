import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";
test("owner creates a register, records payment on phone, marks attendance and prints on desktop", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().includes("400"))
      errors.push(m.text());
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const label = (name) => page.getByLabel(name, { exact: true });
  const nav = async (name) => {
    if (await label("Workspace").isVisible())
      await label("Workspace").selectOption(name);
    else
      await page
        .getByRole("navigation")
        .getByRole("button", { name, exact: true })
        .click();
  };
  await page.goto("/");
  await expect(button("Create an institute")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.locator(":focus")).toBeVisible();
  await button("Create an institute").click();
  await label("Institute name").fill("Practice Academy");
  await label("Email").fill("owner@practice.invalid");
  await label("Password").fill("practice-password-123");
  await button("Create institute").click();
  await button("I have saved the key").click();
  await nav("Batches");
  await button("Add batch").click();
  await label("Batch name").fill("JEE Foundation · Class XI · Evening");
  await button("Save").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await nav("Students");
  await button("Add student").click();
  await label("Student name").fill("Ananya Kumari");
  await button("Save").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await nav("Fees");
  await button("Add charge").click();
  await label("Student and batch").selectOption({ index: 1 });
  await label("Fee month").last().fill("2026-10");
  await label("Amount (₹)").fill("1000");
  await button("Save").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await label("Fee month").fill("2026-10");
  await page.setViewportSize({ width: 360, height: 800 });
  await button("Record payment").click();
  await label("Amount (₹)").fill("1001");
  await button("Save payment").click();
  await expect(page.getByRole("alert")).toContainText("exceeds");
  await label("Amount (₹)").fill("600");
  await label("Payment date").fill("2026-10-10");
  await button("Save payment").click();
  await expect(page.getByRole("dialog")).toContainText("₹600");
  await button("Close").click();
  await expect(page.locator(".ledgerrow")).toContainText("₹400");
  await nav("Attendance");
  await label("Attendance for Ananya Kumari").selectOption("Present");
  await button("Save attendance").click();
  await expect(page.getByRole("status")).toContainText("Attendance saved");
  await page.reload();
  await nav("Attendance");
  await expect(label("Attendance for Ananya Kumari")).toHaveValue("Present");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.setViewportSize({ width: 1200, height: 800 });
  await nav("Fees");
  await label("Fee month").fill("2026-10");
  await label("Student name").fill("Ananya");
  await label("Outstanding only").check();
  await expect(page.locator(".ledgerrow")).toContainText("Partial");
  const download = page.waitForEvent("download");
  await button("Export CSV").click();
  expect((await download).suggestedFilename()).toBe("edumatrix-fees.csv");
  await button("Collections").click();
  await button("Receipt").click();
  await page.evaluate(() => {
    window.print = () => {
      document.documentElement.dataset.printed = "true";
    };
  });
  await button("Print receipt").click();
  await expect(page.locator("html")).toHaveAttribute("data-printed", "true");
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".receipt")).toBeVisible();
  await expect(page.locator(".shell")).toBeHidden();
  expect((await page.pdf()).length).toBeGreaterThan(1500);
  expect(errors).toEqual([]);
});
test("fictional demo and responsive screens", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open fictional demo" }).click();
  await expect(page.getByText("Today’s register")).toBeVisible();
  await page.screenshot({ path: "test-results/today-desktop.png" });
  const access = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(access.violations.map((v) => v.id)).toEqual([]);
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 820 });
    for (const tab of [
      "Today",
      "Fees",
      "Attendance",
      "Students",
      "Batches",
      "Settings",
    ]) {
      await page.getByLabel("Workspace").selectOption(tab);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBeTruthy();
      if (width === 360 && ["Today", "Fees", "Attendance"].includes(tab))
        await page.screenshot({ path: "test-results/" + tab + "-mobile.png" });
    }
  }
});
