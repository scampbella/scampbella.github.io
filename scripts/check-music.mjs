import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const posts = JSON.parse(readFileSync("assets/data/albums.json", "utf8"));
const files = new Set(readdirSync("music/blurbs").filter(name => name.endsWith(".md")));
const covers = new Set(readdirSync("assets/images/albums"));
const slugs = new Set();

for (const post of posts) {
    const { slug, name, date } = post;
    assert.match(slug, /^[a-z0-9-]+$/);
    assert(!slugs.has(slug), `Duplicate slug: ${slug}`);
    slugs.add(slug);
    assert(name && date, `Missing name or date for ${slug}`);
    assert(!("blurb" in post || "blurbPreview" in post), `Keep the text for ${slug} in Markdown`);
    assert(covers.has(`${slug}-md.avif`), `Missing cover for ${slug}`);
    assert(files.delete(`${slug}.md`), `Missing Markdown file for ${slug}`);
    const text = readFileSync(`music/blurbs/${slug}.md`, "utf8").trim();
    const parts = text.split("<!-- more -->");
    assert(parts.length <= 2 && parts.every(part => part.trim()), `Empty text or invalid excerpt break in ${slug}.md`);
}

assert.equal(files.size, 0, `Missing index entries for ${[...files].join(", ")}`);
console.log(`Checked ${posts.length} music posts and covers.`);
