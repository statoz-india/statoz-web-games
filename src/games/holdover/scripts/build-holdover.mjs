// node src/games/holdover/scripts/build-holdover.mjs
//   →  public/games/holdover/index.html
//   +  public/games/holdover/game-runtime/**   (shared engine, loaded by the bundle's import map)
//
// Like Longbow, this bundle is not self-contained: its module imports
// "@statoz/game-engine", which an inline import map resolves to /games/holdover/game-runtime/.
// Those files must be served next to the game, so the build copies both.
//
// XP is hidden: the game still earns XP and ranks up the same way (levels unlock gear), but no
// XP number or "XP" wording is shown. Ranks, levels and progress bars stay. Each patch must
// match once, so a new release that moves any of them fails the build instead of showing XP.
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const root = path.join(process.cwd(), "src/games/holdover/bundle");
// Manifest URLs are served paths; the files sit under bundle/game-runtime/.
const SERVED_PREFIX = "/games/holdover/";
const source = await fs.readFile(path.join(root, "index.html"), "utf8");
const HIDE_XP = [
  // Mission card: "Reward · 500 XP first clear" (an empty span keeps "Suggested" on the right).
  ['(0,we.jsxs)("span",{className:"label",children:["Reward \\xB7 ",o.xp.toLocaleString()," XP first clear"]})', '(0,we.jsx)("span",{})'],
  // Profile: XP left to the next level, and total XP.
  ['n.maxed?"Maximum rank":`${(n.xpForNext-n.xpIntoLevel).toLocaleString()} XP to level ${n.level+1}`', 'n.maxed?"Maximum rank":""'],
  ['(0,At.jsxs)("span",{children:[t.xp.toLocaleString()," XP"]})', '(0,At.jsx)("span",{})'],
  // Rank ladder: its header note, and each rank's total XP.
  ['(0,At.jsx)("span",{className:"label",children:"XP from missions and duels"})', '(0,At.jsx)("span",{})'],
  ['["LVL ",d," \\xB7 ",Jd(d).toLocaleString()," XP"]', '["LVL ",d]'],
  // Duel difficulty: "XP ×1.75".
  ['," ",o.description," XP \\xD7",o.xpMultiplier.toFixed(2)]', '," ",o.description]'],
  // Results: "Experience +1,234 XP", and the XP into the level.
  ['(0,le.jsxs)("div",{children:[(0,le.jsx)("div",{className:"label",children:"Experience"}),(0,le.jsxs)("div",{className:"display text-[44px] text-[var(--accent-hi)]",children:["+",n.toLocaleString()," XP"]})]})', '(0,le.jsx)("div",{})'],
  ['s.maxed?"MAX":`${s.xpIntoLevel.toLocaleString()} / ${s.xpForNext.toLocaleString()}`', 's.maxed?"MAX":""'],
  // Settings: the Ballistic assist hint.
  ['hint:"Red dot shows predicted impact. +20% XP when off"', 'hint:"Red dot shows predicted impact."'],
];
let html = source;
for (const [from, to] of HIDE_XP) {
  const found = html.split(from).length - 1;
  if (found !== 1) throw new Error(`Expected ${from} once in the bundle, found it ${found} times.`);
  html = html.replace(from, to);
}

/** The bundle lists the runtime files it needs, with hashes. Check them before shipping. */
function dependencies(source) {
  const marker = '<script type="application/json" id="statoz-engine-dependencies">';
  const start = source.indexOf(marker);
  if (start < 0) throw new Error("The bundle has no engine-dependency manifest.");
  const from = start + marker.length;
  return JSON.parse(source.slice(from, source.indexOf("</script>", from)));
}

const { files } = dependencies(html);
for (const file of files) {
  if (!file.url.startsWith(SERVED_PREFIX)) throw new Error(`${file.url} is not under ${SERVED_PREFIX}.`);
  const buffer = await fs.readFile(path.join(root, file.url.slice(SERVED_PREFIX.length)));
  const hash = crypto.createHash("sha256").update(buffer).digest("hex");
  if (hash !== file.hash || buffer.length !== file.bytes) {
    throw new Error(`${file.url} does not match the bundle's manifest.`);
  }
}

await fs.mkdir("public/games/holdover", { recursive: true });
await fs.writeFile("public/games/holdover/index.html", html);
await fs.rm("public/games/holdover/game-runtime", { recursive: true, force: true });
await fs.cp(path.join(root, "game-runtime"), "public/games/holdover/game-runtime", { recursive: true });

console.log(`holdover: ${(Buffer.byteLength(html) / 1048576).toFixed(1)} MiB`);
console.log(`holdover: ${files.length} runtime files verified and copied`);
