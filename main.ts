// Boost X entry checker for the 2026-12-16 make.fun daily.
//
// The entry itself lives on X: up to four public quote posts, each tied to a
// different @makefunai pool post and liked from the same account. This
// program only audits the local record of those posts, POSTS.json, and
// writes a small deterministic summary into the output folder so the house
// harness can run it twice and compare bytes.
//
// Accepted record shapes (the validator wants the object form):
//   {"posts": ["https://x.com/<handle>/status/<id>", ...]}
// A bare JSON array of the same strings is also read, so a hand-edited file
// in either shape still runs; the summary always reports the object form.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type PostRef = {
  handle: string;
  id: string;
  url: string;
};

const MAX_POSTS = 4;
const STATUS_PATTERN =
  /^https?:\/\/(?:www\.|mobile\.)?(?:x\.com|twitter\.com)\/([A-Za-z0-9_]{1,15})\/status\/(\d+)(?:[/?#].*)?$/;

function readRecord(botDir: string): unknown {
  const raw = readFileSync(join(botDir, "POSTS.json"), "utf8");
  return JSON.parse(raw) as unknown;
}

function extractUrls(record: unknown): string[] {
  if (Array.isArray(record)) {
    return record.map((item) => String(item));
  }
  if (record !== null && typeof record === "object" && "posts" in record) {
    const posts = (record as { posts: unknown }).posts;
    if (!Array.isArray(posts)) {
      throw new Error('POSTS.json: "posts" must be an array of post URLs');
    }
    return posts.map((item) => String(item));
  }
  throw new Error('POSTS.json must be {"posts": [url, ...]} or a bare array');
}

function parsePost(url: string): PostRef {
  const match = STATUS_PATTERN.exec(url.trim());
  if (!match) {
    throw new Error(`POSTS.json: not an X status URL: ${url}`);
  }
  const handle = match[1];
  const id = match[2];
  return { handle, id, url: `https://x.com/${handle}/status/${id}` };
}

function audit(posts: PostRef[]): string[] {
  const notes: string[] = [];
  if (posts.length === 0) {
    notes.push("no posts recorded yet: fill POSTS.json after posting on X");
  } else if (posts.length < MAX_POSTS) {
    notes.push(
      `only ${posts.length} of ${MAX_POSTS} slots used; each extra quote post can add score`,
    );
  }
  if (posts.length > MAX_POSTS) {
    throw new Error(
      `POSTS.json lists ${posts.length} posts; at most ${MAX_POSTS} may be entered`,
    );
  }
  const seenIds = new Set<string>();
  for (const post of posts) {
    if (seenIds.has(post.id)) {
      throw new Error(`POSTS.json repeats post id ${post.id}`);
    }
    seenIds.add(post.id);
    if (post.handle.toLowerCase() === "makefunai") {
      throw new Error("POSTS.json must name our posts, never @makefunai's");
    }
  }
  const handles = new Set(posts.map((post) => post.handle.toLowerCase()));
  if (handles.size > 1) {
    throw new Error(
      `POSTS.json mixes accounts (${[...handles].join(", ")}); one account only`,
    );
  }
  return notes;
}

function main(): void {
  const botDir = process.env.MAKEFUN_BOT_DIR ?? ".";
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "out";

  const urls = extractUrls(readRecord(botDir));
  const posts = urls.map(parsePost);
  const notes = audit(posts);

  const summary = {
    competition: "boost-x-daily-20261216-2000",
    account: posts.length > 0 ? posts[0].handle : null,
    count: posts.length,
    posts: posts.map((post) => post.url),
    // Numeric ids in record order, so a reviewer can diff two runs at a
    // glance without parsing the URLs back apart.
    post_ids: posts.map((post) => post.id),
    notes,
  };

  mkdirSync(outputDir, { recursive: true });
  writeFileSync(
    join(outputDir, "posts.summary.json"),
    JSON.stringify(summary, null, 2) + "\n",
    "utf8",
  );
  console.log(
    `boost-x-daily-20261216-2000: ${posts.length} post(s) recorded` +
      (notes.length > 0 ? ` (${notes.join("; ")})` : ""),
  );
}

main();
