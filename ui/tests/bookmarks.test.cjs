const test = require("node:test");
const assert = require("node:assert/strict");
const { readBookmarks } = require("../bookmarks.js");

test("bookmarks only include unique HTTP(S) URLs", () => {
  assert.deepEqual(readBookmarks(JSON.stringify([
    "https://example.com/a",
    "https://example.com/a",
    "javascript:alert(1)",
    "file:///etc/passwd",
    null,
    "not a URL",
  ])), ["https://example.com/a"]);
});

test("malformed bookmark data does not break the page", () => {
  assert.deepEqual(readBookmarks('{"not":"an array"}'), []);
  assert.deepEqual(readBookmarks("{"), []);
});

test("HTML-like text is encoded by URL parsing before text-only rendering", () => {
  const hostile = 'https://example.com/"><img src=x onerror=alert(1)>';
  const [result] = readBookmarks(JSON.stringify([hostile]));
  assert.equal(result, "https://example.com/%22%3E%3Cimg%20src=x%20onerror=alert(1)%3E");
});
