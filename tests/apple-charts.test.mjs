import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const page = readFileSync(new URL("../tools/chords/index.html", import.meta.url), "utf8");
const script = id => page.match(new RegExp('<script id="' + id + '">([\\s\\S]*?)</script>'))[1];
const implementation = [script("chord-engine"), script("apple-charts"), "AppleCharts"].join("\n");
const charts = fetch => runInNewContext(implementation, { URL, TextEncoder, fetch });
const ok = data => ({ ok: true, json: async () => data });
const song = { artist: "IU", title: "Through the Night" };
const manifest = { version: 1, built: "sample", perBody: 4, minPrefix: 2,
  depth: { a: {}, t: { th: 3 } }, files: { a: ["iu"], t: ["th", "thr"] } };

test("share links distinguish a selected track from its album and reject lookalike hosts", () => {
  const { parseLink } = charts();
  for (const input of [
    "아이유 https://music.apple.com/kr/album/밤편지/50?l=ko&i=123&uo=4",
    "https://music.apple.com/kr/song/123",
    "music.apple.com/kr/song/don't-stop/123?ls=1",
    "https://geo.music.apple.com/kr/playlist/list/pl.1?i=123",
    "https://itunes.apple.com/kr/album/name/id50?i=123"
  ]) {
    assert.deepEqual({ ...parseLink(input) }, { country: "kr", id: "123", album: false });
  }
  assert.deepEqual({ ...parseLink("https://music.apple.com/album/title/50") },
    { country: "us", id: "50", album: true });
  for (const input of ["", "https://music.apple.com.example.org/kr/song/2", "https://example.org/music.apple.com/kr/song/2",
    "https://music.apple.com/kr/artist/123", "https://music.apple.com/kr/playlist/pl.1",
    "https://music.apple.com/kr/album/123?i=bad", "https://music.apple.com/us/song/9999999999999999"]) {
    assert.equal(parseLink(input), null, input);
  }
});

test("Apple lookup sends just the ID and country, uses localized versions of the same track and ignores unrelated rows", async () => {
  const requests = [];
  const controller = new AbortController();
  const api = charts(async (url, options) => {
    requests.push({ url: String(url), options });
    const local = url.searchParams.get("country") === "kr";
    const row = { kind: "song", trackId: 123, trackName: local ? "밤편지" : song.title, artistName: local ? "아이유" : song.artist };
    return ok({ results: [row, { ...row, trackId: 321 }, { ...row, kind: "music-video" }] });
  });
  const result = await api.apple(api.parseLink("https://music.apple.com/kr/album/title/50?i=123&token=secret"), controller.signal);
  assert.deepEqual(requests.map(r => r.url), ["https://itunes.apple.com/lookup?id=123&country=kr", "https://itunes.apple.com/lookup?id=123&country=us"]);
  for (const { options } of requests) {
    assert.equal(options.signal, controller.signal);
    assert.equal(options.credentials, "omit");
    assert.equal(options.referrerPolicy, "no-referrer");
  }
  assert.deepEqual(Array.from(result, s => [s.id, s.artist, s.title]), [["123", "아이유", "밤편지"], ["123", song.artist, song.title]]);
});

test("preview lookup uses only the selected track and the shared storefront, without a chart search", async () => {
  const requests = [];
  const previewUrl = "https://audio-ssl.itunes.apple.com/itunes-assets/clip.m4a?abc=123";
  const api = charts(async url => {
    requests.push(String(url));
    const row = { kind: "song", trackId: 1453181663, trackName: "잘 지내자, 우리", artistName: "짙은", previewUrl };
    return ok({ results: [{ ...row, trackId: 12 }, row, { ...row, kind: "music-video" }] });
  });
  const link = api.parseLink("https://music.apple.com/kr/album/잘-지내자-우리/1453181657?i=1453181663&ls=1");
  const result = await api.apple(link, undefined, false);
  assert.deepEqual(requests, ["https://itunes.apple.com/lookup?id=1453181663&country=kr"]);
  assert.equal(result.length, 1);
  assert.equal(result[0].preview, previewUrl);
  assert.equal(result[0].link, "https://music.apple.com/kr/song/1453181663");
});

test("an absent, untrusted or invalid preview never becomes a playback URL", async () => {
  for (const previewUrl of [undefined, null, "", "bad url", "blob:fake", "data:audio/mpeg;base64,AA",
    "https://audio-ssl.itunes.apple.com.other.net/clip", "https://audio-ssl.itunes.apple.com@other.net/clip",
    "https://a:b@audio-ssl.itunes.apple.com/clip", "https://audio-ssl.itunes.apple.com:8888/clip",
    "http://audio-ssl.itunes.apple.com/clip", "https://example.org/clip.m4a"]) {
    const api = charts(async () => ok({ results: [
      { kind: "song", trackId: 42, trackName: "One", artistName: "Band", previewUrl }
    ] }));
    const [track] = await api.apple(api.parseLink("https://music.apple.com/kr/song/42"), undefined, false);
    assert.equal(track.title, "One");
    assert.equal(track.preview, "", String(previewUrl));
  }
});

const source = { title: "잘 지내자, 우리", artist: "짙은(Zitten)" };
const sample = { kind: "song", trackId: 1453181663, trackName: source.title, artistName: "짙은",
  collectionName: "사랑의 단상", previewUrl: "https://audio-ssl.itunes.apple.com/song.m4a" };
test("a Korean preview must match the artist, track and version even when a live performance ranks first", async () => {
  const rows = [{ ...sample, trackId: 2, trackName: sample.trackName + " (Live)" },
    { ...sample, trackId: 3, artistName: "로이킴" }, sample];
  const controller = new AbortController();
  const calls = [];
  const api = charts(async (url, opts) => {
    calls.push(url.pathname);
    assert.equal(opts.signal, controller.signal);
    assert.equal(opts.credentials, "omit");
    assert.equal(opts.referrerPolicy, "no-referrer");
    if (url.pathname === "/search") {
      assert.equal(url.searchParams.get("country"), "us");
      assert.equal(url.searchParams.get("term"), "짙은 잘 지내자, 우리");
      assert.equal(url.searchParams.get("entity"), "song");
      assert.equal(url.searchParams.has("media"), false);
      return ok({ results: rows.map(r => ({ ...r, artistName: r.artistName === "짙은" ? "Zitten" : "Roy Kim" })) });
    }
    assert.equal(url.searchParams.get("country"), "kr");
    assert.equal(url.searchParams.get("id"), "2,3,1453181663");
    return ok({ results: [...rows, { ...sample, trackId: 88 }] });
  });
  const result = await api.previews(source, controller.signal);
  assert.deepEqual(calls, ["/search", "/lookup"]);
  assert.equal(result.song.id, "1453181663");
  assert.equal(result.song.country, "kr");
  assert.equal(result.song.album, "사랑의 단상");
});

test("multiple releases and non-identical arrangements require selection, never automatic playback", async () => {
  const result = rows => charts(async () => ok({ results: rows })).previews(source);
  const duplicate = await result([sample, { ...sample, trackId: 2, collectionName: "싱글" }]);
  assert.equal(duplicate.song, undefined);
  assert.deepEqual(Array.from(duplicate.choices, s => s.album), ["사랑의 단상", "싱글"]);
  const live = await result([{ ...sample, trackName: sample.trackName + " (Live)" }]);
  assert.equal(live.song, undefined);
  assert.equal(live.choices.length, 1);
  for (const rows of [[], [{ ...sample, artistName: "최유리" }], [{ ...sample, previewUrl: "https://example.org/fake" }],
    [{ ...sample, trackName: "다른 곡" }], [{ ...sample, kind: "music-video" }]]) {
    assert.equal((await result(rows)).choices.length, 0);
  }
});

test("an alternate search can find an indie release but cannot supply a non-Korean preview", async () => {
  const requests = [];
  const api = charts(async url => {
    const country = url.searchParams.get("country");
    requests.push(country);
    if (country === "us") return ok({ results: [] });
    return ok({ results: [{ ...sample, previewUrl: "https://audio-ssl.itunes.apple.com/" + country + ".m4a" }] });
  });
  const { song } = await api.previews(source);
  assert.deepEqual(requests, ["us", "jp", "kr"]);
  assert.equal(song.preview, "https://audio-ssl.itunes.apple.com/kr.m4a");
});

test("album lookup keeps track order, filters other albums and handles a missing storefront", async () => {
  const api = charts(async url => {
    if (url.searchParams.get("country") === "kr") throw new Error("unavailable");
    if (url.searchParams.get("entity") !== "song") return ok({ results: [] });
    const row = { kind: "song", trackId: 5, collectionId: 50, trackName: "One", artistName: "Band" };
    return ok({ results: [{ wrapperType: "collection" }, row, { ...row, trackId: 7, collectionId: 91 },
      { ...row, trackId: 8, trackName: "Two" }] });
  });
  const result = await api.apple(api.parseLink("https://music.apple.com/kr/album/name/50"));
  assert.deepEqual(Array.from(result, s => [s.id, s.title]), [["5", "One"], ["8", "Two"]]);
});

test("title alone never selects another artist, a different band or a live recording", () => {
  const { matchSong } = charts();
  const wrong = [[1, song.title, "Another Singer"], [2, song.title + " (Live)", "IU"], [3, "Night", "IU"]];
  assert.equal(matchSong(wrong, [song]), null);
  assert.equal(matchSong([[5, "Home", "One"]], [{ artist: "One & Two", title: "Home" }]), null);
  const right = [4, "Through The Night", "IU"];
  assert.equal(matchSong([...wrong, right], [{ artist: "아이유", title: "밤편지" }, song]), right);
  assert.equal(matchSong([right], [{ artist: "IU", title: "Through the Night (2017 Remaster)" }]), right);
  assert.equal(matchSong([[5, "Deja Vu", "Beyoncé"]], [{ artist: "Beyonce", title: "Déjà Vu (feat. Guest)" }])[0], 5);
});

test("lookup follows prefix splits and packed rows, preserving repeated sections without inventing times", async () => {
  const paths = [];
  const api = charts(async url => {
    const path = new URL(url).pathname.split("/cx/")[1];
    paths.push(path);
    if (path === "manifest.json") return ok(manifest);
    if (path === "a/6975.json") return { ok: false, status: 503 };
    if (path === "t/746872.json") return ok([[9, song.title, song.artist, "G"]]);
    if (path === "c/2.json") return ok([null, { k: "G", p: ["G D/F#", "Em7"], s: [["Verse", 0], ["Chorus", 1], ["Verse 2", 0]] }]);
    throw new Error("Unexpected path");
  });
  assert.equal(api.shard(manifest, "t", "th"), "t/7468.json");
  const result = await api.find([song, song]);
  assert.deepEqual(paths, ["manifest.json", "a/6975.json", "t/746872.json", "c/2.json"]);
  assert.deepEqual(Array.from(result.parts, part => [part.label, part.index, part.length]),
    [["Verse", 0, 2], ["Chorus", 2, 1], ["Verse 2", 3, 2]]);
  assert.deepEqual(Array.from(result.segments, s => s.name), ["G", "D/F#", "Em7", "G", "D/F#"]);
  assert.equal(result.segments.some(s => "start" in s), false);
});

test("missing results, unavailable services and malformed chart data stay distinct", async () => {
  const empty = charts(async url => ok(url.endsWith("manifest.json") ? manifest : []));
  assert.equal(await empty.find([song]), null);
  const down = charts(async url => String(url).endsWith("manifest.json") ? ok(manifest) : { ok: false, status: 503 });
  await assert.rejects(down.find([song]), /Index unavailable/);
  await assert.rejects(down.apple({ country: "us", id: "123" }), /Apple lookup failed/);
  const data = { k: "G", p: ["G"], s: [["Verse", 0]] };
  assert.throws(() => empty.expand(data, "C"), /Invalid chart/);
  assert.throws(() => empty.expand({ ...data, s: [["Verse", 9]] }, "G"), /Invalid section/);
  assert.throws(() => empty.expand({ ...data, p: ["G <script>"] }, "G"), /Invalid progression/);
});

test("extended chord symbols transpose both root and bass without losing their quality", () => {
  const { transpose, validSymbol } = charts();
  for (const name of ["G", "Bbm7", "F#m7/C#", "Cm(maj7)", "Abadd9", "B7sus4", "C6/9", "N.C."]) assert.ok(validSymbol(name), name);
  for (const name of ["", "Garbage", "A/B/C", "C E", "<b>G</b>"]) assert.ok(!validSymbol(name), name);
  assert.equal(transpose("F#m7/C#", 1), "Gm7/D");
  assert.equal(transpose("Bbmaj7/D", -2), "Abmaj7/C");
  assert.equal(transpose("Gb", 0), "Gb");
  assert.equal(transpose("N.C.", 3), "N.C.");
  assert.equal(transpose("Dmaj7/F#", -2), "Cmaj7/E");
  assert.equal(transpose("Cmaj7/E", 2), "Dmaj7/F#");
  assert.equal(transpose("Gb/Bb", -12), "Gb/Bb");
  assert.equal(transpose("C/E", -23), "C#/F");
});
