// হিসাবের (calc / fundInfo / মিল লক) টেস্ট — index.html থেকেই আসল ফাংশনগুলো তুলে এনে চালানো হয়, তাই অ্যাপ আর টেস্ট একই কোড দেখে।
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const app = html.slice(html.indexOf('<script id="app">') + 17);
const lines = app.split("\n");

// একটা top-level ঘোষণা (const X=… বা function X(…)) আর তার পরের ইনডেন্ট করা লাইনগুলো
function grab(name) {
  const i = lines.findIndex((l) => l.startsWith("function " + name + "(") || l.startsWith("const " + name + "="));
  if (i < 0) throw new Error("index.html-এ পাওয়া যায়নি: " + name);
  let j = i + 1;
  while (j < lines.length && /^\s/.test(lines[j])) j++;
  return lines.slice(i, j).join("\n");
}
const NAMES = ["mk2", "nextM", "SH", "p", "sum", "pad", "dk", "shiftD", "dhk", "MCUT", "mlLocked", "isMem", "isAct", "rv", "sv", "XI_ADV", "calc", "xpOf", "fuOf", "fuS", "monMoney", "monHas", "fundInfo"];
const src = NAMES.map(grab).join("\n") + "\n;({calc,fundInfo,mlLocked,p,setS:(x,m)=>{S=x;MONTHS=m}})";

function load(S, MONTHS) {
  const ctx = vm.createContext({ S, MONTHS });
  vm.runInContext("var S,MONTHS;", ctx);
  const api = vm.runInContext(src, ctx);
  api.setS(S, MONTHS);
  return api;
}
const base = (months) => ({
  members: [{ id: "a", name: "এ", rent: 2000 }, { id: "b", name: "বি", rent: 2000 }, { id: "c", name: "সি", rent: 2500 }],
  def: { khala: 500, extra: 200, wifi: 600 },
  months,
});
const close = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} ≠ ${b}`);

test("হিসাব: মিল রেট, সদস্যের প্রদান, ফান্ড — সব মিলে যায়", () => {
  const S = base({ "2026-11": { r: { a: { b: "3000", m: "60" }, b: { b: "1000", m: "50" }, c: { b: "0", m: "40" } }, s: {} } });
  const { calc } = load(S, ["2026-11"]);
  const c = calc("2026-11");
  close(c.rate, 4000 / 150);
  // ফান্ড = সবার কাছ থেকে আসা − ভাড়া/খালা/বিবিধ খরচ = শুধু "অতিরিক্ত" (৩ × ২০০)
  close(c.fund, 600);
  close(c.income, c.rows.reduce((a, r) => a + r.P, 0));
  // বাজার + মোট প্রদান = নিজের ভাগের সব খরচ
  for (const r of c.rows) close(r.P + r.bazar, r.rent + r.khala + 200 + r.mc + r.extra);
});

test("নিজের টাকায় কেনা: কেনা সদস্যের প্রদান থেকে বাদ, ফান্ড অপরিবর্তিত", () => {
  const S = base({ "2026-11": { r: { a: { b: "3000", m: "60" }, b: { b: "1000", m: "50" }, c: { b: "0", m: "40" } }, s: {}, sx: [{ id: "x1", n: "টিস্যু", a: "75", m: "a" }] } });
  const { calc } = load(S, ["2026-11"]);
  const c = calc("2026-11");
  close(c.fund, 600);
  close(c.rows.find((r) => r.id === "a").RB, 75);
});

test("ভবিষ্যতের জমা হিসেবে চিহ্নিত খরচে কেনা সদস্যের ছাড় দ্বিগুণ বাদ যায় না", () => {
  const S = base({ "2026-11": { r: { a: { b: "3000", m: "60" }, b: { b: "1000", m: "50" }, c: { b: "0", m: "40" } }, s: {}, sx: [{ id: "x1", n: "উন্নয়ন", a: "300", m: "a" }], xt: { x1: "res" } } });
  const { calc } = load(S, ["2026-11"]);
  const c = calc("2026-11");
  // ৩০০ জমা থাকে (৬০০ + ৩০০), কারও প্রদান থেকে ছাড় হয় না
  close(c.fund, 900);
  close(c.rbT, 0);
});

test("ফান্ডের জের: বাজার/মিল ছাড়া শুধু টাকার ঘর লেখা মাসও পরের মাসে যায়", () => {
  const S = base({
    "2026-09": { r: { a: { b: "3000", m: "60" }, b: { b: "1000", m: "50" }, c: { b: "0", m: "40" } }, s: {} },
    "2026-10": { r: { a: { e: "500" } }, s: {} },
    "2026-11": { r: { a: { b: "100", m: "1" } }, s: {} },
  });
  const { fundInfo } = load(S, ["2026-09", "2026-10", "2026-11"]);
  close(fundInfo("2026-11").open, fundInfo("2026-10").close);
});

test("ফান্ডের জের: একদম ফাঁকা মাস (কিছু লেখা নেই) জেরে কিছু যোগ করে না", () => {
  const S = base({
    "2026-09": { r: { a: { b: "3000", m: "60" }, b: { b: "1000", m: "50" }, c: { b: "0", m: "40" } }, s: {} },
    "2026-11": { r: { a: { b: "100", m: "1" } }, s: {} },
  });
  const { fundInfo } = load(S, ["2026-09", "2026-10", "2026-11"]);
  close(fundInfo("2026-11").open, fundInfo("2026-09").close);
});

test("মিল লক: সদস্য পার হওয়া দিনের মিল বদলাতে পারেন না; আজ/আগামী দিনের নিয়ম আগের মতো", () => {
  const { mlLocked } = load(base({}), []);
  const at = (d, h) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8), h - 6); // ঢাকার সময়
  assert.equal(mlLocked("2026-11-10", at("2026-11-12", 12)), true, "দুই দিন আগের দিন");
  assert.equal(mlLocked("2026-11-11", at("2026-11-12", 12)), true, "গতকাল");
  assert.equal(mlLocked("2026-11-12", at("2026-11-12", 12)), false, "আজ দুপুরে আজকের দিন");
  assert.equal(mlLocked("2026-11-13", at("2026-11-12", 12)), false, "আজ দুপুরে কালকের দিন");
  assert.equal(mlLocked("2026-11-13", at("2026-11-12", 23)), true, "রাত ১১টায় কালকের দিন");
  assert.equal(mlLocked("2026-11-14", at("2026-11-12", 23)), false, "রাত ১১টায় পরশুর দিন");
  assert.equal(mlLocked("2026-11-12", at("2026-11-12", 3)), true, "ভোর ৩টায় আজকের দিন");
});

test("টাকার ঘর পড়া: বাংলা সংখ্যা, কমা, যোগ চিহ্ন, /=", () => {
  const { p } = load(base({}), []);
  assert.equal(p("১২০+২৫০+৮০"), 450);
  assert.equal(p("1,500"), 1500);
  assert.equal(p("৫০০/="), 500);
  assert.equal(p(""), 0);
});
