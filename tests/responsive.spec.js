const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

function listHtmlFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? listHtmlFiles(full) : (entry.isFile() && entry.name.endsWith(".html") ? [full] : []);
  });
}

test("homepage-only stylesheet is not loaded by inner pages", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('link[rel="stylesheet"][href*="homepage-header-footer.css"]')).toHaveCount(1);
  for (const route of ["/about", "/contact", "/baby-names/", "/blog/", "/privacy-policy"]) {
    await page.goto(route);
    await expect(page.locator('link[rel="stylesheet"][href*="homepage-header-footer.css"]'), route).toHaveCount(0);
    await expect(page.locator("header.marjan-header")).toBeVisible();
    await expect(page.locator("footer.marjan-site-footer")).toBeAttached();
  }
});

test("homepage exposes all nine master-plan categories and the shared footer", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#categoryGrid .search-item")).toHaveCount(9);
  await expect(page.locator(".marjan-site-footer")).toBeVisible();
  await expect(page.locator(".marjan-site-footer .footer-center a[href='/about']")).toBeVisible();
  await expect(page.locator(".marjan-site-footer .footer-category-section")).toBeVisible();
});

test("mobile menu opens and reaches the Blog listing", async ({ page }) => {
  test.skip(test.info().project.name !== "mobile");
  await page.goto("/");
  const toggle = page.locator("header .menu-toggle");
  await expect(toggle).toBeVisible();
  await expect(page.locator("header .nav-search")).toBeVisible();
  await expect(page.locator("#primary-navigation")).toBeHidden();
  await toggle.click();
  await expect(page.locator("#primary-navigation")).toHaveClass(/is-open/);
  const resources = page.locator("#primary-navigation .nav-group").last();
  await resources.locator("summary").click();
  await resources.getByRole("link", { name: "Blog & Latest Articles" }).click();
  await expect(page).toHaveURL(/\/blog\/?$/);
});

test("Blog pagination moves between pages", async ({ page }) => {
  await page.goto("/blog/");
  await expect(page.locator("#blogGrid .blog-card:not([hidden])")).toHaveCount(4);
  await expect(page.locator("#blogNext")).toBeEnabled();
  await page.locator("#blogNext").click();
  await expect(page.locator("#blogPageStatus")).toHaveText("Page 2 of 5");
  await expect(page.locator("#blogGrid .blog-card:not([hidden])")).toHaveCount(4);
  await page.locator("#blogPrev").click();
  await expect(page.locator("#blogPageStatus")).toHaveText("Page 1 of 5");
});

test("Blog category filter updates visible articles", async ({ page }) => {
  await page.goto("/blog/");
  const category = page.locator("#blogCategory");
  await category.selectOption("Parenting");
  await category.dispatchEvent("input");
  await category.dispatchEvent("change");
  await expect(category).toHaveValue("Parenting");
  await expect(page.locator("#blogCount")).toHaveText("3 लेख मिले");
  await expect(page.locator(".blog-card:not([hidden])")).toHaveCount(3);
});

test("Blog search shows an empty state when no article matches", async ({ page }) => {
  await page.goto("/blog/");
  await page.locator("#blogSearch").fill("कोई लेख नहीं");
  await expect(page.locator("#blogCount")).toHaveText("0 लेख मिले");
  await expect(page.locator("#blogEmpty")).toBeVisible();
});
test("article pages provide breadcrumbs, a generated contents list and related reading", async ({ page }) => {
  await page.goto("/article-reading-habit/");
  await expect(page.locator(".marjan-article-breadcrumbs")).toBeVisible();
  await expect(page.locator("#marjanArticleToc")).toBeVisible();
  const tocLinks = await page.locator("#marjanArticleToc a").count();
  expect(tocLinks).toBeGreaterThan(0);
  await expect(page.locator(".marjan-related-articles .marjan-related-card")).toHaveCount(3);
});

test("Digital Products page distinguishes available and planned products", async ({ page }) => {
  const redirectRules = fs.readFileSync(path.join(process.cwd(), "_redirects"), "utf8");
  expect(redirectRules).toContain("/digital-products/ /digital-products 301");
  expect(redirectRules).not.toContain("/digital-products /digital-products/ 301");
  const response = await page.goto("/digital-products");
  expect(response?.status()).toBe(200);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://marjan.in/digital-products");
  await expect(page.locator('.marjan-footer-category a[href="/digital-products"]')).toHaveCount(1);
  await expect(page.locator('.marjan-footer-category a[href="/digital-products/"]')).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "बच्चों के सीखने के लिए Digital Products" })).toBeVisible();
  await expect(page.locator(".product-status.available")).toHaveCount(3);
  await expect(page.locator(".product-card")).toHaveCount(9);
  await expect(page.getByRole("link", { name: /Free PDF डाउनलोड करें/ })).toHaveAttribute("href", /script\.google\.com/);
  await expect(page.getByRole("link", { name: /Vaccination Record PDF डाउनलोड करें/ })).toHaveAttribute("href", "/media/marjan-child-vaccination-record.pdf");
  await expect(page.getByRole("link", { name: /Learning Sheets खोलें/ })).toHaveAttribute("href", "/printable-learning-sheets");
});

test("mobile pages do not create horizontal overflow", async ({ page }) => {
  test.skip(test.info().project.name !== "mobile");
  for (const path of ["/", "/blog/", "/digital-products", "/worksheets/", "/ebooks-pdfs/"]) {
    await page.goto(path, { waitUntil: "networkidle" });
    await page.locator("body").waitFor();
    const dimensions = await page.evaluate(() => ({
      width: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth
    }));
    expect(dimensions.scrollWidth, path).toBeLessThanOrEqual(dimensions.width + 1);
  }
});

test("legacy homepage markup is upgraded to the shared global navigation", async ({ page }) => {
  await page.goto("/");
  const header = page.locator("header.marjan-header");
  await expect(header).toBeVisible();
  await expect(header.locator("#primary-navigation.primary-navigation")).toBeAttached();
  await expect(header.locator("#primary-navigation .nav-group")).toHaveCount(8);
  await expect(header.locator(".nav-search")).toHaveAttribute("href", "/search/");
});

test("mobile bottom navigation is present across key page types", async ({ page }) => {
  test.skip(test.info().project.name !== "mobile");
  for (const path of ["/", "/blog/", "/parenting", "/kids-education", "/worksheets", "/baby-names/", "/digital-products"]) {
    await page.goto(path, { waitUntil: "load" });
    await expect(page.locator(".marjan-mobile-bottom")).toBeVisible();
    await expect(page.locator(".marjan-mobile-bottom .bottom-more")).toBeVisible();
  }
});

test("Baby Names directory loads 538 names and supports filters and shortlist", async ({ page }) => {
  const dataResponse = await page.request.get("/assets/data/baby-names.json");
  expect(dataResponse.status()).toBe(200);
  const data = await dataResponse.json();
  expect(data).toHaveLength(538);
  const pageErrors = [];
  const failedRequests = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  page.on("requestfailed", request => { if (request.url().includes("baby-names.json")) failedRequests.push(request.url()+": "+request.failure()?.errorText); });
  await page.goto("/baby-names/");
  const browserFetch = await page.evaluate(async () => Promise.race([
    fetch("/assets/data/baby-names.json").then(async response => ({ status: response.status, bytes: (await response.text()).length })),
    new Promise(resolve => setTimeout(() => resolve({ timeout: true }), 5000))
  ]));
  console.log("Baby Names runtime", browserFetch, await page.locator("#baby-name-result-count").textContent(), await page.locator("#baby-name-results .baby-name-card").count(), pageErrors, failedRequests);
  await expect(page.locator("#baby-name-result-count")).toHaveText("538 names");
  await expect(page.locator("#baby-name-results .baby-name-card").first()).toBeVisible({ timeout: 15000 });
  const gender = page.locator("#baby-name-gender");
  await gender.selectOption("boy");
  await gender.dispatchEvent("input");
  await gender.dispatchEvent("change");
  await expect(page.locator("#baby-name-result-count")).toHaveText("244 names");
  const religion = page.locator("#baby-name-religion");
  await religion.selectOption("muslim");
  await religion.dispatchEvent("input");
  await religion.dispatchEvent("change");
  await expect(page.locator("#baby-name-result-count")).toHaveText("56 names");
  const firstName = page.locator("#baby-name-results .baby-name-card").first();
  const save = firstName.getByRole("button", { name: /Shortlist/ });
  await save.click();
  await expect(save).toHaveAttribute("aria-pressed", "true");
  await page.locator("#baby-name-shortlist-filter").click();
  await expect(page.locator("#baby-name-result-count")).toHaveText("1 shortlisted name");
  await expect(page.locator("#baby-name-results .baby-name-card")).toHaveCount(1);
  expect(pageErrors).toEqual([]);
});

test("global header search opens in place and submits to site results", async ({ page }) => {
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  const searchLink = page.locator("header .nav-search");
  await expect(searchLink).toBeVisible();
  const homeUrl = page.url();
  await searchLink.click();
  await expect(page).toHaveURL(homeUrl);
  const panel = page.locator("#marjan-search-panel");
  await expect(panel).toBeVisible();
  const searchInput = panel.locator("#marjan-header-search-input");
  await searchInput.fill("vaccination");
  await searchInput.press("Enter");
  await expect(page).toHaveURL(/\/search\/\?q=vaccination/);
  await expect(page.locator("#global-search-input")).toHaveValue("vaccination");
  await expect(page.locator("#search-results a[href='/parenting']")).toBeVisible();
  await page.locator("#global-search-input").fill("Hindi Story Books");
  await expect(page.locator("#search-results a[href='/article-bachon-ke-liye-hindi-story-books']")).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test("desktop header has no hamburger and exposes search beside the main navigation", async ({ page }) => {
  test.skip(test.info().project.name !== "desktop");
  await page.goto("/");
  await expect(page.locator("header .menu-toggle")).toBeHidden();
  await expect(page.locator("header .nav-search")).toBeVisible();
  await expect(page.locator("#primary-navigation .nav-group")).toHaveCount(8);
  await expect(page.locator("#primary-navigation > .nav-home")).toHaveCount(1);
  await expect(page.locator("#primary-navigation > .nav-direct")).toHaveCount(0);
  const navBox = await page.locator("#primary-navigation").boundingBox();
  expect(navBox.height).toBeLessThan(48);
  await expect(page.locator("#primary-navigation .nav-group").last().locator(".nav-mega a", { hasText: "Blog & Latest Articles" })).toBeAttached();
});

test("mobile header keeps logo, search and compact menu on one row", async ({ page }) => {
  test.skip(test.info().project.name !== "mobile");
  await page.goto("/");
  const logo = page.locator("header.marjan-header > .brand");
  const actions = page.locator("header.marjan-header > .marjan-header-actions");
  const search = page.locator("header .nav-search");
  const toggle = page.locator("header .menu-toggle");
  await expect(search).toBeVisible();
  await expect(toggle).toBeVisible();
  await expect(toggle.locator("span")).toBeHidden();
  await expect(page.locator("#primary-navigation")).not.toHaveClass(/is-open/);
  const logoBox = await logo.boundingBox();
  const actionsBox = await actions.boundingBox();
  expect(Math.abs((logoBox.y + logoBox.height / 2) - (actionsBox.y + actionsBox.height / 2))).toBeLessThan(12);
});


test("mobile fixed bottom navigation shows primary shortcuts and More categories", async ({ page }) => {
  test.skip(test.info().project.name !== "mobile");
  await page.goto("/");
  const bar = page.locator(".marjan-mobile-bottom");
  await expect(bar).toBeVisible();
  for (const label of ["Home", "Blog", "Learn", "Worksheets", "More"]) {
    await expect(bar.getByText(label, { exact: true })).toBeVisible();
  }
  const moreButton = bar.getByRole("button", { name: "More" });
  await moreButton.click();
  await expect(moreButton).toHaveAttribute("aria-expanded", "true");
  const panel = page.locator("#marjan-bottom-more");
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("link", { name: "Parenting" })).toBeVisible();
  await expect(panel.getByRole("link", { name: "Baby Names" })).toBeVisible();
  await expect(panel.getByRole("link", { name: "Products & Reviews" })).toBeVisible();
});


test("all page types receive the same central header, logo and complete footer", async ({ page }) => {
  const paths = ["/", "/about", "/blog/", "/baby-names/", "/article-reading-habit/", "/privacy-policy"];
  let referenceFooterLinks = null;
  for (const path of paths) {
    await page.goto(path, { waitUntil: "networkidle" });
    const header = page.locator("header.marjan-header");
    const footer = page.locator("footer.marjan-site-footer");
    await expect(header).toBeVisible();
    await expect(footer).toBeAttached();
    const expectedSharedLogo = /\/media\/marjan-logo-header\.svg\?v=4/;
    await expect(header.locator(".brand img")).toHaveAttribute("src", expectedSharedLogo);
    await expect(footer.locator(".marjan-footer-brand img")).toHaveAttribute("src", expectedSharedLogo);
    await expect(footer.getByRole("link", { name: "Facebook" })).toHaveAttribute("href", "https://www.facebook.com/marjaninindia");
    const links = await footer.locator("a").evaluateAll(nodes => nodes.map(node => node.getAttribute("href")).sort());
    if (referenceFooterLinks === null) referenceFooterLinks = links;
    else expect(links, path).toEqual(referenceFooterLinks);
    await expect(footer.locator(".footer-main-container > .footer-col")).toHaveCount(3);
    await expect(footer.locator(".footer-center a[href='/affiliate-disclosure']")).toBeVisible();
    await expect(footer.locator(".footer-category-section .marjan-footer-category")).toHaveCount(8);
    const headerLogo = header.locator(".brand img");
    await headerLogo.evaluate(img => img.decode());
    const ratio = await headerLogo.evaluate(img => img.naturalWidth / img.naturalHeight);
    expect(ratio).toBeGreaterThan(3.5);
    expect(ratio).toBeLessThan(4.1);
  }
});

test("every generated HTML page uses the exact same shared header and footer", async () => {
  const outputRoot = path.join(process.cwd(), "_site");
  const files = listHtmlFiles(outputRoot);
  expect(files.length).toBeGreaterThan(20);
  let referenceHeader = null;
  let referenceFooter = null;
  for (const file of files) {
    const html = fs.readFileSync(file, "utf8");
    const headers = html.match(/<header\b(?=[^>]*\bclass=["'][^"']*\bmarjan-header\b)[\s\S]*?<\/header>/gi) || [];
    const footers = html.match(/<footer\b(?=[^>]*\bclass=["'][^"']*\bmarjan-site-footer\b)[\s\S]*?<\/footer>/gi) || [];
    const relative = path.relative(outputRoot, file).replaceAll(path.sep, "/");
    expect(headers, relative).toHaveLength(1);
    expect(footers, relative).toHaveLength(1);
    if (relative === "index.html") {
      expect(headers[0], relative).toContain("/media/marjan-logo-header.svg?v=4");
      expect(footers[0], relative).toContain("/media/marjan-logo-header.svg?v=4");
    } else {
      expect(headers[0], relative).toContain("/media/marjan-logo-header.svg?v=4");
      expect(footers[0], relative).toContain("/media/marjan-logo-header.svg?v=4");
    }
    expect(footers[0], relative).toContain("class=\"social-links");
    expect(footers[0], relative).toContain("facebook-mark");
    expect(footers[0], relative).toContain("youtube-mark");
    expect(footers[0], relative).toContain("pinterest-mark");
    expect(footers[0], relative).toContain("instagram-mark");
    expect(footers[0], relative).toContain("x-mark");
    if (referenceHeader === null) referenceHeader = headers[0];
    else expect(headers[0], relative).toBe(referenceHeader);
    if (referenceFooter === null) referenceFooter = footers[0];
    else expect(footers[0], relative).toBe(referenceFooter);
    expect(footers[0], relative).toContain('class="footer-main-container"');
    expect(footers[0], relative).toContain("Quick Links");
    expect(footers[0], relative).toContain("Explore Categories");
    expect((footers[0].match(/class="marjan-footer-category"/g) || []).length, relative).toBe(8);
  }
});

test("shared white footer logo is fully visible directly on the navy surface", async ({ page }) => {
  await page.goto("/");
  const brand = page.locator(".marjan-footer-brand");
  const image = brand.locator("img");
  await expect(brand).toBeVisible();
  const box = await brand.boundingBox();
  const imageBox = await image.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(imageBox.width);
  expect(box.height).toBeGreaterThanOrEqual(imageBox.height);
  const styles = await brand.evaluate(node => getComputedStyle(node));
  expect(styles.backgroundColor).toBe("rgba(0, 0, 0, 0)");
  expect(styles.overflow).not.toBe("hidden");
  await image.scrollIntoViewIfNeeded();
  await image.evaluate(img => img.decode());
  const ratio = await image.evaluate(img => img.naturalWidth / img.naturalHeight);
  expect(ratio).toBeGreaterThan(3.5);
  expect(ratio).toBeLessThan(4.1);
});


test("shared MARJAN header logo loads correctly", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const logo = page.locator("header.marjan-header .brand img");
  await expect(logo).toHaveAttribute("src", "/media/marjan-logo-header.svg?v=4");
  await logo.evaluate(img => img.decode());
  const dimensions = await logo.evaluate(img => ({ width: img.naturalWidth, height: img.naturalHeight, complete: img.complete }));
  expect(dimensions.complete).toBe(true);
  expect(dimensions.width).toBeGreaterThan(1000);
  expect(dimensions.height).toBeGreaterThan(250);
  expect(dimensions.width / dimensions.height).toBeGreaterThan(3.5);
  expect(dimensions.width / dimensions.height).toBeLessThan(4.1);
});


test("Child Immunization guide shows the official schedule and safety guidance", async ({ page }) => {
  await page.goto("/child-immunization-vaccination");
  await expect(page.locator("h1")).toContainText("टीकाकरण");
  await expect(page.locator("table")).toContainText("जन्म के समय");
  await expect(page.getByRole("link", { name: /U-WIN आधिकारिक वेबसाइट/ })).toHaveAttribute("href", "https://uwin.mohfw.gov.in/home");
  await expect(page.getByRole("link", { name: /Vaccination Record PDF डाउनलोड/ })).toHaveAttribute("href", "/media/marjan-child-vaccination-record.pdf");
});

test("Printable learning sheets provide three print-ready activity pages", async ({ page }) => {
  await page.goto("/printable-learning-sheets");
  await expect(page.locator("h1")).toContainText("Printable Learning Sheets");
  await expect(page.getByRole("button", { name: "Print / Save as PDF" })).toBeVisible();
  await expect(page.locator(".sheet")).toHaveCount(3);
});

test("Vaccination record PDF is served from the static site", async ({ request }) => {
  const response = await request.get("/media/marjan-child-vaccination-record.pdf");
  expect(response.ok()).toBeTruthy();
  expect(response.headers()["content-type"]).toContain("application/pdf");
  const bytes = await response.body();
  expect(bytes.subarray(0, 4).toString()).toBe("%PDF");
});


test("automatic SEO metadata is present on existing page types", async ({ page }) => {
  const routes = ["/", "/parenting", "/kids-education", "/blog", "/baby-names/", "/article-reading-habit", "/child-immunization-vaccination", "/digital-products"];
  for (const route of routes) {
    await page.goto(route);
    await expect(page.locator("head title"), route).toHaveCount(1);
    const pageTitle = await page.locator("head title").textContent();
    expect(pageTitle?.trim().length, route).toBeGreaterThan(0);
    await expect(page.locator('meta[name="description"]'), route).toHaveAttribute("content", /.+/);
    await expect(page.locator('meta[property="og:title"]'), route).toHaveAttribute("content", /.+/);
    await expect(page.locator('meta[property="og:description"]'), route).toHaveAttribute("content", /.+/);
    await expect(page.locator('meta[property="og:url"]'), route).toHaveAttribute("content", /https:\/\/marjan\.in\//);
    await expect(page.locator('link[rel="canonical"]'), route).toHaveCount(1);
    await expect(page.locator('script[data-marjan-seo="true"][type="application/ld+json"]'), route).toHaveCount(1);
  }
});

test("sitemap includes canonical article URLs and excludes legacy redirect URLs", async ({ request }) => {
  const response = await request.get("/sitemap.xml");
  expect(response.ok()).toBeTruthy();
  const sitemap = await response.text();
  expect(sitemap).toContain("<loc>https://marjan.in/article-reading-habit</loc>");
  for (const route of ["/parenting", "/kids-education", "/activities", "/mobile-habit", "/kids-corner", "/privacy-policy", "/contact", "/terms", "/affiliate-disclosure"]) {
    expect(sitemap).toContain("<loc>https://marjan.in" + route + "</loc>");
  }
  expect(sitemap).not.toContain("<loc>https://marjan.in/reading-habit</loc>");
  expect(sitemap).not.toContain("<loc>https://marjan.in/reading-habit.html</loc>");
});

test("every generated HTML page has complete SEO metadata and valid JSON-LD", async () => {
  const outputRoot = path.join(process.cwd(), "_site");
  const files = listHtmlFiles(outputRoot);
  expect(files.length).toBeGreaterThan(20);
  for (const file of files) {
    const html = fs.readFileSync(file, "utf8");
    const relative = path.relative(outputRoot, file).replaceAll(path.sep, "/");
    expect((html.match(/<title\b[^>]*>[\s\S]*?<\/title>/gi) || []), relative).toHaveLength(1);
    const hasMeta = (attribute, key) => new RegExp("<meta\\b(?=[^>]*" + attribute + "=[\"']" + key + "[\"'])[^>]*>", "i").test(html);
    expect(hasMeta("name", "description"), relative).toBeTruthy();
    for (const key of ["og:type", "og:site_name", "og:title", "og:description", "og:url"]) {
      expect(hasMeta("property", key), relative + " " + key).toBeTruthy();
    }
    expect((html.match(/<link\b[^>]*rel=["']canonical["'][^>]*>/gi) || []), relative).toHaveLength(1);
    const schemas = [...html.matchAll(/<script\b(?=[^>]*data-marjan-seo=["']true["'])[^>]*>([\s\S]*?)<\/script>/gi)];
    expect(schemas, relative).toHaveLength(1);
    expect(() => JSON.parse(schemas[0][1]), relative).not.toThrow();
  }
});

test("article pages include Article structured data", async ({ page }) => {
  await page.goto("/article-reading-habit");
  const schema = JSON.parse(await page.locator('script[data-marjan-seo="true"]').textContent());
  expect(schema["@graph"].some(item => item["@type"] === "Article")).toBeTruthy();
  const faq = schema["@graph"].find(item => item["@type"] === "FAQPage");
  expect(faq?.mainEntity?.length).toBeGreaterThanOrEqual(2);
});


test("Blog page 2 can be opened directly and pagination state is reflected in the URL", async ({ page }) => {
  await page.goto("/blog/?page=2");
  await expect(page.locator("#blogPageStatus")).toHaveText("Page 2 of 5");
  await expect(page.locator("#blogGrid .blog-card:not([hidden])")).toHaveCount(4);
  await expect(page).toHaveURL(/\/blog\/?\?page=2$/);
  await page.locator("#blogPrev").click();
  await expect(page.locator("#blogPageStatus")).toHaveText("Page 1 of 5");
  await expect(page).toHaveURL(/\/blog\/?$/);
});

test("Search page uses the clean canonical route", async ({ page }) => {
  await page.goto("/search/");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://marjan.in/search");
});

test("Cloudflare Pages pagination redirect rule is present and newline-separated", async () => {
  const redirects = fs.readFileSync(path.join(process.cwd(), "_redirects"), "utf8");
  expect(redirects.split(/\r?\n/)).toContain("/blog/page/2 /blog?page=2 301");
});

test("Baby Names search, letter filter, reset and Load More controls", async ({ page }) => {
  await page.goto("/baby-names/");
  await expect(page.locator("#baby-name-result-count")).toHaveText("538 names");
  const cards = page.locator("#baby-name-results .baby-name-card");
  await expect(cards).toHaveCount(48);
  await page.locator("#baby-name-load-more").click();
  await expect(cards).toHaveCount(96);

  const letter = page.locator("#baby-name-letter");
  await letter.selectOption("a");
  await letter.dispatchEvent("change");
  const filteredCount = Number((await page.locator("#baby-name-result-count").textContent()).match(/\d+/)?.[0]);
  expect(filteredCount).toBeGreaterThan(0);
  expect(filteredCount).toBeLessThan(538);
  await expect(cards).toHaveCount(Math.min(filteredCount, 48));

  await page.locator("#baby-name-search").fill("xyz-no-name-match");
  await expect(page.locator("#baby-name-no-results")).toBeVisible();
  await expect(cards).toHaveCount(0);
  await page.locator("#baby-name-reset").click();
  await expect(page.locator("#baby-name-result-count")).toHaveText("538 names");
  await expect(cards).toHaveCount(48);
});


test("footer category accordions collapse on mobile and expand on desktop", async ({ page }) => {
  const groups = page.locator(".marjan-footer-category-menu .marjan-footer-category>details");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(groups).toHaveCount(8);
  const productsSummary = groups.nth(6).locator("summary");
  await expect(productsSummary).toHaveCSS("display", "grid");
  await expect(productsSummary).toHaveCSS("grid-template-columns", /\d+px\s+\d+px/);
  for (let i = 0; i < 8; i++) {
    await expect(groups.nth(i)).not.toHaveAttribute("open", "");
    await expect(groups.nth(i).locator(".footer-category-links a").first()).toBeHidden();
  }

  const firstGroup = groups.first();
  await firstGroup.locator("summary").click();
  await expect(firstGroup).toHaveAttribute("open", "");
  await expect(firstGroup.locator(".footer-category-links a").first()).toBeVisible();

  await page.setViewportSize({ width: 1280, height: 900 });
  for (let i = 0; i < 8; i++) {
    await expect(groups.nth(i)).toHaveAttribute("open", "");
    await expect(groups.nth(i).locator(".footer-category-links a").first()).toBeVisible();
  }

  await page.setViewportSize({ width: 390, height: 844 });
  for (let i = 0; i < 8; i++) {
    await expect(groups.nth(i)).not.toHaveAttribute("open", "");
    await expect(groups.nth(i).locator(".footer-category-links a").first()).toBeHidden();
  }
});
