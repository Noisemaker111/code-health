// Built from public-leak.ts by public-leak-ci.ts; regenerate it there, don't edit here.
// @bun

// ../../../Projects/tokens-and-context/tools/public-leak.ts
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import os from "os";
import path from "path";
var r = (id, kind, re) => ({ id, kind, re });
var NOT_USER = "(?!(?:Public|Default|USERNAME|username|user|User|you|your|me|runner|runneradmin|ubuntu|node|vscode|root|<|%|\\$|\\{|\\*)(?![\\w.-]))";
var GENERIC_RULES = [
  r("tailscale-host", "machine", /\b[a-z0-9-]+\.ts\.net\b/i),
  r("tailscale-ip", "machine", /\b100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}\b/),
  r("home-path-win", "machine", new RegExp(`\\b[A-Za-z]:(?:\\\\{1,2}|/)Users(?:\\\\{1,2}|/)${NOT_USER}[A-Za-z0-9._-]+`)),
  r("home-path-posix", "machine", new RegExp(`(?:^|[\\s"'\`(=:])/(?:home|Users)/${NOT_USER}[a-z_][a-z0-9_.-]*`)),
  r("ovh-host", "machine", /\bns\d{4,}\.ip-\d+-\d+-\d+\.(?:eu|net|us)\b/i),
  r("vps-host-id", "machine", /\bvmi\d{6,}\b/i),
  r("fleet-worker-id", "machine", /\bdev-box-[a-f0-9]{6}\b/i),
  r("secret-private-key", "secret", /-----BEGIN [A-Z ]*PRIVATE KEY-----/),
  r("secret-github-token", "secret", /\b(?:ghp|gho|ghs|ghu|ghr|github_pat)_[A-Za-z0-9_]{20,}/),
  r("secret-llm-key", "secret", /\bsk-(?:proj-|ant-(?:api|admin)\d*-|or-v1-)?[A-Za-z0-9_-]{32,}/),
  r("secret-aws-key", "secret", /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/),
  r("secret-google-key", "secret", /\bAIza[\w-]{35}\b/),
  r("secret-google-oauth", "secret", /\bGOCSPX-[\w-]{28}\b/),
  r("secret-slack", "secret", /\bxox[baprs]-[\w-]{18,}/),
  r("secret-stripe", "secret", /\b[rs]k_live_[0-9a-zA-Z]{20,}/),
  r("secret-npm", "secret", /\bnpm_[A-Za-z0-9]{36}\b/),
  r("secret-huggingface", "secret", /\bhf_[A-Za-z]{34}\b/),
  r("secret-telegram-bot", "secret", /\b\d{8,10}:AA[\w-]{33}\b/),
  r("secret-jwt", "secret", /\beyJhbG[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{20,}/),
  r("secret-webhook", "secret", /\b(?:discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]{20,}|hooks\.slack\.com\/services\/T\w+\/B\w+\/\w{16,})/),
  r("secret-hex-assignment", "secret", /(?:TOKEN|SECRET|API_KEY|APIKEY|PASSWORD)["']?\s*[:=]\s*["'][A-Za-z0-9_\-+/]{32,}["']/i),
  r("secret-credential-url", "secret", /\b[a-z][a-z0-9+.-]*:\/\/[^/\s:@'"]+:[^/\s@'"$<{]{6,}@(?!example\.com\b)[\w.-]+/i)
];
function localRulesPaths() {
  if (process.env.PUBLIC_LEAK_RULES)
    return process.env.PUBLIC_LEAK_RULES.split(path.delimiter);
  return [path.join(os.homedir(), ".compute-fleet", "privacy-rules.json"), path.join(os.homedir(), ".config", "public-leak", "rules.json")];
}
function parseLocalRules(json) {
  const { rules } = JSON.parse(json);
  return rules.map(({ id, source, flags, kind }) => ({
    id,
    kind: kind ?? "machine",
    re: new RegExp(source, (flags ?? "").replace("g", ""))
  }));
}
function loadRules() {
  const texts = process.env.PRIVACY_RULES?.trim() ? [process.env.PRIVACY_RULES] : localRulesPaths().filter((f) => existsSync(f)).map((f) => readFileSync(f, "utf8"));
  const local = [];
  for (const t of texts) {
    try {
      local.push(...parseLocalRules(t));
    } catch (err) {
      console.error(`public-leak: local rules unreadable (${err.message}); skipped`);
    }
  }
  return [...GENERIC_RULES, ...local];
}
var ALLOW = "public-leak: ok";
function scanLine(line, rules) {
  if (line.includes(ALLOW) || line.length > 20000)
    return [];
  return rules.filter((x) => x.re.test(line));
}
function scanText(file, text, rules) {
  const out = [];
  for (const x of scanLine(file, rules))
    out.push({ id: x.id, kind: x.kind, file, line: 0 });
  text.split(/\r?\n/).forEach((l, i) => {
    for (const x of scanLine(l, rules))
      out.push({ id: x.id, kind: x.kind, file, line: i + 1 });
  });
  return out;
}
function newFindings(file, before, after, rules) {
  const had = new Map;
  for (const l of (before ?? "").split(/\r?\n/))
    had.set(l.trim(), (had.get(l.trim()) ?? 0) + 1);
  const out = before === null ? scanLine(file, rules).map((x) => ({ id: x.id, kind: x.kind, file, line: 0 })) : [];
  after.split(/\r?\n/).forEach((l, i) => {
    const left = had.get(l.trim()) ?? 0;
    if (left > 0)
      return void had.set(l.trim(), left - 1);
    for (const x of scanLine(l, rules))
      out.push({ id: x.id, kind: x.kind, file, line: i + 1 });
  });
  return out;
}
var blocking = (f) => f.kind !== "personal";
var describe = (f) => `  ${f.file}${f.line ? ":" + f.line : ""} ${f.kind} [${f.id}]`;
var EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";
function git(cwd, args, input) {
  const r = Bun.spawnSync(["git", ...args], { windowsHide: true, cwd, stdin: input === undefined ? "ignore" : Buffer.from(input), stdout: "pipe", stderr: "pipe", maxBuffer: 1 << 30 });
  return { ok: r.exitCode === 0, out: r.stdout.toString(), raw: r.stdout };
}
var ALLOW_FILE = ".public-leak.json";
var globRe = (g) => new RegExp("^" + g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*\/?/g, "\x00").replace(/\*/g, "[^/]*").replace(/\0/g, ".*") + "$");
function allowed(f, allow) {
  return f.kind === "machine" && allow.some((a) => a.rule === f.id && a.why?.trim() && a.paths.some((g) => globRe(g).test(f.file)));
}
function readAllow(top, tip) {
  const r = git(top, ["show", `${tip}:${ALLOW_FILE}`]);
  if (!r.ok)
    return [];
  try {
    return JSON.parse(r.out).allow ?? [];
  } catch {
    return [];
  }
}
function leakFindings(top, base, tip, pairs, rules) {
  const allow = readAllow(top, tip);
  const out = pairs.flatMap((p) => newFindings(p.rel, p.before, p.after, rules)).filter((f) => !allowed(f, allow));
  const log = git(top, ["log", "--format=%h%x1f%B%x1e", ...base === EMPTY_TREE ? ["-1", tip] : [`${base}..${tip}`]]);
  for (const rec of log.ok ? log.out.split("\x1E") : []) {
    const [sha, msg] = rec.trim().split("\x1F");
    if (!msg)
      continue;
    msg.split(/\r?\n/).forEach((l, i) => {
      for (const x of scanLine(l, rules))
        out.push({ id: x.id, kind: x.kind, file: `commit ${sha} message`, line: i + 1 });
    });
  }
  return out.filter(blocking);
}
function rangeFindings(top, base, tip, rules = loadRules()) {
  if (!base || /^0+$/.test(base) || !git(top, ["cat-file", "-e", `${base}^{commit}`]).ok)
    base = EMPTY_TREE;
  const z = git(top, ["diff", "--name-status", "-z", "--no-renames", "--no-ext-diff", base, tip]).out.split("\x00").filter(Boolean);
  const changed = [];
  for (let i = 0;i + 1 < z.length; i += 2)
    if (z[i] !== "D")
      changed.push({ status: z[i], path: z[i + 1] });
  const specs = changed.flatMap((c) => [`${tip}:${c.path}`, ...c.status === "A" ? [] : [`${base}:${c.path}`]]);
  const blobs = new Map;
  const buf = specs.length ? git(top, ["cat-file", "--batch"], specs.join(`
`) + `
`).raw : Buffer.alloc(0);
  let off = 0;
  for (const spec of specs) {
    const nl = buf.indexOf(10, off);
    if (nl < 0)
      break;
    const m = /^\S+ (\w+) (\d+)$/.exec(buf.toString("utf8", off, nl));
    off = nl + 1;
    if (!m)
      continue;
    const body = buf.subarray(off, off + Number(m[2]));
    off += Number(m[2]) + 1;
    blobs.set(spec, m[1] === "blob" && !body.includes(0) ? body.toString("utf8") : null);
  }
  const pairs = [];
  for (const c of changed) {
    const after = blobs.get(`${tip}:${c.path}`);
    if (after != null)
      pairs.push({ rel: c.path, before: blobs.get(`${base}:${c.path}`) ?? null, after });
  }
  return leakFindings(top, base, tip, pairs, rules);
}
function githubSlug(url) {
  const m = /github\.com[:/]+([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(url.trim());
  return m ? `${m[1]}/${m[2]}`.toLowerCase() : null;
}
var CACHE = path.join(os.homedir(), ".cache", "public-leak-visibility.json");
function visibility(slug, now = Date.now()) {
  let cache = {};
  try {
    cache = JSON.parse(readFileSync(CACHE, "utf8"));
  } catch {}
  const hit = cache[slug];
  if (hit && now - hit.at < 6 * 3600000)
    return hit.v;
  const r = Bun.spawnSync(["gh", "api", `repos/${slug}`, "--jq", ".visibility"], { windowsHide: true, stdout: "pipe", stderr: "pipe", timeout: 8000 });
  const v = r.exitCode === 0 ? r.stdout.toString().trim().toUpperCase() : "";
  if (!v)
    return hit?.v ?? null;
  cache[slug] = { v, at: now };
  try {
    mkdirSync(path.dirname(CACHE), { recursive: true });
    writeFileSync(CACHE, JSON.stringify(cache));
  } catch {}
  return v;
}
function pushIsPublic(top, remote) {
  if (process.env.PUBLIC_LEAK_FORCE === "1")
    return true;
  if (!remote)
    return false;
  const g = Bun.spawnSync(["git", "remote", "get-url", "--push", remote], { windowsHide: true, cwd: top, stdout: "pipe", stderr: "pipe" });
  const url = g.exitCode === 0 ? g.stdout.toString().trim() : remote;
  if (/^(?:[A-Za-z]:)?[\\/.]|^file:/.test(url) && !/github\.com/i.test(url))
    return false;
  const slug = githubSlug(url);
  if (!slug)
    return false;
  const v = visibility(slug);
  return v !== "PRIVATE" && v !== "INTERNAL";
}
var AUTHORS = localRulesPaths().filter((f) => existsSync(f)).flatMap((f) => JSON.parse(readFileSync(f, "utf8")).authors ?? []);
function sh(cwd, args, opts = {}) {
  const r = Bun.spawnSync(["git", ...args], { windowsHide: true, cwd, stdout: "pipe", stderr: "pipe", maxBuffer: opts.max ?? 4 << 30 });
  if (r.exitCode !== 0)
    throw new Error(`git ${args.slice(0, 3).join(" ")}: ${r.stderr.toString().slice(0, 300)}`);
  return r.stdout.toString();
}
var redact = (line, rules) => {
  let s = line.trim().slice(0, 240);
  for (const x of rules)
    if (x.kind === "secret")
      s = s.replace(new RegExp(x.re.source, x.re.flags.replace("g", "") + "g"), (m) => m.slice(0, 6) + "\u2026");
  return s;
};
function auditRepo(dir, rules, authorRe) {
  const history = [];
  const only = authorRe ? ["--regexp-ignore-case", ...AUTHORS.map((a) => `--author=${a}`)] : [];
  const log = Bun.spawnSync(["git", "log", "--all", ...only, "-p", "--no-color", "--no-ext-diff", "-U0", "--format=%x1eC %H %aI %an <%ae>%n%B%x1f"], { windowsHide: true, cwd: dir, stdout: "pipe", stderr: "pipe", maxBuffer: 16 << 30 }).stdout.toString();
  for (const rec of log.split("\x1E")) {
    if (!rec.startsWith("C "))
      continue;
    const nl = rec.indexOf(`
`);
    const [, sha, date, ...who] = rec.slice(0, nl).split(" ");
    const author = who.join(" ");
    if (authorRe && !authorRe.test(author))
      continue;
    const sep = rec.indexOf("\x1F");
    const msg = rec.slice(nl + 1, sep);
    for (const l of msg.split(`
`))
      for (const x of scanLine(l, rules))
        history.push({ id: x.id, kind: x.kind, file: "(commit message)", commit: sha, date, author, text: redact(l, rules) });
    let file = "";
    for (const l of rec.slice(sep + 1).split(`
`)) {
      if (l.startsWith("+++ ")) {
        file = l.slice(4).replace(/^b\//, "");
        for (const x of scanLine(file, rules))
          history.push({ id: x.id, kind: x.kind, file, commit: sha, date, author, text: "(file name)" });
      } else if (l.startsWith("+") && file)
        for (const x of scanLine(l.slice(1), rules))
          history.push({ id: x.id, kind: x.kind, file, commit: sha, date, author, text: redact(l.slice(1), rules) });
    }
  }
  const current = [];
  const ownLines = authorRe ? new Set(history.map((h) => h.file + "\x00" + h.text)) : null;
  const files = sh(dir, ["ls-tree", "-r", "-z", "--name-only", "HEAD"]).split("\x00").filter(Boolean);
  const batch = Bun.spawnSync(["git", "cat-file", "--batch"], { windowsHide: true, cwd: dir, stdin: Buffer.from(files.map((f) => `HEAD:${f}`).join(`
`) + `
`), stdout: "pipe", maxBuffer: 16 << 30 }).stdout;
  let off = 0;
  for (const f of files) {
    const nl = batch.indexOf(10, off);
    const m = /^\S+ (\w+) (\d+)$/.exec(batch.toString("utf8", off, nl));
    off = nl + 1;
    if (!m)
      continue;
    const size = Number(m[2]);
    const body = batch.subarray(off, off + size);
    off += size + 1;
    if (m[1] !== "blob" || body.includes(0) || size > 8 << 20)
      continue;
    const lines = body.toString("utf8").split(/\r?\n/);
    for (const fd of scanText(f, "", rules).concat(lines.flatMap((l, i) => scanLine(l, rules).map((x) => ({ id: x.id, kind: x.kind, file: f, line: i + 1 }))))) {
      const text = fd.line ? redact(lines[fd.line - 1], rules) : "(file name)";
      if (ownLines && !ownLines.has(f + "\x00" + text))
        continue;
      current.push({ ...fd, text });
    }
  }
  return { history, current };
}
function audit(args) {
  const opt = (k, d = "") => args.includes(k) ? args[args.indexOf(k) + 1] : d;
  const out = path.resolve(opt("--out", "out"));
  const work = path.resolve(opt("--work", "work"));
  const gitleaks = opt("--gitleaks");
  mkdirSync(out, { recursive: true });
  mkdirSync(work, { recursive: true });
  const rules = loadRules();
  if (!AUTHORS.length)
    throw new Error(`audit needs "authors" in a local rules file to tell a fork's own commits from upstream's`);
  const authorRe = new RegExp(AUTHORS.join("|"), "i");
  for (const row of readFileSync(opt("--repos"), "utf8").split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const [slug, flag] = row.split(/\s+/);
    const name = slug.split("/")[1];
    const dir = path.join(work, name + ".git");
    const t0 = Date.now();
    try {
      if (!existsSync(dir))
        sh(work, ["clone", "--mirror", "--quiet", `https://github.com/${slug}.git`, dir]);
      const res = { repo: slug, fork: flag === "fork", ...auditRepo(dir, rules, flag === "fork" ? authorRe : null) };
      res.firstCommit = sh(dir, ["log", "--all", "--reverse", "--format=%aI"]).split(`
`)[0];
      if (gitleaks) {
        const rep = path.join(out, name + ".gitleaks.json");
        const logOpts = ["--all", ...flag === "fork" ? AUTHORS.map((a) => `--author=${a}`) : []].join(" ");
        Bun.spawnSync([gitleaks, "git", dir, `--log-opts=${logOpts}`, "--report-format", "json", "--report-path", rep, "--no-banner", "--exit-code", "0", "--log-level", "error"], { windowsHide: true, stdout: "pipe", stderr: "pipe" });
        try {
          const leaks = JSON.parse(readFileSync(rep, "utf8"));
          res.gitleaks = leaks.filter((l) => flag !== "fork" || authorRe.test(`${l.Author} <${l.Email}>`)).map((l) => ({ rule: l.RuleID, file: l.File, line: l.StartLine, commit: l.Commit, date: l.Date, author: l.Author, secret: l.Secret, entropy: l.Entropy }));
        } catch {
          res.gitleaks = null;
        }
      }
      res.seconds = Math.round((Date.now() - t0) / 1000);
      writeFileSync(path.join(out, name + ".json"), JSON.stringify(res, null, 1));
      console.log(`${slug}: ${res.history.length} history hits, ${res.current.length} current, gitleaks ${res.gitleaks?.length ?? "-"} (${res.seconds}s)`);
    } catch (err) {
      writeFileSync(path.join(out, name + ".json"), JSON.stringify({ repo: slug, error: String(err.message) }));
      console.log(`${slug}: ERROR ${err.message}`);
    }
  }
}
if (import.meta.main) {
  const [cmd, ...rest] = process.argv.slice(2);
  const rules = loadRules();
  if (cmd === "scan") {
    const fs = rest.flatMap((f) => scanText(f, readFileSync(f, "utf8"), rules));
    for (const f of fs)
      console.log(describe(f));
    process.exit(fs.some(blocking) ? 1 : 0);
  } else if (cmd === "range") {
    const repo = rest.includes("--repo") ? rest[rest.indexOf("--repo") + 1] : process.cwd();
    const fs = rangeFindings(repo, rest[0], rest[1], rules);
    for (const f of fs)
      console.log(describe(f));
    if (fs.length)
      console.log("Machine details or secrets in a public repo. Move the value into untracked config or an env var, write a placeholder in docs, rotate any secret; a deliberate placeholder line can carry `public-leak: ok`.");
    else
      console.log(`public-leak: clean (${rules.length} rules)`);
    process.exit(fs.some(blocking) ? 1 : 0);
  } else if (cmd === "audit")
    audit(rest);
  else {
    console.error("usage: bun tools/public-leak.ts scan <file...> | range <base> <tip> [--repo <dir>] | audit --repos <file> --out <dir> [--work <dir>] [--gitleaks <bin>]");
    process.exit(2);
  }
}
export {
  ALLOW_FILE,
  EMPTY_TREE,
  GENERIC_RULES,
  allowed,
  auditRepo,
  blocking,
  describe,
  githubSlug,
  leakFindings,
  loadRules,
  localRulesPaths,
  newFindings,
  parseLocalRules,
  pushIsPublic,
  rangeFindings,
  readAllow,
  scanLine,
  scanText,
  visibility
};
