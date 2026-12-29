import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page, baseURL }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("response", (r) => {
    if (!r.ok()) errors.push(r.url());
  });
  page.on("request", (r) => {
    if (!r.url().startsWith(baseURL!)) errors.push(r.url());
  });
  page.on("requestfailed", (r) => errors.push(r.url()));
  test.info().annotations.push({
    type: "errors",
    get description() {
      return errors.join(",");
    },
  });
  await page.goto("./");
});
test.afterEach(() =>
  expect(
    test.info().annotations.find((a) => a.type === "errors")?.description,
  ).toBe(""),
);
test("prefix dashboard and review", async ({ page: p }) => {
  const click = (s: string) => p.getByText(s, { exact: true }).first().click();
  const cards = p.locator(".card");
  await expect(cards).toHaveText([
    "Total records12",
    "Unresolved8",
    "Critical4",
    "Validation readiness33.3%",
  ]);
  await expect(p.locator(".demo")).toContainText("Synthetic data");
  await p.screenshot({ path: "test-results/desktop.png" });
  await cards.nth(2).click();
  await expect(p.locator("tbody tr")).toHaveCount(4);
  await p
    .getByRole("searchbox")
    .or(p.getByLabel("Search records"))
    .fill("TRD-003");
  await click("TRD-003");
  await click("Acknowledge");
  await expect(p.locator(".Acknowledged")).toBeVisible();
  await expect(p.locator(".highlight")).toContainText("missing");
  await click("Record simulated correction");
  await expect(p.getByRole("dialog")).toContainText("missing → valid");
  await p.keyboard.press("Escape");
  await expect(p.getByText("Record simulated correction")).toBeFocused();
  await p.keyboard.press("Enter");
  await p.getByLabel("Review reason").fill("Checked synthetic SSI");
  await click("Confirm verified correction");
  await expect(p.locator(".Resolved")).toBeVisible();
  await p.reload();
  await expect(p.locator(".Resolved")).toBeVisible();
  await click("Overview");
  await expect(cards).toHaveText([
    "Total records12",
    "Unresolved7",
    "Critical3",
    "Validation readiness41.7%",
  ]);
  await click("Audit log");
  await expect(p.locator("article")).toHaveCount(2);
  await click("Reset demo");
  await click("Confirm reset");
  await expect(cards).toHaveText([
    "Total records12",
    "Unresolved8",
    "Critical4",
    "Validation readiness33.3%",
  ]);
  await click("Audit log");
  await expect(p.getByText("No review actions yet.")).toBeVisible();
});
test("cycles, simulator and export", async ({ page: p }) => {
  const nav = (s: string) => p.getByRole("navigation").getByText(s).click();
  await p.getByRole("button", { name: "T+2" }).click();
  await nav("Exception queue");
  await expect(p.locator("tbody tr")).toHaveCount(8);
  await expect(p.locator(".Medium")).toHaveCount(4);
  await nav("T+1 simulator");
  await expect(p.locator(".barGroup")).toHaveText([
    /On time 9 .*Late 3 .*Unknown 0/,
    /On time 11 .*Late 1 .*Unknown 0/,
  ]);
  await p.locator("input").fill("15:00");
  await p.getByText("Apply").click();
  await expect(p.locator(".barGroup").first()).toContainText("Late 8");
  await p.getByText("Reset cutoff").click();
  await expect(p.locator(".barGroup").first()).toContainText("Late 3");
  await nav("Trade explorer");
  await p.getByLabel("Search records").fill("absent");
  await expect(p.locator(".empty")).toBeVisible();
  await p.getByLabel("Search records").fill("SYN02");
  const wait = p.waitForEvent("download");
  await p.getByText("Export CSV (1)").click();
  const file = await wait;
  const { readFile } = await import("node:fs/promises");
  const lines = (await readFile(await file.path(), "utf8")).split("\r\n");
  expect(lines).toHaveLength(2);
  expect(lines[1]).toContain("TRD-002");
  await p.getByText("TRD-002").click();
  await p.getByText("Back to trades").click();
  await expect(p.locator("input")).toHaveValue("SYN02");
  await nav("Methodology");
  await expect(p.locator("main a")).toHaveCount(3);
});
test("mobile prefix", async ({ page: p }) => {
  await p.setViewportSize({ width: 390, height: 844 });
  await p.screenshot({ path: "test-results/mobile.png" });
  await p.getByLabel("Menu").click();
  await p.getByText("Trade explorer").click();
  await expect(p.locator("h1")).toHaveText("Trade explorer");
  for (const route of [
    "trades",
    "overview",
    "queue",
    "case/TRD-003",
    "simulator",
    "audit",
    "methodology",
  ]) {
    await p.goto("./#/" + route);
    await p.reload();
    await expect(p.locator("h1")).toBeVisible();
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
      390,
    );
  }
});
test("recover storage and revalidate linked cases", async ({ page: p }) => {
  await p.evaluate(() => localStorage.setItem("settleiq:v1", "bad"));
  await p.reload();
  await expect(p.getByRole("alert")).toContainText("Baseline restored");
  await p.getByText("TRD-007").click();
  await p.getByText("Record simulated correction").click();
  const input = p.getByLabel(/New unique/);
  await input.fill("EXEC-007");
  await p.getByLabel("Review reason").fill("Verified reference");
  await p.getByText("Confirm verified correction").click();
  await expect(p.locator("dialog [role=alert]")).toContainText("unique");
  await input.fill("EXEC-NEW");
  await p.getByText("Confirm verified correction").click();
  await p.getByText("Audit log").click();
  await expect(p.locator("article").last()).toContainText(
    "TRD-008 · Revalidated via TRD-007",
  );
});
test("filter, sort, drill into evidence and find resolved history", async ({
  page: p,
}) => {
  await p.getByText("Duplicate reference", { exact: true }).first().click();
  await expect(p.locator("tbody tr")).toHaveCount(2);
  await p.getByRole("button", { name: "Record ID" }).click();
  await p.getByRole("button", { name: "Record ID" }).click();
  await expect(p.locator("tbody tr").first()).toContainText("TRD-008");
  await p
    .getByLabel("reason", { exact: true })
    .selectOption("Missing allocation");
  await p.getByText("TRD-011").click();
  await p.getByRole("button", { name: "allocation.quantity" }).click();
  await expect(p.locator('[id="allocation.quantity"]')).toBeFocused();
  await p.getByText("Record simulated correction").click();
  await p.getByLabel("Review reason").fill("Checked allocation");
  await p.getByText("Confirm verified correction").click();
  await p.getByText("Back to queue").click();
  await p.getByLabel("state", { exact: true }).selectOption("Resolved");
  await expect(p.locator("tbody")).toContainText("TRD-011");
});
