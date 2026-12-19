#!/usr/bin/env node
// Orbit yardımcı ajan istemcisi. Bağımlılık yok (Node 18+).
// Kullanım:
//   node orbit.mjs models [filtre]
//   node orbit.mjs ask [--model M] [--system S] [--file yol]... [--max N] [--json] "istem"   (istem yoksa stdin)
//   node orbit.mjs fan --models a,b,c [--file yol]... "istem"     (aynı istemi paralel sorar)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

function loadEnv() {
  const files = [process.env.ORBIT_ENV_FILE, path.join(os.homedir(), ".config", "orbit-ajan", "env"), path.join(os.homedir(), ".sorvia", "orbit.env")].filter(Boolean);
  for (const f of files) {
    if (!fs.existsSync(f)) continue;
    for (const line of fs.readFileSync(f, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}
loadEnv();
const BASE = (process.env.ORBIT_BASE || "https://orbit.sorvia.net/v1").replace(/\/$/, "");
const KEY = process.env.ORBIT_API_KEY;
const DEFAULT = process.env.ORBIT_MODEL || "";
const FALLBACK = (process.env.ORBIT_FALLBACK || "").split(",").filter(Boolean);
const LOCAL_CMDS = new Set(["codex", "local"]);
if (!KEY && !LOCAL_CMDS.has(process.argv[2])) { console.error("ORBIT_API_KEY yok. ~/.config/orbit-ajan/env dosyasına ORBIT_API_KEY=orb_... yazın."); process.exit(2); }

async function api(p, body, timeoutMs = 180000) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(BASE + p, { method: body ? "POST" : "GET", signal: ac.signal, headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const text = await r.text(); let d; try { d = JSON.parse(text); } catch { d = { error: { message: text.slice(0, 300) } }; }
    if (!r.ok || d.error) throw new Error(`${r.status} ${d.error?.message || "hata"}`);
    return d;
  } finally { clearTimeout(t); }
}

const args = process.argv.slice(2); const cmd = args.shift();
const opt = { files: [] }; const rest = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--model") opt.model = args[++i];
  else if (a === "--models") opt.models = args[++i].split(",");
  else if (a === "--system") opt.system = args[++i];
  else if (a === "--file") opt.files.push(args[++i]);
  else if (a === "--max") opt.max = Number(args[++i]);
  else if (a === "--json") opt.json = true;
  else if (a === "--dir") opt.dir = args[++i];
  else if (a === "--write") opt.write = true;
  else rest.push(a);
}
async function prompt() {
  let p = rest.join(" ");
  if (!p && !process.stdin.isTTY) p = fs.readFileSync(0, "utf8");
  for (const f of opt.files) p += `\n\n--- ${f} ---\n` + fs.readFileSync(f, "utf8");
  if (!p.trim()) { console.error("istem boş"); process.exit(2); }
  return p;
}
async function chat(model, p) {
  const messages = [...(opt.system ? [{ role: "system", content: opt.system }] : []), { role: "user", content: p }];
  const d = await api("/chat/completions", { model, messages, ...(opt.max ? { max_tokens: opt.max } : {}) });
  return { model, text: d.choices?.[0]?.message?.content ?? "", usage: d.usage };
}

if (cmd === "models") {
  const d = await api("/models");
  const f = (rest[0] || "").toLowerCase();
  for (const m of d.data || []) if (!f || m.id.toLowerCase().includes(f)) console.log(m.id);
} else if (cmd === "ask") {
  const p = await prompt();
  const chain = [opt.model || DEFAULT, ...FALLBACK].filter(Boolean);
  if (!chain.length) { console.error("--model verin ya da ORBIT_MODEL ayarlayın (node orbit.mjs models)."); process.exit(2); }
  let last;
  for (const m of chain) {
    try { const r = await chat(m, p); console.log(opt.json ? JSON.stringify(r) : r.text); process.exitCode = 0; last = null; break; }
    catch (e) { last = e; console.error(`[${m}] ${e.message}`); }
  }
  if (last) process.exitCode = 1;
} else if (cmd === "fan") {
  const p = await prompt();
  if (!opt.models?.length) { console.error("--models a,b,c verin"); process.exit(2); }
  const res = await Promise.allSettled(opt.models.map((m) => chat(m, p)));
  res.forEach((r, i) => {
    console.log(`\n===== ${opt.models[i]} =====`);
    console.log(r.status === "fulfilled" ? r.value.text : `HATA: ${r.reason.message}`);
  });
} else if (cmd === "codex") {
  // Yerel Codex CLI (ChatGPT aboneliği) alt ajan: varsayılan salt okunur, --write ile dosya yazabilir.
  const { spawnSync } = await import("node:child_process");
  const p = await prompt();
  const out = path.join(os.tmpdir(), `codex-son-${process.pid}.txt`);
  const a = ["exec", "--skip-git-repo-check", "-s", opt.write ? "workspace-write" : "read-only", "-o", out];
  const q = (v) => (process.platform === "win32" ? `"${v}"` : v);
  if (opt.dir) a.push("-C", q(opt.dir));
  if (opt.model) a.push("-m", q(opt.model));
  a.push("-");
  process.removeAllListeners("warning");
  const r = spawnSync(process.env.CODEX_BIN || "codex", a, { input: p, encoding: "utf8", shell: process.platform === "win32", maxBuffer: 64 << 20, timeout: Number(process.env.CODEX_TIMEOUT_MS || 1800000) });
  if (fs.existsSync(out)) { console.log(fs.readFileSync(out, "utf8").trim()); fs.rmSync(out); }
  else { console.error((r.stderr || r.stdout || String(r.error || "")).split("\n").slice(-15).join("\n")); process.exitCode = 1; }
} else if (cmd === "local") {
  // Yerel Ollama modeli (ücretsiz, çevrimdışı)
  const p = await prompt();
  const base = process.env.OLLAMA_URL || "http://127.0.0.1:11434";
  const r = await fetch(base + "/api/chat", { method: "POST", body: JSON.stringify({ model: opt.model || process.env.OLLAMA_MODEL || "qwen2.5:7b-instruct", stream: false, messages: [...(opt.system ? [{ role: "system", content: opt.system }] : []), { role: "user", content: p }] }) });
  const d = await r.json(); if (!r.ok) { console.error(d.error || r.status); process.exitCode = 1; } else console.log(d.message?.content ?? "");
} else {
  console.log("komutlar: models | ask | fan | codex [--dir D] [--write] | local [--model M]");
}
