import { chromium } from "playwright";
import fs from "node:fs";

const URL = "https://rstream.io/tools/turn-server";
const OUT = "cordy-turn-credentials.json";

const browser = await chromium.launch({ headless: false });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 60000 });

  const responsePromise = page.waitForResponse(
    (r) => r.url().includes("/api/tools/turn-server/credentials") && r.status() === 200,
    { timeout: 120000 }
  );
  await page.waitForFunction(() =>
    [...document.querySelectorAll("form button")].some((b) => b.innerText.trim() === "Generate"),
    undefined,
    { timeout: 60000 }
  );
  await page.evaluate(() => {
    const button = [...document.querySelectorAll("form button")].find(
      (b) => b.innerText.trim() === "Generate"
    );
    if (!button) throw new Error("Generate button not found");
    button.click();
  });
  const response = await responsePromise;
  const data = await response.json();

  if (!data?.username || !data?.credential || !Array.isArray(data.urls) || !data.urls.length) {
    throw new Error("Bad TURN credentials response");
  }

  fs.writeFileSync(
    OUT,
    JSON.stringify({ ...data, generatedAt: Date.now() }, null, 2) + "\n"
  );
  console.log(`Refreshed ${data.urls.length} TURN URLs`);
} finally {
  await browser.close();
}
