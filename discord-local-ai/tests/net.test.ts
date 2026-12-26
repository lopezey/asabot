import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { gameTips } from "../src/gametips.ts";
import { fetchImageAsBase64 } from "../src/media.ts";
import { inTurn } from "../src/net.ts";

/** A page that says it's compressed and turns to garbage halfway: Node never finishes reading it, whatever its time limit. */
async function damaged(run: (url: string) => Promise<void>) {
  const page = gzipSync(JSON.stringify({ a: Array.from({ length: 9000 }, (_, i) => i * 7919) }));
  const garbage = Buffer.concat(Array.from({ length: 160 }, (_, i) => createHash("sha256").update("x" + i).digest()));
  const server = http.createServer((_, res) => {
    res.writeHead(200, { "content-type": "application/json", "content-encoding": "gzip" });
    res.write(page.subarray(0, page.length >> 1));
    setTimeout(() => res.end(garbage), 50);
  }).listen(0, "127.0.0.1");
  await new Promise(r => server.once("listening", r));
  try { await run(`http://127.0.0.1:${(server.address() as { port: number }).port}/`); }
  finally { server.closeAllConnections(); server.close(); }
}
const stuck = (ms: number) => new Promise<string>(r => setTimeout(() => r("stuck"), ms));

test("a damaged page from a wiki or a picture site can't leave her waiting forever", async t => {
  const limit = AbortSignal.timeout.bind(AbortSignal), get = globalThis.fetch;
  t.mock.method(AbortSignal, "timeout", () => limit(400));
  await damaged(async url => {
    t.mock.method(globalThis, "fetch", (_: string, init?: RequestInit) => get(url, init));
    assert.ok(await Promise.race([fetchImageAsBase64(url), stuck(3000)]) === null, "the picture never came back");
    const tips = await Promise.race([gameTips("how do i beat eye of cthulhu in terraria", [], [], async () => "Terraria | Eye of Cthulhu"), stuck(3000)]);
    assert.notEqual(tips, "stuck");
    assert.ok((tips as { ready: string }).ready, "she says she found nothing");
  });
});

test("one reply that never finishes doesn't hold up everyone after it", async () => {
  const after = await Promise.race([inTurn(new Promise(() => {}), 50).then(() => "next"), stuck(2000)]);
  assert.equal(after, "next");
  assert.equal(await inTurn(Promise.reject(Error("x")), 50).then(() => "next"), "next");
});
