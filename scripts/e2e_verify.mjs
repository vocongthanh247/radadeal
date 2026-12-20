#!/usr/bin/env node
/**
 * Comprehensive E2E Verification Script for Rada Deal (web/out)
 *
 * Layer 1 (Static & Link Hygiene):
 *   - Verifies catalog.json schema & non-empty content
 *   - Enforces 100% of product links use deep_link/v6 (never broken legacy go.isclix.com)
 *   - Verifies all core static routes & every generated /d/<slug>/ page return HTTP 200
 *
 * Layer 2 (Real Headless Chrome Interactive E2E via playwright-core):
 *   - Case 1: Zero console/page errors & zero horizontal overflow (Desktop 1280x800 + Mobile 390x844)
 *   - Case 2: All 7 category tabs (Tất cả, Ăn uống, Công nghệ, Mẹ & Bé, Làm đẹp, Du lịch, Mã giảm giá)
 *   - Case 3: Faceted filter combos (Mức giảm, Tầm giá, Official/Mall, Có mã Voucher), applied chips & empty state
 *   - Case 4: Search & live tab-count synchronization
 *   - Case 5: Stress test "Lưu nhiều" (save 40+ items -> reload persistence -> drawer scroll -> remove 1 -> clear all)
 *   - Case 6: Corrupted & stale/expired localStorage resilience (no crash, no ghost badge count)
 *   - Case 7: Quick-view voucher drawer & Escape key dismissal
 *   - Case 8: Mobile filter drawer interaction (390x844)
 *
 * Layer 3 (Optional --check-outbound):
 *   - Live HTTP check on outbound affiliate links
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const OUT_DIR = path.resolve("web/out");
const CHECK_OUTBOUND = process.argv.includes("--check-outbound");
const SKIP_BROWSER = process.argv.includes("--no-browser");

function mimeType(filePath) {
  if (filePath.endsWith(".html")) return "text/html; charset=utf-8";
  if (filePath.endsWith(".json")) return "application/json";
  if (filePath.endsWith(".js")) return "application/javascript";
  if (filePath.endsWith(".css")) return "text/css";
  if (filePath.endsWith(".jpg") || filePath.endsWith(".jpeg")) return "image/jpeg";
  if (filePath.endsWith(".png")) return "image/png";
  if (filePath.endsWith(".svg")) return "image/svg+xml";
  if (filePath.endsWith(".woff2")) return "font/woff2";
  return "application/octet-stream";
}

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqPath = decodeURIComponent((req.url || "/").split("?")[0]);
      let filePath = path.join(rootDir, reqPath);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, "index.html");
      }
      if (!fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end("Not Found");
        return;
      }
      res.writeHead(200, { "Content-Type": mimeType(filePath) });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function findChromeExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
}

async function runBrowserE2E(baseUrl, catalog) {
  const chromePath = findChromeExecutable();
  if (!chromePath) {
    console.log("⚠️  No system Chrome/Chromium found — skipping browser E2E layer.");
    return;
  }

  const require = createRequire(import.meta.url);
  const { chromium } = require(path.resolve("web/node_modules/playwright-core"));

  const browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  const pageErrors = [];
  const consoleErrors = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();

    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await page.waitForSelector("h1");

    // Case 1: Desktop horizontal overflow check + compact Store Strip height (< 220px)
    const desktopMetrics = await page.evaluate(() => {
      const stripSection = Array.from(document.querySelectorAll("section")).find((s) =>
        s.textContent?.includes("Ưu đãi Thương hiệu")
      );
      return {
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        brandStripHeight: stripSection ? Math.round(stripSection.getBoundingClientRect().height) : 0,
      };
    });
    assert.equal(desktopMetrics.overflow, false, "Desktop viewport has horizontal overflow");
    assert.ok(
      desktopMetrics.brandStripHeight > 0 && desktopMetrics.brandStripHeight < 220,
      `Brand strip should be compact (< 220px) so products appear immediately, got ${desktopMetrics.brandStripHeight}px`
    );
    console.log(
      `✅ [Browser 1/8] Desktop layout OK (zero overflow, compact brand strip: ${desktopMetrics.brandStripHeight}px)`
    );

    // Case 2: Category tabs
    const tabChecks = [
      { label: "Ăn uống", expectText: "Highlands Coffee" },
      { label: "Công nghệ", expectText: "Hoàng Hà Mobile" },
      { label: "Mẹ & Bé", expectText: "Con Cưng" },
      { label: "Làm đẹp", expectText: "THEFACESHOP" },
      { label: "Du lịch", expectText: "Trip.com" },
      { label: "Mã giảm giá", expectText: "Kho mã giảm giá" },
      { label: "Tất cả", expectText: "Ưu đãi Thương hiệu" },
    ];
    for (const tc of tabChecks) {
      await page.locator("section button", { hasText: tc.label }).first().click();
      await page.waitForTimeout(80);
      const bodyText = await page.locator("main").innerText();
      assert.ok(
        bodyText.includes(tc.expectText),
        `Tab "${tc.label}" missing expected content "${tc.expectText}"`
      );
    }
    console.log("✅ [Browser 2/8] All 7 category tabs filter cleanly");

    // Case 3: Strict Faceted Filters (Hoàng Hà left sticky <aside> sidebar)
    // 3a. Pure brand tab ("Du lịch") should NOT show irrelevant price/discount filter sidebar
    await page.locator("section button", { hasText: "Du lịch" }).first().click();
    await page.waitForTimeout(80);
    assert.equal(
      await page.locator("aside button", { hasText: "< 300K" }).count(),
      0,
      'Pure brand tab "Du lịch" should hide irrelevant product price filters'
    );
    await page.locator("section button", { hasText: "Tất cả" }).first().click();
    await page.waitForTimeout(80);

    // 3b. Clicking "< 300K" must hide brand promos & vouchers and ONLY show products < 300K
    await page.locator("aside button", { hasText: "< 300K" }).first().click();
    await page.waitForTimeout(80);
    const under300Text = await page.locator("main").innerText();
    assert.ok(!under300Text.includes("Ưu đãi Thương hiệu"), "< 300K should hide unpriced brand promos");
    assert.ok(!under300Text.includes("Kho mã giảm giá"), "< 300K should hide unpriced vouchers");
    assert.ok(under300Text.includes("Sản phẩm chính hãng"), "< 300K should show matching products right at top");

    // 3c. Clicking "Có mã Voucher" must switch off price filter, hide products/promos, and ONLY show vouchers
    await page.locator("aside button", { hasText: "Có mã Voucher" }).first().click();
    await page.waitForTimeout(80);
    const withCodeText = await page.locator("main").innerText();
    assert.ok(!withCodeText.includes("Ưu đãi Thương hiệu"), "Có mã Voucher should hide brand promos");
    assert.ok(!withCodeText.includes("Sản phẩm chính hãng"), "Có mã Voucher should hide products");
    assert.ok(withCodeText.includes("Kho mã giảm giá"), "Có mã Voucher should show vouchers right at top");

    // 3d. Impossible combo (≥ 50% + > 1TR) -> verify applied chips & clean empty state (no empty quotes "")
    await page.locator("aside button", { hasText: "≥ 50%" }).first().click();
    await page.locator("aside button", { hasText: "> 1TR" }).first().click();
    await page.waitForTimeout(80);
    const chipBarText = await page.locator("main").innerText();
    assert.ok(chipBarText.includes("Giảm từ 50%+"), "Missing applied discount chip");
    assert.ok(chipBarText.includes("Giá: Trên 1TR"), "Missing applied price chip");
    assert.ok(!chipBarText.includes('từ khóa ""') && !chipBarText.includes("từ khóa “”"), "Empty-quote bug detected in empty state");
    await page.locator("button", { hasText: "Xóa tất cả" }).first().click();
    await page.waitForTimeout(80);
    console.log("✅ [Browser 3/8] Strict faceted filters, Hoàng Hà sidebar, chips & reset verified");

    // Case 4: Search + tab count sync
    const desktopSearch = page.locator('header input[type="search"]');
    await desktopSearch.fill("khongtontai99999");
    await page.waitForTimeout(80);
    const emptyText = await page.locator("main").innerText();
    assert.ok(emptyText.includes("khongtontai99999"), "Search empty state missing query text");
    // "Tất cả" tab badge must drop to 0 when nothing matches
    const allTabText = await page.locator("section button", { hasText: "Tất cả" }).first().innerText();
    assert.ok(allTabText.includes("0"), `Expected "Tất cả" count 0 on unmatched search, got: ${allTabText}`);
    await page.locator("button", { hasText: "Xem tất cả ưu đãi" }).click();
    await page.waitForTimeout(80);
    console.log("✅ [Browser 4/8] Search & dynamic tab-count sync verified");

    // Case 5: Stress-test "Lưu nhiều" (save 40+ items across promos, products, vouchers)
    const promoSaveBtns = page.locator('button[aria-label="Lưu ưu đãi"]');
    const productSaveBtns = page.locator('button[aria-label="Lưu sản phẩm"]');
    const voucherSaveBtns = page.locator('button[aria-label="Lưu mã"]');

    const promoCount = await promoSaveBtns.count();
    const productCount = await productSaveBtns.count();
    const voucherCount = Math.min(await voucherSaveBtns.count(), 12);

    for (let i = 0; i < promoCount; i++) await promoSaveBtns.nth(i).click();
    for (let i = 0; i < productCount; i++) await productSaveBtns.nth(i).click();
    for (let i = 0; i < voucherCount; i++) await voucherSaveBtns.nth(i).click();

    const expectedTotalSaved = promoCount + productCount + voucherCount;
    assert.ok(expectedTotalSaved >= 30, `Expected stress test >= 30 saved items, got ${expectedTotalSaved}`);

    const savedNavBtn = page.locator("header button", { hasText: "Đã lưu" });
    const navTextBeforeReload = await savedNavBtn.innerText();
    assert.ok(
      navTextBeforeReload.includes(String(expectedTotalSaved)),
      `Expected navbar badge ${expectedTotalSaved}, got "${navTextBeforeReload}"`
    );

    // Reload to verify localStorage persistence
    await page.reload({ waitUntil: "networkidle" });
    const navTextAfterReload = await page.locator("header button", { hasText: "Đã lưu" }).innerText();
    assert.ok(
      navTextAfterReload.includes(String(expectedTotalSaved)),
      `Expected persisted badge ${expectedTotalSaved} after reload, got "${navTextAfterReload}"`
    );

    // Open Saved Drawer & check scrollability + body scroll lock + zero overflow
    await page.locator("header button", { hasText: "Đã lưu" }).click();
    await page.waitForTimeout(100);
    const drawerState = await page.evaluate(() => {
      const aside = document.querySelector("div.fixed aside");
      const list = aside?.querySelector(".overflow-y-auto");
      return {
        bodyOverflow: document.body.style.overflow,
        drawerText: aside?.textContent || "",
        isScrollable: list ? list.scrollHeight > list.clientHeight : false,
        horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    });
    assert.equal(drawerState.bodyOverflow, "hidden", "Body scroll should be locked while drawer is open");
    assert.ok(drawerState.drawerText.includes(`Deal đã lưu (${expectedTotalSaved})`), "Drawer header count mismatch");
    assert.equal(drawerState.isScrollable, true, "Saved drawer with 40+ items must scroll cleanly");
    assert.equal(drawerState.horizontalOverflow, false, "Saved drawer caused horizontal overflow");

    // Remove 1 individual item inside Saved Drawer
    await page.locator('div.fixed aside button[aria-label^="Bỏ lưu"]').first().click();
    await page.waitForTimeout(80);
    const afterRemoveOne = await page.locator("div.fixed aside").innerText();
    assert.ok(
      afterRemoveOne.includes(`Deal đã lưu (${expectedTotalSaved - 1})`),
      "Removing single item in Saved Drawer did not decrement count"
    );

    // Clear all saved items
    await page.locator("div.fixed aside button", { hasText: "Xóa tất cả" }).click();
    await page.waitForTimeout(80);
    const afterClearAll = await page.locator("div.fixed aside").innerText();
    assert.ok(afterClearAll.includes("Deal đã lưu (0)"), "Clear all did not reset count to 0");
    assert.ok(afterClearAll.includes("Chưa có deal nào được lưu"), "Clear all missing empty state");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(80);
    console.log(`✅ [Browser 5/8] Stress-test "Lưu nhiều" (${expectedTotalSaved} items, reload, scroll, remove-1, clear-all) passed`);

    // Case 6: Corrupted & stale/expired localStorage resilience
    await page.evaluate(() => {
      localStorage.setItem("radadeal_saved_v2", "{broken_json!!!");
    });
    await page.reload({ waitUntil: "networkidle" });
    const badgeAfterCorrupt = await page.locator("header button", { hasText: "Đã lưu" }).innerText();
    assert.ok(badgeAfterCorrupt.includes("0"), "Corrupted localStorage should gracefully fallback to 0");

    const validProductId = catalog.products[0].id;
    const validVoucherId = catalog.vouchers[0].id;
    await page.evaluate(
      ({ pid, vid }) => {
        const dirty = [
          `p:${pid}`,
          `p:${pid}`, // duplicate
          `v:${vid}`,
          "p:expired-product-1",
          "p:expired-product-2",
          "v:expired-voucher-999",
          "f:deleted-brand",
          12345,
          null,
          "",
        ];
        localStorage.setItem("radadeal_saved_v2", JSON.stringify(dirty));
      },
      { pid: validProductId, vid: validVoucherId }
    );
    await page.reload({ waitUntil: "networkidle" });
    const badgeAfterStale = await page.locator("header button", { hasText: "Đã lưu" }).innerText();
    assert.ok(
      badgeAfterStale.includes("2"),
      `Expected visible saved count 2 (excluding stale/expired/duplicate IDs), got "${badgeAfterStale}"`
    );
    await page.evaluate(() => localStorage.removeItem("radadeal_saved_v2"));
    console.log("✅ [Browser 6/8] Corrupted & stale localStorage resilience passed");

    // Case 7: Quick-view voucher drawer + Escape key
    await page.locator("section button", { hasText: "Mã giảm giá" }).first().click();
    await page.waitForTimeout(80);
    await page.locator("article").first().click();
    await page.waitForTimeout(100);
    assert.ok(
      (await page.locator("div.fixed aside").innerText()).includes("Chi tiết mã giảm giá"),
      "Quick-view voucher drawer did not open"
    );
    await page.keyboard.press("Escape");
    await page.waitForTimeout(80);
    assert.equal(await page.locator("div.fixed aside").count(), 0, "Escape did not close quick-view drawer");
    console.log("✅ [Browser 7/8] Quick-view voucher drawer & Escape dismissal passed");

    // Case 8: Mobile viewport (390x844) + Mobile Filter Drawer
    const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mobilePage = await mobileCtx.newPage();
    mobilePage.on("pageerror", (err) => pageErrors.push(`[mobile] ${err.message}`));
    await mobilePage.goto(baseUrl, { waitUntil: "networkidle" });
    const mobileOverflow = await mobilePage.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    assert.equal(mobileOverflow, false, "Mobile viewport (390x844) has horizontal overflow");

    await mobilePage.locator('nav[aria-label="Điều hướng nhanh"] button', { hasText: "Bộ lọc" }).click();
    await mobilePage.waitForTimeout(100);
    await mobilePage.locator("aside button", { hasText: "Giảm ≥ 15%" }).click();
    await mobilePage.locator("aside button", { hasText: "Xem " }).click();
    await mobilePage.waitForTimeout(80);
    assert.ok(
      (await mobilePage.locator("main").innerText()).includes("Giảm từ 15%+"),
      "Mobile filter selection did not apply"
    );
    await mobileCtx.close();
    console.log("✅ [Browser 8/8] Mobile viewport (390x844), bottom nav & filter drawer passed");

    assert.equal(pageErrors.length, 0, `Uncaught page errors: ${pageErrors.join("; ")}`);
    assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join("; ")}`);
    console.log("✅ [Browser] Zero console errors & zero uncaught page errors");
  } finally {
    await browser.close();
  }
}

async function main() {
  assert.ok(fs.existsSync(OUT_DIR), `Missing build output directory: ${OUT_DIR}`);

  const catalogPath = path.join(OUT_DIR, "data/catalog.json");
  assert.ok(fs.existsSync(catalogPath), "Missing data/catalog.json in web/out");
  const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf-8"));
  assert.ok(Array.isArray(catalog.vouchers) && catalog.vouchers.length > 0, "Expected non-empty vouchers");
  assert.ok(Array.isArray(catalog.products) && catalog.products.length > 0, "Expected non-empty products");

  // Strict link hygiene: every product MUST use deep_link/v6 (never legacy go.isclix.com)
  for (const p of catalog.products) {
    assert.ok(
      p.aff_link.startsWith("https://fast.accesstrade.com.vn/deep_link/v6/"),
      `Product "${p.name}" uses broken legacy link instead of deep_link/v6: ${p.aff_link}`
    );
  }
  console.log(`✅ All ${catalog.products.length} product links verified as deep_link/v6`);

  const { server, baseUrl } = await startStaticServer(OUT_DIR);
  let failures = 0;

  try {
    // 1. Verify homepage & core static assets
    const corePaths = ["/", "/assets/avatar.jpg", "/assets/cover.jpg", "/data/catalog.json"];
    for (const p of corePaths) {
      const r = await fetch(`${baseUrl}${p}`);
      assert.equal(r.status, 200, `Expected 200 for ${p}, got ${r.status}`);
      if (p === "/") {
        const html = await r.text();
        assert.ok(html.includes("RADA DEAL"), "Homepage missing RADA DEAL brand");
        assert.ok(!html.includes("Application error"), "Homepage contains runtime error");
      }
    }
    console.log(`✅ Core routes & assets passed (${corePaths.length}/${corePaths.length})`);

    // 2. Verify every generated voucher detail page /d/<slug>/ AND product detail page /p/<slug>/
    const dDir = path.join(OUT_DIR, "d");
    const slugs = fs.existsSync(dDir) ? fs.readdirSync(dDir) : [];
    assert.ok(slugs.length > 0, "Expected generated /d/<slug>/ pages");
    for (const slug of slugs) {
      const r = await fetch(`${baseUrl}/d/${slug}/`);
      if (r.status !== 200) {
        console.error(`❌ /d/${slug}/ returned HTTP ${r.status}`);
        failures++;
      }
    }
    console.log(`✅ Deal detail pages verified (${slugs.length} routes)`);

    const pDir = path.join(OUT_DIR, "p");
    const pSlugs = fs.existsSync(pDir) ? fs.readdirSync(pDir) : [];
    assert.ok(pSlugs.length === catalog.products.length, `Expected ${catalog.products.length} /p/<slug>/ pages, got ${pSlugs.length}`);
    for (const slug of pSlugs) {
      const r = await fetch(`${baseUrl}/p/${slug}/`);
      if (r.status !== 200) {
        console.error(`❌ /p/${slug}/ returned HTTP ${r.status}`);
        failures++;
      }
    }
    console.log(`✅ Product detail pages verified (${pSlugs.length} routes)`);

    // 3. Real Headless Chrome interactive E2E tests
    if (!SKIP_BROWSER) {
      await runBrowserE2E(baseUrl, catalog);
    }

    // 4. Optional live outbound affiliate link check
    if (CHECK_OUTBOUND) {
      const sampleLinks = [
        ...catalog.products.slice(0, 2).map((p) => ({ label: `Product: ${p.name.slice(0, 30)}`, url: p.aff_link })),
        ...catalog.vouchers.slice(0, 2).map((v) => ({ label: `Voucher: ${v.shop_name}`, url: v.aff_link })),
      ];
      for (const item of sampleLinks) {
        const r = await fetch(item.url, {
          redirect: "follow",
          headers: { "User-Agent": "Mozilla/5.0" },
        });
        const body = await r.text();
        const is404Page = r.status >= 400 || /<title>\s*404\s*<\/title>/i.test(body);
        if (is404Page) {
          console.error(`❌ Outbound link broken (${r.status}): ${item.label} -> ${item.url}`);
          failures++;
        } else {
          console.log(`✅ Outbound link OK (${r.status}): ${item.label}`);
        }
      }
    }
  } finally {
    server.close();
  }

  if (failures > 0) {
    console.error(`\n❌ E2E verification failed with ${failures} error(s).`);
    process.exit(1);
  }
  console.log("\n🎉 All E2E checks passed!");
}

main().catch((err) => {
  console.error("❌ E2E error:", err);
  process.exit(1);
});
