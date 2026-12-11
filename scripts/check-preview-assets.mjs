/**
 * Verifies that the running preview actually serves its stylesheet.
 *
 * The failure this guards against: a `next start` process kept running while
 * `next build` replaced .next. The process then serves HTML that references a
 * hashed CSS chunk from the previous build, and the request fails — the page
 * renders as unstyled HTML even though the source and the build are fine.
 *
 * Usage: node scripts/check-preview-assets.mjs [url]
 */
const base = (process.argv[2] || process.env.PREVIEW_URL || "http://127.0.0.1:4311").replace(/\/$/, "");

const fail = (message) => {
  console.error("FAIL:", message);
  process.exitCode = 1;
};

try {
  const page = await fetch(base + "/", { redirect: "manual" });
  const html = await page.text();
  if (!page.ok) fail(`root returned HTTP ${page.status}`);

  const cssLinks = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g)].map((m) => m[1]);
  if (!cssLinks.length) fail("no stylesheet link found in the HTML");

  for (const href of cssLinks) {
    const res = await fetch(new URL(href, base));
    const type = res.headers.get("content-type") || "";
    const bytes = (await res.arrayBuffer()).byteLength;
    if (!res.ok) fail(`${href} returned HTTP ${res.status} (stale build? restart next start)`);
    else if (!type.includes("text/css")) fail(`${href} returned ${type}, not text/css`);
    else if (bytes < 1000) fail(`${href} returned only ${bytes} bytes`);
    else console.log(`PASS ${href} → ${res.status} ${type} ${bytes} bytes`);
  }

  const fontLinks = [...html.matchAll(/href="([^"]+\.woff2)"/g)].map((m) => m[1]);
  for (const href of [...new Set(fontLinks)].slice(0, 4)) {
    const res = await fetch(new URL(href, base));
    if (!res.ok) fail(`font ${href} returned HTTP ${res.status}`);
    else console.log(`PASS font ${href} → ${res.status}`);
  }

  if (!process.exitCode) console.log("Preview assets OK");
} catch (error) {
  fail(error.message);
}
