import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const page = readFileSync(new URL("../tools/chords/index.html", import.meta.url), "utf8");
const script = id => page.match(new RegExp('<script id="' + id + '">([\\s\\S]*?)</script>'))[1];
// Resolving a player or sharing the page must work without fetch or a lookup.
const streams = fetch => runInNewContext([script("apple-charts"), script("stream-links"), "StreamLinks"].join("\n"), { URL, fetch });
const { player, handoff, serviceLink } = streams();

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

test("Melon and Bugs accept direct mobile and desktop song links without passing on tracking details", () => {
  const melon = "https://www.melon.com/song/detail.htm?songId=5506296";
  const bugs = "https://music.bugs.co.kr/track/3817387";
  assert.deepEqual({ ...serviceLink("잘 지내자, 우리 (https://m2.melon.com/song/detail.htm?src=abc&songId=5506296)") },
    { service: "melon", id: "5506296", url: melon });
  assert.equal(player("m.melon.com/song/detail.htm?songId=5506296#x"), melon);
  assert.deepEqual({ ...serviceLink("http://m.bugs.co.kr/track/3817387/?wl_ref=test") },
    { service: "bugs", id: "3817387", url: bugs });
  for (const value of ["https://music.bugs.co.kr.example.com/track/42", "https://music.bugs.co.kr:4000/track/1",
    "https://www.melon.com/album/detail.htm?songId=77", "https://m2.melon.com/song/detail.htm?songId=-1",
    "https://www.melon.com/song/detail.htm?songId=123abc", "https://music.bugs.co.kr/album/42",
    "https://example.com/?link=https://music.bugs.co.kr/track/42", "https://kko.to/name/second"]) {
    assert.equal(serviceLink(value), null, value);
  }
});

test("metadata lookup sends only the canonical public song URL and verifies the resulting service and track ID", async () => {
  const controller = new AbortController();
  const link = serviceLink("https://m.bugs.co.kr/track/3817387?user=private#token");
  let finalUrl = link.url;
  const { identify } = streams(async (url, options) => {
    assert.equal(url.origin + url.pathname, "https://api.poly.io/og");
    assert.deepEqual([...url.searchParams], [["url", "https://music.bugs.co.kr/track/3817387"]]);
    assert.equal(options.signal, controller.signal);
    assert.equal(options.credentials, "omit");
    assert.equal(options.referrerPolicy, "no-referrer");
    return { ok: true, json: async () => ({ ok: true, finalUrl, title: "잘 지내자, 우리 / 짙은(Zitten)" }) };
  });
  assert.deepEqual({ ...await identify(link, controller.signal, false) }, { title: "잘 지내자, 우리", artist: "짙은(Zitten)" });
  for (finalUrl of ["https://music.bugs.co.kr/track/1", "https://www.melon.com/song/detail.htm?songId=3817387",
    "https://example.org/track/3817387"]) assert.equal(await identify(link, controller.signal, false), null);
});

test("a retryable Bugs timeout can use the mobile page for the same track only", async () => {
  const link = serviceLink("https://music.bugs.co.kr/track/3817387?ref=private");
  const requests = [];
  let finalUrl = link.url;
  const { identify } = streams(async url => {
    const page = url.searchParams.get("url");
    requests.push(page);
    return { ok: true, json: async () => page === link.url
      ? { ok: false, code: "target_unreachable", retryable: true }
      : { ok: true, finalUrl, title: "잘 지내자, 우리 / 짙은(Zitten)" } };
  });
  const signal = new AbortController().signal;
  assert.equal((await identify(link, signal, false)).title, "잘 지내자, 우리");
  assert.deepEqual(requests, [link.url, "https://m.bugs.co.kr/track/3817387"]);
  finalUrl = "https://music.bugs.co.kr/track/42";
  assert.equal(await identify(link, signal, true), null);
});

test("short links require a verified final song page and never open an arbitrary destination", async () => {
  const signal = new AbortController().signal;
  const short = serviceLink("https://kko.to/abc_123XYZ?token=private");
  assert.equal(short.url, "https://kko.to/abc_123XYZ");
  assert.equal(player(short.url), null);
  let finalUrl = "https://www.melon.com/song/detail.htm?songId=5506296";
  let title = "잘 지내자, 우리 - 짙은";
  const { identify } = streams(async () => ({ ok: true, json: async () => ({ ok: true, finalUrl, title }) }));
  assert.deepEqual({ ...await identify(short, signal, true) }, { title: "잘 지내자, 우리", artist: "짙은" });
  finalUrl = "https://www.melon.com/album/detail.htm?albumId=12";
  assert.equal(await identify(short, signal, true), null);
  finalUrl = "https://music.bugs.co.kr/track/3817387";
  title = "잘 지내자, 우리 / 짙은(Zitten)";
  assert.equal(await identify(short, signal, true), null);
  const bugs = serviceLink("https://bugs.kr/!abc123");
  assert.equal((await identify(bugs, signal, true)).artist, "짙은(Zitten)");
  assert.equal(await streams(async () => ({ ok: false, status: 429 })).identify(bugs, signal, true), null);
});

test("a handoff keeps the selected song in the page fragment and supports an empty link", () => {
  const tool = "https://example.org/tools/chords/";
  const song = player("https://music.apple.com/kr/album/밤편지/10?i=42&uo=4");
  const result = new URL(handoff(tool + "?v=old#previous", song));
  assert.equal(result.origin + result.pathname + result.search, tool);
  assert.equal(player(new URLSearchParams(result.hash.slice(1)).get("listen")), song);
  assert.equal(handoff(tool + "?v=old#previous", null), tool);
});
