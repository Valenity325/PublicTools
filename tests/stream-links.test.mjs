import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const page = readFileSync(new URL("../tools/chords/index.html", import.meta.url), "utf8");
const script = id => page.match(new RegExp('<script id="' + id + '">([\\s\\S]*?)</script>'))[1];
// Resolving a player or sharing the page must work without fetch or a lookup.
const { player, handoff } = runInNewContext([script("apple-charts"), script("stream-links"), "StreamLinks"].join("\n"), { URL });

test("opens player pages without carrying over tracking parameters", () => {
  assert.equal(player("들어봐 https://music.apple.com/kr/album/title/10?l=ko&i=42&uo=4"),
    "https://music.apple.com/kr/album/title/10?i=42");
  assert.equal(player("https://geo.music.apple.com/us/song/42?ls=1"), "https://music.apple.com/us/song/42");
  assert.equal(player("https://youtu.be/Abc-d_e2345?si=private"), "https://www.youtube.com/watch?v=Abc-d_e2345");
  assert.equal(player("https://music.youtube.com/watch?v=Abc-d_e2345&list=x"), "https://music.youtube.com/watch?v=Abc-d_e2345");
  assert.equal(player("https://m2.melon.com/song/detail.htm?songId=123"), "https://www.melon.com/song/detail.htm?songId=123");
  assert.equal(player("https://m.bugs.co.kr/track/123?wl_ref=test"), "https://music.bugs.co.kr/track/123");
  assert.equal(player("https://open.spotify.com/track/abc123?si=private"), "https://open.spotify.com/track/abc123");
});

test("untrusted URLs cannot be launched from a handoff", () => {
  for (const input of ["", "https://music.apple.com.other.test/kr/song/1", "https://user@music.apple.com/kr/song/1",
    "https://music.apple.com:8080/kr/song/1", "https://music.apple.com/kr/artist/1", "https://youtu.be/not-a-video-id",
    "https://www.youtube.com/redirect?q=https://example.org", "javascript:alert(1)", "https://[broken",
    "http://music.apple.com/us/song/1", "https://example.org/?to=https://music.apple.com/kr/song/12"]) {
    assert.equal(player(input), null, input);
  }
});

test("a handoff keeps the selected song in the page fragment and supports an empty link", () => {
  const tool = "https://example.org/tools/chords/";
  const song = player("https://music.apple.com/kr/album/밤편지/10?i=42&uo=4");
  const result = new URL(handoff(tool + "?v=old#previous", song));
  assert.equal(result.origin + result.pathname + result.search, tool);
  assert.equal(player(new URLSearchParams(result.hash.slice(1)).get("listen")), song);
  assert.equal(handoff(tool + "?v=old#previous", null), tool);
});
