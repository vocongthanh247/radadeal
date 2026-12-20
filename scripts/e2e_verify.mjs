#!/usr/bin/env node
/**
 * E2E Verification Script for Rada Deal (web/out)
 * - Verifies all static routes (/, /d/<slug>/, /assets/avatar.jpg, /data/catalog.json) return HTTP 200
 * - Verifies catalog.json schema & non-empty content
 * - Optionally checks live outbound affiliate links (--check-outbound) to catch unapproved campaigns (404/500)
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const OUT_DIR = path.resolve("web/out");
const CHECK_OUTBOUND = process.argv.includes("--check-outbound");

function mimeType(filePath) {
  if (filePath.endsWith(".html")) return "text/html; charset=utf-8";
  if (filePath.endsWith(".json")) return "application/json";
  if (filePath.endsWith(".js")) return "application/javascript";
  if (filePath.endsWith(".css")) return "text/css";
  if (filePath.endsWith(".jpg") || filePath.endsWith(".jpeg")) return "image/jpeg";
  if (filePath.endsWith(".png")) return "image/png";
  return "application/octet-stream";
}

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || "/").split("?")[0];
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

    // 2. Verify every generated voucher detail page /d/<slug>/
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

    // 3. Optional live outbound affiliate link check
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
          console.error(`❌ Outbound link broken (${r.status}): ${item.label} -> ${r.url}`);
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
