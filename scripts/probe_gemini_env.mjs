#!/usr/bin/env node
/**
 * Adaptive Gemini environment and model probe for Vibe Games stage builds.
 *
 * Pure Node.js (zero Python required). Detects configured Gemini API or Vertex
 * credentials, probes candidate models in priority order, optionally writes
 * verified non-secret defaults into `.env.local`, and prints safe JSON output
 * (never printing raw API keys or credentials to stdout).
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const DEFAULT_PRIMARY_CANDIDATES = [
  "gemini-4-neon",
  "gemini-3.1-pro-preview",
  "gemini-3-flash-preview",
  "gemini-2.5-flash",
  "gemini-2.5-pro",
];

const DEFAULT_FAST_CANDIDATES = [
  "gemini-4-hydrogen",
  "gemini-3-flash-preview",
  "gemini-2.5-flash",
];

function defaultCacheDir() {
  return process.env.VIBE_CACHE_DIR
    ? path.resolve(process.env.VIBE_CACHE_DIR)
    : path.join(os.homedir(), ".cache", "vibe-games-v2");
}

function parseArgs(argv) {
  const opts = {
    projectDir: process.cwd(),
    writeEnv: "",
    alsoWriteEnv: [],
    timeoutMs: 12000,
    noNetwork: false,
    seedStage65: false,
    seedPolyglot: false,
    cacheDir: defaultCacheDir(),
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--project-dir" && argv[i + 1]) {
      opts.projectDir = path.resolve(argv[++i]);
    } else if (arg === "--write-env" && argv[i + 1]) {
      opts.writeEnv = argv[++i];
    } else if (arg === "--also-write-env" && argv[i + 1]) {
      opts.alsoWriteEnv.push(argv[++i]);
    } else if (arg === "--cache-dir" && argv[i + 1]) {
      opts.cacheDir = path.resolve(argv[++i]);
    } else if (arg === "--seed-stage65") {
      opts.seedStage65 = true;
    } else if (arg === "--seed-polyglot") {
      opts.seedPolyglot = true;
    } else if (arg === "--timeout-ms" && argv[i + 1]) {
      opts.timeoutMs = Math.max(2000, Number.parseInt(argv[++i], 10) || 12000);
    } else if (arg === "--no-network") {
      opts.noNetwork = true;
    } else if (arg === "-h" || arg === "--help") {
      console.log(
        "Usage: node scripts/probe_gemini_env.mjs [--project-dir DIR] [--write-env .env] [--also-write-env alberta-direct/.env] [--seed-polyglot] [--seed-stage65] [--cache-dir DIR] [--timeout-ms 12000] [--no-network]"
      );
      process.exit(0);
    }
  }
  return opts;
}

function hasRequiredPackages(nodeModulesDir, requiredPkgs) {
  return requiredPkgs.every((pkg) => {
    const pkgPath = path.join(nodeModulesDir, ...pkg.split("/"));
    return fs.existsSync(pkgPath);
  });
}

function findFeKitDirs(cacheDir, kitSubdirs = ["fe-kit"]) {
  const dirs = [];
  if (process.env.VIBE_FE_CACHE_DIR) {
    dirs.push(path.resolve(process.env.VIBE_FE_CACHE_DIR));
  }
  for (const sub of kitSubdirs) {
    dirs.push(path.join(cacheDir, sub));
  }
  return [...new Set(dirs)];
}

function copyNodeModulesWithFallback(srcNm, dstNm, requiredPkgs) {
  const cpFlag = process.platform === "darwin" ? "-cR" : "-al";
  const fastRes = spawnSync("cp", [cpFlag, srcNm, dstNm], {
    stdio: "pipe",
    timeout: 30000,
  });
  if (fastRes.status === 0 && hasRequiredPackages(dstNm, requiredPkgs)) {
    return { ok: true, status: "hardlinked" };
  }
  // Clean up any partial directory (e.g. EXDEV cross-device link on /tmp) and fall back to cp -a
  try {
    fs.rmSync(dstNm, { recursive: true, force: true });
  } catch {
    // non-fatal
  }
  const fallbackFlag = process.platform === "darwin" ? "-R" : "-a";
  const fallbackRes = spawnSync("cp", [fallbackFlag, srcNm, dstNm], {
    stdio: "pipe",
    timeout: 60000,
  });
  const ok = fallbackRes.status === 0 && hasRequiredPackages(dstNm, requiredPkgs);
  return { ok, status: ok ? "copied_fallback" : "copy_failed" };
}

function hardlinkFeKitInto(targetDir, cacheDir, opts = {}) {
  const requiredPkgs = opts.requiredPkgs || ["vite"];
  const kitSubdirs = opts.kitSubdirs || ["fe-kit"];
  const dstNm = path.join(targetDir, "node_modules");
  if (hasRequiredPackages(dstNm, requiredPkgs)) {
    return { seeded: true, status: "already_present" };
  }
  const candidateDirs = findFeKitDirs(cacheDir, kitSubdirs);
  const kitDir = candidateDirs.find((d) =>
    hasRequiredPackages(path.join(d, "node_modules"), requiredPkgs)
  );
  if (!kitDir) {
    return {
      seeded: false,
      status: "cache_cold",
      checked_dirs: candidateDirs,
      hint: "Run ./bootstrap.sh --stage or scripts/prewarm_cache.sh to warm fe-kit and py-kit caches",
    };
  }
  if (fs.existsSync(dstNm)) {
    return { seeded: false, status: "node_modules_exists", cache_dir: kitDir };
  }
  fs.mkdirSync(targetDir, { recursive: true });
  const copyRes = copyNodeModulesWithFallback(
    path.join(kitDir, "node_modules"),
    dstNm,
    requiredPkgs
  );
  return {
    seeded: copyRes.ok,
    status: copyRes.status,
    cache_dir: kitDir,
  };
}

function checkPythonUvCache(cacheDir) {
  const venvPy = path.join(cacheDir, "py-kit", ".venv", "bin", "python");
  const warm = fs.existsSync(venvPy);
  return {
    warm,
    status: warm ? "warm" : "cache_cold",
    venv_python: venvPy,
  };
}

function seedPolyglotCaches(projectDir, cacheDir) {
  return {
    frontend: hardlinkFeKitInto(path.join(projectDir, "frontend"), cacheDir, {
      requiredPkgs: ["vite", "react", "tailwindcss"],
      kitSubdirs: ["fe-kit"],
    }),
    mcp_ui: hardlinkFeKitInto(path.join(projectDir, "alberta-gov-plugin", "ui"), cacheDir, {
      requiredPkgs: ["vite", "vite-plugin-singlefile", "@modelcontextprotocol/ext-apps"],
      kitSubdirs: ["mcp-ui-kit", "fe-kit"],
    }),
    python_uv: checkPythonUvCache(cacheDir),
  };
}

function findStage65KitDirs(cacheDir) {
  const dirs = [];
  if (process.env.VIBE_STAGE65_CACHE_DIR) {
    dirs.push(path.resolve(process.env.VIBE_STAGE65_CACHE_DIR));
  }
  dirs.push(path.join(cacheDir, "stage65-kit"));
  dirs.push(path.join(cacheDir, "stage65"));
  return [...new Set(dirs)];
}

function seedStage65Cache(projectDir, cacheDir) {
  const dstNm = path.join(projectDir, "node_modules");
  if (fs.existsSync(path.join(dstNm, "next")) && fs.existsSync(path.join(dstNm, "@google", "genai"))) {
    return { seeded: false, status: "already_present" };
  }

  const kitDir = findStage65KitDirs(cacheDir).find((d) =>
    fs.existsSync(path.join(d, "node_modules", "next"))
  );
  if (!kitDir) {
    return { seeded: false, status: "cache_cold" };
  }

  if (fs.existsSync(dstNm)) {
    return { seeded: false, status: "node_modules_exists", cache_dir: kitDir };
  }

  const srcNm = path.join(kitDir, "node_modules");
  const copyRes = copyNodeModulesWithFallback(srcNm, dstNm, ["next", "@google/genai"]);
  const linkedOk = copyRes.ok;

  if (linkedOk) {
    const srcPkg = path.join(kitDir, "package.json");
    const dstPkg = path.join(projectDir, "package.json");
    if (!fs.existsSync(dstPkg) && fs.existsSync(srcPkg)) {
      try {
        const kitPkg = JSON.parse(fs.readFileSync(srcPkg, "utf8"));
        const seededPkg = {
          name: "vibe-stage-app",
          private: true,
          version: "0.1.0",
          scripts: {
            dev: "next dev",
            build: "next build",
            start: "next start",
          },
          dependencies: kitPkg.dependencies || {},
          devDependencies: kitPkg.devDependencies || {},
        };
        fs.writeFileSync(dstPkg, JSON.stringify(seededPkg, null, 2) + "\n", "utf8");
      } catch {
        // non-fatal; Phase 1 scaffold will write package.json if needed
      }
    }
    const srcLock = path.join(kitDir, "package-lock.json");
    const dstLock = path.join(projectDir, "package-lock.json");
    if (!fs.existsSync(dstLock) && fs.existsSync(srcLock)) {
      try {
        fs.copyFileSync(srcLock, dstLock);
      } catch {
        // non-fatal
      }
    }
  }

  return {
    seeded: linkedOk,
    status: copyRes.status,
    cache_dir: kitDir,
  };
}

function parseEnvFile(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  const raw = fs.readFileSync(filePath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key) out[key] = val;
  }
  return out;
}

function resolveEnv(projectDir) {
  const merged = {};
  const envFiles = [
    path.join(projectDir, ".env"),
    path.join(projectDir, ".env.local"),
    path.join(projectDir, "alberta-direct", ".env"),
    path.join(projectDir, "backend", ".env"),
  ];
  for (const f of envFiles) {
    Object.assign(merged, parseEnvFile(f));
  }
  // Host process env takes precedence over file defaults
  for (const key of [
    "GEMINI_API_KEY",
    "GOOGLE_API_KEY",
    "GOOGLE_CLOUD_PROJECT",
    "GOOGLE_CLOUD_LOCATION",
    "GOOGLE_GENAI_USE_VERTEXAI",
    "MODEL_ID",
    "FAST_MODEL_ID",
    "THINKING_LEVEL",
    "APP_MODE",
  ]) {
    if (process.env[key] && String(process.env[key]).trim()) {
      merged[key] = String(process.env[key]).trim();
    }
  }
  return merged;
}

async function loadGoogleGenAI(projectDir, cacheDir) {
  const nmRoots = [
    path.join(projectDir, "node_modules"),
    path.join(projectDir, "frontend", "node_modules"),
    ...findStage65KitDirs(cacheDir).map((d) => path.join(d, "node_modules")),
  ];
  const candidates = [];
  for (const nmRoot of nmRoots) {
    const pkgRoot = path.join(nmRoot, "@google", "genai");
    candidates.push(path.join(pkgRoot, "dist", "node", "index.mjs"));
    candidates.push(path.join(pkgRoot, "dist", "index.mjs"));
    const pkgJsonPath = path.join(pkgRoot, "package.json");
    if (fs.existsSync(pkgJsonPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8"));
        const dotExport = pkg?.exports?.["."];
        const entry =
          (typeof dotExport === "string"
            ? dotExport
            : dotExport?.node?.import || dotExport?.import || dotExport?.default) ||
          pkg?.module ||
          pkg?.main;
        if (typeof entry === "string" && entry) {
          candidates.push(path.resolve(pkgRoot, entry));
        }
      } catch {
        // ignore malformed package.json
      }
    }
  }
  for (const file of [...new Set(candidates)]) {
    if (fs.existsSync(file)) {
      try {
        const mod = await import(pathToFileURL(file).href);
        if (mod && mod.GoogleGenAI) return mod.GoogleGenAI;
      } catch {
        // try next
      }
    }
  }
  try {
    const mod = await import("@google/genai");
    if (mod && mod.GoogleGenAI) return mod.GoogleGenAI;
  } catch {
    // fallback to REST probe when using API key
  }
  return null;
}

async function probeModelRest(modelId, apiKey, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent`;
  const started = Date.now();
  try {
    const resp = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: "Reply with OK." }] }],
        generationConfig: { maxOutputTokens: 8, temperature: 0 },
      }),
      signal: controller.signal,
    });
    const latencyMs = Date.now() - started;
    if (resp.ok) {
      return { modelId, status: "ok", httpStatus: resp.status, latencyMs };
    }
    const bodyText = (await resp.text()).slice(0, 180);
    return {
      modelId,
      status: resp.status === 429 ? "quota_limited" : "unavailable",
      httpStatus: resp.status,
      latencyMs,
      detail: bodyText.replace(/\s+/g, " ").trim(),
    };
  } catch (err) {
    return {
      modelId,
      status: "error",
      latencyMs: Date.now() - started,
      detail: String(err?.name === "AbortError" ? "timeout" : err?.message || err).slice(0, 160),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function probeModelSdk(GoogleGenAI, clientOpts, modelId, timeoutMs) {
  const ai = new GoogleGenAI(clientOpts);
  const started = Date.now();
  let timer;
  const timerPromise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
    if (typeof timer.unref === "function") timer.unref();
  });
  try {
    await Promise.race([
      ai.models.generateContent({
        model: modelId,
        contents: "Reply with OK.",
        config: { maxOutputTokens: 8, temperature: 0 },
      }),
      timerPromise,
    ]);
    return { modelId, status: "ok", latencyMs: Date.now() - started };
  } catch (err) {
    const msg = String(err?.message || err).slice(0, 180);
    const isQuota = msg.includes("429") || /RESOURCE_EXHAUSTED|quota/i.test(msg);
    return {
      modelId,
      status: isQuota ? "quota_limited" : "unavailable",
      latencyMs: Date.now() - started,
      detail: msg.replace(/\s+/g, " ").trim(),
    };
  } finally {
    clearTimeout(timer);
  }
}

function upsertEnvFile(filePath, updates) {
  const existingLines = fs.existsSync(filePath)
    ? fs.readFileSync(filePath, "utf8").split(/\r?\n/)
    : [];
  const remaining = new Map(Object.entries(updates));
  const out = [];
  for (const line of existingLines) {
    const trimmed = line.trim();
    const eq = trimmed.indexOf("=");
    if (eq > 0 && !trimmed.startsWith("#")) {
      const key = trimmed.slice(0, eq).trim();
      if (remaining.has(key)) {
        out.push(`${key}=${remaining.get(key)}`);
        remaining.delete(key);
        continue;
      }
    }
    if (line !== "" || out.length > 0) out.push(line);
  }
  for (const [k, v] of remaining.entries()) {
    out.push(`${k}=${v}`);
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, out.join("\n").replace(/\n+$/, "") + "\n", "utf8");
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const stage65Seed = opts.seedStage65
    ? seedStage65Cache(opts.projectDir, opts.cacheDir)
    : null;
  const polyglotSeed = opts.seedPolyglot
    ? seedPolyglotCaches(opts.projectDir, opts.cacheDir)
    : null;
  const env = resolveEnv(opts.projectDir);

  const envWriteTargets = [];
  if (opts.writeEnv) envWriteTargets.push(opts.writeEnv);
  for (const extra of opts.alsoWriteEnv) {
    if (extra && !envWriteTargets.includes(extra)) envWriteTargets.push(extra);
  }

  function writeAllEnvTargets(updates) {
    const written = [];
    for (const relOrAbs of envWriteTargets) {
      const target = path.isAbsolute(relOrAbs)
        ? relOrAbs
        : path.join(opts.projectDir, relOrAbs);
      upsertEnvFile(target, updates);
      written.push(target);
    }
    return written;
  }

  const apiKey = env.GEMINI_API_KEY || env.GOOGLE_API_KEY || "";
  const gcpProject = env.GOOGLE_CLOUD_PROJECT || "";
  const useVertex =
    Boolean(gcpProject) &&
    (String(env.GOOGLE_GENAI_USE_VERTEXAI || "").toUpperCase() === "TRUE" || !apiKey);

  const provider = useVertex ? "vertex" : apiKey ? "aistudio" : "fixture_only";
  const primaryCandidates = [];
  if (env.MODEL_ID) primaryCandidates.push(env.MODEL_ID);
  for (const m of DEFAULT_PRIMARY_CANDIDATES) {
    if (!primaryCandidates.includes(m)) primaryCandidates.push(m);
  }

  let selectedModel = env.MODEL_ID || "gemini-4-neon";
  let selectedFast = env.FAST_MODEL_ID || "gemini-4-hydrogen";
  let liveReady = false;
  const probed = [];

  if (provider === "fixture_only" || opts.noNetwork) {
    liveReady = provider !== "fixture_only";
    const result = {
      ok: true,
      live_ready: liveReady,
      provider,
      model_id: selectedModel,
      fast_model_id: selectedFast,
      network_probed: false,
      ...(stage65Seed ? { stage65_cache: stage65Seed } : {}),
      ...(polyglotSeed ? { polyglot_cache: polyglotSeed } : {}),
      probed,
    };
    if (envWriteTargets.length > 0) {
      const written = writeAllEnvTargets({
        MODEL_ID: selectedModel,
        FAST_MODEL_ID: selectedFast,
        APP_MODE: liveReady ? "live" : "fixture",
      });
      result.wrote_env = written[0];
      if (written.length > 1) result.wrote_envs = written;
    }
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  const GoogleGenAI = await loadGoogleGenAI(opts.projectDir, opts.cacheDir);
  const clientOpts = useVertex
    ? {
        vertexai: true,
        project: gcpProject,
        location: env.GOOGLE_CLOUD_LOCATION || "global",
      }
    : { apiKey };

  let quotaCandidate = "";
  for (const modelId of primaryCandidates) {
    const res =
      GoogleGenAI !== null
        ? await probeModelSdk(GoogleGenAI, clientOpts, modelId, opts.timeoutMs)
        : apiKey
          ? await probeModelRest(modelId, apiKey, opts.timeoutMs)
          : { modelId, status: "skipped", detail: "@google/genai not found for Vertex probe" };
    probed.push(res);
    if (res.status === "ok") {
      selectedModel = modelId;
      liveReady = true;
      break;
    }
    if (res.status === "quota_limited" && !quotaCandidate) {
      quotaCandidate = modelId;
    }
  }

  if (!liveReady && quotaCandidate) {
    // Model exists on this account, just temporarily rate-limited
    selectedModel = quotaCandidate;
    liveReady = true;
  }

  // Pick a matching fast model from the same family when available
  if (selectedModel.startsWith("gemini-4")) {
    selectedFast = env.FAST_MODEL_ID || "gemini-4-hydrogen";
  } else if (selectedModel.startsWith("gemini-3")) {
    selectedFast = "gemini-3-flash-preview";
  } else {
    selectedFast = DEFAULT_FAST_CANDIDATES.find((m) => m === selectedModel) || selectedModel;
  }

  const result = {
    ok: true,
    live_ready: liveReady,
    provider: liveReady ? provider : "fixture_only",
    model_id: selectedModel,
    fast_model_id: selectedFast,
    sdk_loaded: GoogleGenAI !== null,
    network_probed: true,
    ...(stage65Seed ? { stage65_cache: stage65Seed } : {}),
    ...(polyglotSeed ? { polyglot_cache: polyglotSeed } : {}),
    probed,
  };

  if (envWriteTargets.length > 0) {
    const envUpdates = {
      MODEL_ID: selectedModel,
      FAST_MODEL_ID: selectedFast,
      APP_MODE: liveReady ? "live" : "fixture",
    };
    if (selectedModel.startsWith("gemini-4")) {
      envUpdates.THINKING_LEVEL = env.THINKING_LEVEL || "medium";
    }
    if (useVertex) {
      envUpdates.GOOGLE_CLOUD_PROJECT = gcpProject;
      envUpdates.GOOGLE_CLOUD_LOCATION = env.GOOGLE_CLOUD_LOCATION || "global";
      envUpdates.GOOGLE_GENAI_USE_VERTEXAI = "TRUE";
    }
    const written = writeAllEnvTargets(envUpdates);
    result.wrote_env = written[0];
    if (written.length > 1) result.wrote_envs = written;
  }

  console.log(JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error(JSON.stringify({ ok: false, error: String(err?.message || err) }, null, 2));
  process.exit(1);
});
