import { expect, test } from "@playwright/test";

test("[S-21] every page carries a content security policy", async ({ page }) => {
  // GitHub Pages can't send security headers, so the policy is in the page itself (D-029).
  await page.goto("/login");
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("base-uri 'self'");
  // The browser may only send data to this site and the Supabase project.
  const connect = csp!.split("; ").find((d) => d.startsWith("connect-src"))!;
  expect(connect.split(" ").slice(1).every((src) => src === "'self'" || /^(https?|wss?):\/\/(127\.0\.0\.1|localhost|[a-z0-9]+\.supabase\.co)(:\d+)?$/.test(src))).toBe(true);
  expect(await page.locator('meta[name="referrer"]').getAttribute("content")).toBe("strict-origin-when-cross-origin");
});

test("[S-21] the policy blocks sending data to other sites", async ({ page }) => {
  await page.goto("/login");
  const blocked = await page.evaluate(() =>
    fetch("https://example.com/").then(
      () => false,
      () => true,
    ),
  );
  expect(blocked).toBe(true);
});

test("[S-10] the browser never receives the service-role key", async ({ page }) => {
  const bodies: string[] = [];
  page.on("response", async (r) => {
    if (r.url().includes("/_next/static/") && r.url().endsWith(".js")) bodies.push(await r.text());
  });
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  expect(bodies.length).toBeGreaterThan(0);
  // The Supabase library mentions "service_role" in its own code, so look for actual keys instead.
  const roles = bodies.flatMap((b) =>
    [...b.matchAll(/eyJ[\w-]+\.(eyJ[\w-]+)\.[\w-]+/g)].map((m) => JSON.parse(Buffer.from(m[1], "base64url").toString()).role),
  );
  expect(roles).not.toContain("service_role");
  for (const b of bodies) expect(b).not.toMatch(/sb_secret_[\w-]{10,}/);
});
