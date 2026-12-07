#!/usr/bin/env node
/**
 * Zero-dependency CDP pitch deck screenshot & audit script (Node 22+).
 *
 * Usage:
 *   node scripts/capture_deck.mjs <path/to/docs/deck/index.html> [output-dir]
 *
 * Defaults [output-dir] to /tmp/vibe-deck-audit.
 * Exits non-zero if any console/page error, broken image, parent-relative (../) link, or overlay check fails.
 */

import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const VIEWPORT_W = 1280;
const VIEWPORT_H = 720;

function isExecutable(filePath) {
  try {
    fs.accessSync(filePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function findPlaywrightChromium() {
  const roots = [
    path.join(os.homedir(), ".cache", "ms-playwright"),
    path.join(os.homedir(), "Library", "Caches", "ms-playwright"),
  ];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    let entries = [];
    try {
      entries = fs
        .readdirSync(root)
        .filter((name) => name.startsWith("chromium"))
        .sort((a, b) => {
          const aShell = a.includes("headless_shell") ? 0 : 1;
          const bShell = b.includes("headless_shell") ? 0 : 1;
          if (aShell !== bShell) return aShell - bShell;
          return b.localeCompare(a);
        });
    } catch {
      continue;
    }
    for (const dir of entries) {
      const base = path.join(root, dir);
      const candidates = [
        path.join(base, "chrome-linux", "chrome"),
        path.join(base, "chrome-linux64", "chrome"),
        path.join(base, "chrome-headless-shell-linux64", "chrome-headless-shell"),
        path.join(base, "chrome-mac", "Chromium.app", "Contents", "MacOS", "Chromium"),
        path.join(base, "chrome-mac-arm64", "Google Chrome for Testing.app", "Contents", "MacOS", "Google Chrome for Testing"),
      ];
      for (const candidate of candidates) {
        if (isExecutable(candidate)) return candidate;
      }
    }
  }
  return null;
}

function discoverChromeBinary() {
  for (const envKey of ["CHROME_PATH", "CHROMIUM_PATH"]) {
    const candidate = process.env[envKey];
    if (candidate && isExecutable(candidate)) return candidate;
  }

  const names = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"];
  for (const name of names) {
    const res = spawnSync("which", [name], { encoding: "utf8" });
    const found = (res.stdout || "").trim();
    if (res.status === 0 && found && isExecutable(found)) return found;
  }

  const macCandidates = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ];
  for (const candidate of macCandidates) {
    if (isExecutable(candidate)) return candidate;
  }

  return findPlaywrightChromium();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function launchChrome(chromeBin, userDataDir) {
  return new Promise((resolve, reject) => {
    const isHeadlessShell = path.basename(chromeBin).includes("headless-shell");
    const args = [
      ...(isHeadlessShell ? [] : ["--headless=new"]),
      "--remote-debugging-port=0",
      `--window-size=${VIEWPORT_W},${VIEWPORT_H}`,
      "--no-sandbox",
      "--disable-gpu",
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ];
    const env = isHeadlessShell
      ? process.env
      : {
          ...process.env,
          XDG_CONFIG_HOME: userDataDir,
          XDG_CACHE_HOME: userDataDir,
        };
    const proc = spawn(chromeBin, args, { stdio: ["ignore", "ignore", "pipe"], env });
    let stderrBuf = "";
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error(`Timed out waiting for Chromium DevTools endpoint.\n${stderrBuf}`));
      }
    }, 20000);

    proc.stderr.on("data", (chunk) => {
      const text = chunk.toString("utf8");
      stderrBuf += text;
      const match = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match && !settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ proc, wsUrl: match[1] });
      }
    });

    proc.on("error", (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    });

    proc.on("exit", (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error(`Chromium exited early with code ${code}.\n${stderrBuf}`));
      }
    });
  });
}

class CDPClient {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();

    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id !== undefined) {
        const entry = this.pending.get(msg.id);
        if (entry) {
          this.pending.delete(msg.id);
          if (msg.error) {
            entry.reject(new Error(`CDP error (${msg.error.code}): ${msg.error.message}`));
          } else {
            entry.resolve(msg.result);
          }
        }
      } else if (msg.method) {
        const handlers = this.listeners.get(msg.method) || [];
        for (const fn of handlers) {
          fn(msg.params || {}, msg.sessionId);
        }
      }
    });
  }

  on(method, fn) {
    const list = this.listeners.get(method) || [];
    list.push(fn);
    this.listeners.set(method, list);
  }

  send(method, params = {}, sessionId = undefined) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
    });
  }

  close() {
    try {
      this.ws.close();
    } catch {
      // Ignore close errors during teardown.
    }
  }
}

async function connectCDP(wsUrl) {
  if (typeof WebSocket === "undefined") {
    throw new Error("Global WebSocket is unavailable. Node 22+ is required.");
  }
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const timer = setTimeout(() => reject(new Error("Timed out connecting to CDP WebSocket")), 10000);
    ws.addEventListener("open", () => {
      clearTimeout(timer);
      resolve(new CDPClient(ws));
    });
    ws.addEventListener("error", (err) => {
      clearTimeout(timer);
      reject(new Error(`CDP WebSocket error: ${err.message || "connection failed"}`));
    });
  });
}

async function evalValue(client, sessionId, expression) {
  const res = await client.send(
    "Runtime.evaluate",
    { expression, returnByValue: true, awaitPromise: true },
    sessionId
  );
  if (res.exceptionDetails) {
    throw new Error(`Page evaluation failed: ${res.exceptionDetails.text}`);
  }
  return res.result ? res.result.value : undefined;
}

async function dispatchKey(client, sessionId, key, code) {
  const base = { key, code, windowsVirtualKeyCode: key.length === 1 ? key.toUpperCase().charCodeAt(0) : 27 };
  await client.send("Input.dispatchKeyEvent", { type: "keyDown", ...base }, sessionId);
  await client.send("Input.dispatchKeyEvent", { type: "keyUp", ...base }, sessionId);
}

async function main() {
  const startMs = Date.now();
  const inputArg = process.argv[2];
  const outputDir = path.resolve(process.argv[3] || "/tmp/vibe-deck-audit");

  if (!inputArg) {
    console.error("Usage: node scripts/capture_deck.mjs <path/to/docs/deck/index.html> [output-dir]");
    process.exit(2);
  }

  const htmlPath = path.resolve(inputArg);
  if (!fs.existsSync(htmlPath)) {
    console.error(`❌ Error: deck HTML file not found: ${htmlPath}`);
    process.exit(2);
  }

  const chromeBin = discoverChromeBinary();
  if (!chromeBin) {
    console.error("❌ Error: no Chrome or Chromium binary found on PATH, macOS Applications, or Playwright cache.");
    process.exit(2);
  }

  fs.mkdirSync(outputDir, { recursive: true });
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "vibe-deck-chrome-"));

  let proc = null;
  let client = null;

  try {
    const launched = await launchChrome(chromeBin, userDataDir);
    proc = launched.proc;
    client = await connectCDP(launched.wsUrl);

    const { targetInfos } = await client.send("Target.getTargets");
    const existingPage = (targetInfos || []).find((t) => t.type === "page");
    const targetId = existingPage
      ? existingPage.targetId
      : (await client.send("Target.createTarget", { url: "about:blank" })).targetId;
    const { sessionId } = await client.send("Target.attachToTarget", { targetId, flatten: true });

    await client.send("Page.enable", {}, sessionId);
    await client.send("Runtime.enable", {}, sessionId);
    await client.send("Log.enable", {}, sessionId);
    await client.send(
      "Emulation.setDeviceMetricsOverride",
      { width: VIEWPORT_W, height: VIEWPORT_H, deviceScaleFactor: 1, mobile: false },
      sessionId
    );

    const consoleErrors = [];
    client.on("Runtime.consoleAPICalled", (params, sid) => {
      if (sid !== sessionId) return;
      if (params.type === "error") {
        const text = (params.args || []).map((a) => a.value ?? a.description ?? "").join(" ").trim();
        consoleErrors.push(`[console.error] ${text}`);
      }
    });
    client.on("Runtime.exceptionThrown", (params, sid) => {
      if (sid !== sessionId) return;
      const desc = params.exceptionDetails?.exception?.description || params.exceptionDetails?.text || "uncaught exception";
      consoleErrors.push(`[exception] ${desc}`);
    });
    client.on("Log.entryAdded", (params, sid) => {
      if (sid !== sessionId) return;
      if (params.entry && params.entry.level === "error") {
        consoleErrors.push(`[log.error] ${params.entry.text}`);
      }
    });

    const loadDone = new Promise((resolve) => {
      client.on("Page.loadEventFired", (_params, sid) => {
        if (sid === sessionId) resolve();
      });
    });

    const targetUrl = `${pathToFileURL(htmlPath).href}#slide-1`;
    await client.send("Page.navigate", { url: targetUrl }, sessionId);
    await Promise.race([
      loadDone,
      evalValue(
        client,
        sessionId,
        `new Promise((resolve) => {
          const check = () => {
            if (document.readyState === "complete" && document.querySelectorAll(".slide").length > 0) resolve(true);
            else setTimeout(check, 25);
          };
          check();
        })`
      ),
      sleep(3000),
    ]);
    await sleep(50);

    const rawHtml = fs.readFileSync(htmlPath, "utf8");
    const mediaAudit = await evalValue(
      client,
      sessionId,
      `((rawHtml) => {
        const slides = document.querySelectorAll(".slide").length;
        const imgs = Array.from(document.querySelectorAll("img")).map((img) => ({
          src: img.getAttribute("src") || "",
          complete: img.complete,
          naturalWidth: img.naturalWidth,
          ok: img.complete && img.naturalWidth > 0,
        }));
        const videos = Array.from(document.querySelectorAll("video")).map((v) => {
          const src = v.getAttribute("src") || "";
          const poster = v.getAttribute("poster") || "";
          return {
            src,
            poster,
            readyState: v.readyState,
            ok: !src || v.readyState >= 1 || Boolean(poster),
          };
        });
        const hasParentRelative = (val) => {
          const s = (val || "").trim();
          return s === ".." || s.startsWith("../") || s.endsWith("/..") || s.includes("/../");
        };
        const seenParentLinks = new Set();
        const parentRelativeLinks = [];
        const scanRoot = (root) => {
          const checkAttr = (el, attr) => {
            const val = (el.getAttribute(attr) || "").trim();
            if (!val || !hasParentRelative(val)) return;
            const tag = el.tagName.toLowerCase();
            const slideEl = el.closest(".slide");
            const slide = slideEl && slideEl.id ? "#" + slideEl.id : null;
            const key = tag + "|" + attr + "|" + val + "|" + (slide || "");
            if (seenParentLinks.has(key)) return;
            seenParentLinks.add(key);
            parentRelativeLinks.push({ tag, attr, value: val, slide });
          };
          Array.from(root.querySelectorAll("a")).forEach((el) => checkAttr(el, "href"));
          Array.from(root.querySelectorAll("img")).forEach((el) => checkAttr(el, "src"));
          Array.from(root.querySelectorAll("video")).forEach((el) => {
            checkAttr(el, "src");
            checkAttr(el, "poster");
          });
          Array.from(root.querySelectorAll("video source")).forEach((el) => checkAttr(el, "src"));
        };
        scanRoot(document);
        try {
          const parsedDoc = new DOMParser().parseFromString(rawHtml, "text/html");
          scanRoot(parsedDoc);
        } catch {
          // Ignore DOMParser fallback errors.
        }
        return { slides, imgs, videos, parentRelativeLinks };
      })(${JSON.stringify(rawHtml)})`
    );

    // Test S (speaker notes), G (slide grid), and Escape close
    await dispatchKey(client, sessionId, "s", "KeyS");
    await sleep(60);
    const notesOpened = await evalValue(
      client,
      sessionId,
      `Boolean(document.getElementById("notes-drawer")?.classList.contains("is-open"))`
    );

    await dispatchKey(client, sessionId, "g", "KeyG");
    await sleep(60);
    const gridOpened = await evalValue(
      client,
      sessionId,
      `Boolean(document.getElementById("grid-modal")?.classList.contains("is-open"))`
    );

    await dispatchKey(client, sessionId, "Escape", "Escape");
    await sleep(60);
    const overlaysClosed = await evalValue(
      client,
      sessionId,
      `!document.getElementById("notes-drawer")?.classList.contains("is-open") && !document.getElementById("grid-modal")?.classList.contains("is-open")`
    );
    const overlaysOk = Boolean(notesOpened && gridOpened && overlaysClosed);

    const screenshots = [];
    const slideCount = mediaAudit.slides || 0;
    for (let i = 1; i <= slideCount; i++) {
      await evalValue(client, sessionId, `window.location.hash = "#slide-${i}"; true`);
      await sleep(25);
      const { data } = await client.send(
        "Page.captureScreenshot",
        { format: "png", optimizeForSpeed: true },
        sessionId
      );
      const outPath = path.join(outputDir, `slide-${i}.png`);
      fs.writeFileSync(outPath, Buffer.from(data, "base64"));
      screenshots.push(outPath);
    }

    const brokenImages = (mediaAudit.imgs || []).filter((img) => !img.ok);
    const brokenVideos = (mediaAudit.videos || []).filter((v) => !v.ok);
    const parentRelativeLinks = mediaAudit.parentRelativeLinks || [];

    const report = {
      htmlPath,
      outputDir,
      chromeBin,
      slideCount,
      screenshots,
      durationMs: Date.now() - startMs,
      consoleErrors,
      brokenImages,
      parentRelativeLinks,
      videos: mediaAudit.videos || [],
      overlaysOk,
    };

    console.log(JSON.stringify(report, null, 2));

    if (
      consoleErrors.length > 0 ||
      brokenImages.length > 0 ||
      brokenVideos.length > 0 ||
      parentRelativeLinks.length > 0 ||
      !overlaysOk ||
      slideCount === 0 ||
      screenshots.length !== slideCount
    ) {
      process.exitCode = 1;
    }
  } finally {
    if (client) client.close();
    if (proc && !proc.killed) {
      try {
        proc.kill("SIGTERM");
      } catch {
        // Ignore teardown errors.
      }
      await sleep(150);
      if (proc.exitCode === null) {
        try {
          proc.kill("SIGKILL");
        } catch {
          // Ignore teardown errors.
        }
      }
    }
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // Ignore temp cleanup errors.
    }
  }
}

main().catch((err) => {
  console.error(`❌ ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
