---
name: vibe-voice-live
description: >-
  Adds real-time bidirectional Gemini Live API voice conversations to React 19
  and Vite web apps using @google/genai, short-lived server-minted ephemeral
  tokens, 16kHz PCM mic capture, gapless 24kHz audio playback with instant
  barge-in, and accessible visualizer UI modes.
---

# Vibe Voice Live (Gemini 3.8 Live API)

Use this skill to add low-latency, bidirectional voice interaction to a React 19 + Vite web app with `@google/genai` (`>= 3.5.0`) and **Gemini 3.8 Live** (`gemini-3.8-live` or `gemini-3.8-live-extended-thinking` for background reasoning with non-blocking async tool calls). Never use deprecated `gemini-2.5-*` or `gemini-2.0-*` Live models.

## Step 1: Install Dependencies and Configure Environment

```bash
npm install "@google/genai@^3.5.0"
```

Keep model selection configurable in `.env` and documented in `.env.example` (never hardcode model IDs in source files):

```dotenv
# .env.example
LIVE_MODEL_ID=gemini-3.8-live
APP_MODE=live
GEMINI_API_KEY=
```

*(For complex multi-step voice reasoning with spoken conversational fillers, set `LIVE_MODEL_ID=gemini-3.8-live-extended-thinking`, declare all function tools with `behavior: "NON_BLOCKING"`, and track `message.interactionStatus` (`"IN_PROGRESS"` vs `"IDLE"`) alongside `turnComplete`.)*

## Step 2: Mandatory Ephemeral Token Endpoint (`POST /api/gemini-live-token`)

**Security rule:** `GEMINI_API_KEY` must NEVER appear in client bundles, Vite `VITE_*` env vars, or browser network requests. Always mint a single-use, short-lived ephemeral token (`auth_tokens/...`) on the backend using `apiVersion: 'v1alpha'`, and return a fixture marker when `APP_MODE=fixture`.

### Option A: Node / TypeScript (Express or Fastify)

```ts
import { GoogleGenAI } from "@google/genai";
import type { Request, Response } from "express";

export async function mintGeminiLiveToken(_req: Request, res: Response) {
  const mode = process.env.APP_MODE ?? "live";
  const model = process.env.LIVE_MODEL_ID ?? "";

  if (mode === "fixture") {
    return res.json({
      mode: "fixture",
      token: "fixture-ephemeral-token",
      model: model || "fixture-live-model",
      expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !model) {
    return res.status(500).json({ error: "Missing GEMINI_API_KEY or LIVE_MODEL_ID" });
  }

  const ai = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: "v1alpha" } });
  const now = Date.now();
  const expireTime = new Date(now + 30 * 60_000).toISOString();
  const newSessionExpireTime = new Date(now + 60_000).toISOString();

  const authToken = await ai.authTokens.create({
    config: {
      uses: 1,
      expireTime,
      newSessionExpireTime,
      httpOptions: { apiVersion: "v1alpha" },
    },
  });

  return res.json({
    mode: "live",
    token: authToken.name, // "auth_tokens/..."
    model,
    expiresAt: expireTime,
  });
}
```

### Option B: Python FastAPI

```python
import os
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, HTTPException
from google import genai
from google.genai import types

router = APIRouter()

@router.post("/api/gemini-live-token")
def create_gemini_live_token() -> dict[str, str]:
    mode = os.getenv("APP_MODE", "live")
    model = os.getenv("LIVE_MODEL_ID", "")

    if mode == "fixture":
        expires = (datetime.now(timezone.utc) + timedelta(minutes=30)).isoformat()
        return {
            "mode": "fixture",
            "token": "fixture-ephemeral-token",
            "model": model or "fixture-live-model",
            "expiresAt": expires,
        }

    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key or not model:
        raise HTTPException(status_code=500, detail="Missing GEMINI_API_KEY or LIVE_MODEL_ID")

    client = genai.Client(api_key=api_key, http_options={"api_version": "v1alpha"})
    now = datetime.now(timezone.utc)
    expire_time = now + timedelta(minutes=30)
    new_session_expire_time = now + timedelta(seconds=60)

    token = client.auth_tokens.create(
        config=types.CreateAuthTokenConfig(
            uses=1,
            expire_time=expire_time,
            new_session_expire_time=new_session_expire_time,
            http_options={"api_version": "v1alpha"},
        )
    )
    return {
        "mode": "live",
        "token": token.name,
        "model": model,
        "expiresAt": expire_time.isoformat(),
    }
```

## Step 3: `useGeminiLive` WebAudio Hook (`16kHz` In, `24kHz` Out, Instant Barge-In)

Core responsibilities:
- Requests an ephemeral token from `POST /api/gemini-live-token`.
- In `fixture` mode, simulates a deterministic voice turn with synthetic RMS activity and caption updates so E2E tests and headless `vibe_browser` runs pass with no microphone hardware.
- In `live` mode, captures microphone audio at `16kHz` PCM Int16 (base64) via `AudioWorkletNode` (with a clean `ScriptProcessorNode` fallback when worklet loading is unavailable) and streams chunks over `ai.live.connect`.
- Plays incoming `24kHz` PCM audio through a gapless scheduled queue (`nextPlayTimeRef`) and immediately cancels all queued sources on barge-in (`serverContent.interrupted` or user tap/speech threshold).
- Tears down WebSocket, `MediaStreamTrack`, and `AudioContext` cleanly on disconnect or unmount.

```ts
import { GoogleGenAI, Modality, type LiveServerMessage } from "@google/genai";
import { useCallback, useEffect, useRef, useState } from "react";

export type VoiceSessionState = "idle" | "connecting" | "listening" | "speaking" | "error";

export interface VoiceTranscriptEntry {
  id: string;
  role: "user" | "assistant";
  text: string;
}

function float32ToPcm16Base64(input: Float32Array, inputRate: number, targetRate = 16000): string {
  const ratio = inputRate / targetRate;
  const outputLength = Math.max(1, Math.floor(input.length / ratio));
  const pcm = new Int16Array(outputLength);
  for (let i = 0; i < outputLength; i++) {
    const sample = Math.max(-1, Math.min(1, input[Math.floor(i * ratio)] ?? 0));
    pcm[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  const bytes = new Uint8Array(pcm.buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function pcm16Base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const out = new Float32Array(bytes.byteLength / 2);
  for (let i = 0; i < out.length; i++) out[i] = view.getInt16(i * 2, true) / 0x8000;
  return out;
}

function computeRms(samples: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.min(1, Math.sqrt(sum / Math.max(1, samples.length)) * 3);
}

export function useGeminiLive(options?: { systemInstruction?: string }) {
  const [state, setState] = useState<VoiceSessionState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [inputLevel, setInputLevel] = useState(0);
  const [outputLevel, setOutputLevel] = useState(0);
  const [transcripts, setTranscripts] = useState<VoiceTranscriptEntry[]>([]);

  const sessionRef = useRef<Awaited<ReturnType<GoogleGenAI["live"]["connect"]>> | null>(null);
  const captureCtxRef = useRef<AudioContext | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const workletNodeRef = useRef<AudioNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextPlayTimeRef = useRef(0);
  const fixtureTimerRef = useRef<number | null>(null);

  const interruptPlayback = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Source already stopped
      }
    }
    activeSourcesRef.current.clear();
    if (playbackCtxRef.current) {
      nextPlayTimeRef.current = playbackCtxRef.current.currentTime;
    }
    setOutputLevel(0);
    setState((prev) => (prev === "speaking" ? "listening" : prev));
  }, []);

  const schedulePcm24k = useCallback((base64Pcm: string) => {
    const ctx = playbackCtxRef.current;
    if (!ctx) return;
    const samples = pcm16Base64ToFloat32(base64Pcm);
    setOutputLevel(computeRms(samples));

    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.copyToChannel(samples, 0);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);

    const startAt = Math.max(ctx.currentTime + 0.02, nextPlayTimeRef.current);
    nextPlayTimeRef.current = startAt + buffer.duration;
    activeSourcesRef.current.add(src);
    setState("speaking");

    src.onended = () => {
      activeSourcesRef.current.delete(src);
      if (activeSourcesRef.current.size === 0) {
        setOutputLevel(0);
        setState((prev) => (prev === "speaking" ? "listening" : prev));
      }
    };
    src.start(startAt);
  }, []);

  const disconnect = useCallback(() => {
    if (fixtureTimerRef.current !== null) {
      window.clearTimeout(fixtureTimerRef.current);
      fixtureTimerRef.current = null;
    }
    interruptPlayback();
    workletNodeRef.current?.disconnect();
    workletNodeRef.current = null;
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    captureCtxRef.current?.close().catch(() => {});
    captureCtxRef.current = null;
    playbackCtxRef.current?.close().catch(() => {});
    playbackCtxRef.current = null;
    sessionRef.current?.close();
    sessionRef.current = null;
    setInputLevel(0);
    setOutputLevel(0);
    setState("idle");
  }, [interruptPlayback]);

  const connect = useCallback(async () => {
    if (state !== "idle" && state !== "error") return;
    setError(null);
    setState("connecting");

    try {
      const res = await fetch("/api/gemini-live-token", { method: "POST" });
      if (!res.ok) throw new Error(`Token endpoint returned ${res.status}`);
      const payload = (await res.json()) as { mode: "live" | "fixture"; token: string; model: string };

      if (payload.mode === "fixture") {
        setState("listening");
        setInputLevel(0.25);
        fixtureTimerRef.current = window.setTimeout(() => {
          setState("speaking");
          setOutputLevel(0.6);
          setTranscripts((prev) => [
            ...prev,
            {
              id: `fixture-${Date.now()}`,
              role: "assistant",
              text: "Fixture voice session active. Live audio is simulated for deterministic testing.",
            },
          ]);
          fixtureTimerRef.current = window.setTimeout(() => {
            setOutputLevel(0);
            setState("listening");
          }, 900);
        }, 400);
        return;
      }

      const ai = new GoogleGenAI({
        apiKey: payload.token,
        httpOptions: { apiVersion: "v1alpha" },
      });

      const playbackCtx = new AudioContext({ sampleRate: 24000 });
      playbackCtxRef.current = playbackCtx;
      nextPlayTimeRef.current = playbackCtx.currentTime;

      const session = await ai.live.connect({
        model: payload.model,
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: options?.systemInstruction,
        },
        callbacks: {
          onopen: () => setState("listening"),
          onmessage: (msg: LiveServerMessage) => {
            if (msg.serverContent?.interrupted) {
              interruptPlayback();
              return;
            }
            const parts = msg.serverContent?.modelTurn?.parts ?? [];
            for (const part of parts) {
              if (part.inlineData?.data) {
                schedulePcm24k(part.inlineData.data);
              }
              if (part.text) {
                setTranscripts((prev) => [
                  ...prev,
                  { id: `turn-${Date.now()}-${Math.random()}`, role: "assistant", text: part.text! },
                ]);
              }
            }
          },
          onerror: (err) => {
            setError(err instanceof Error ? err.message : "Live session error");
            setState("error");
          },
          onclose: () => {
            setState("idle");
          },
        },
      });
      sessionRef.current = session;

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      micStreamRef.current = stream;

      const captureCtx = new AudioContext();
      captureCtxRef.current = captureCtx;
      const source = captureCtx.createMediaStreamSource(stream);

      const handleMicFrame = (chunk: Float32Array) => {
        const rms = computeRms(chunk);
        setInputLevel(rms);
        if (rms > 0.22 && activeSourcesRef.current.size > 0) {
          interruptPlayback();
        }
        const pcmBase64 = float32ToPcm16Base64(chunk, captureCtx.sampleRate, 16000);
        session.sendRealtimeInput({
          audio: { data: pcmBase64, mimeType: "audio/pcm;rate=16000" },
        });
      };

      // Primary: AudioWorkletNode via inline Blob module (zero extra bundler config).
      if (captureCtx.audioWorklet) {
        const workletCode = `
          class PcmCaptureProcessor extends AudioWorkletProcessor {
            process(inputs) {
              const ch = inputs[0]?.[0];
              if (ch && ch.length) this.port.postMessage(new Float32Array(ch));
              return true;
            }
          }
          registerProcessor("pcm-capture-processor", PcmCaptureProcessor);
        `;
        const url = URL.createObjectURL(new Blob([workletCode], { type: "application/javascript" }));
        try {
          await captureCtx.audioWorklet.addModule(url);
          const worklet = new AudioWorkletNode(captureCtx, "pcm-capture-processor");
          worklet.port.onmessage = (e) => handleMicFrame(e.data as Float32Array);
          source.connect(worklet);
          workletNodeRef.current = worklet;
        } finally {
          URL.revokeObjectURL(url);
        }
      } else {
        // Fallback for older browsers without AudioWorklet.
        const processor = captureCtx.createScriptProcessor(2048, 1, 1);
        processor.onaudioprocess = (e) => handleMicFrame(e.inputBuffer.getChannelData(0));
        source.connect(processor);
        processor.connect(captureCtx.destination);
        workletNodeRef.current = processor;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start voice session");
      disconnect();
      setState("error");
    }
  }, [disconnect, interruptPlayback, options?.systemInstruction, schedulePcm24k, state]);

  useEffect(() => disconnect, [disconnect]);

  return { state, error, inputLevel, outputLevel, transcripts, connect, disconnect, interruptPlayback };
}
```

## Step 4: `VoiceVisualizer` and `GeminiVoiceChat` UI Modes

Provide three drop-in layouts (`floating-pill`, `side-panel`, `inline-card`) styled with Material 3 tokens, accessible labels, live transcript captions, and deterministic `data-testid` selectors.

```tsx
import { useGeminiLive, type VoiceSessionState } from "../hooks/useGeminiLive";

function VoiceVisualizer({ level, state }: { level: number; state: VoiceSessionState }) {
  const scale = 1 + Math.min(0.45, level * 0.45);
  return (
    <div
      data-testid="voice-visualizer"
      data-voice-state={state}
      aria-hidden="true"
      style={{
        width: 44,
        height: 44,
        borderRadius: "var(--md-sys-shape-corner-full)",
        backgroundColor:
          state === "speaking"
            ? "var(--md-sys-color-tertiary)"
            : state === "listening"
            ? "var(--md-sys-color-primary)"
            : "var(--md-sys-color-outline-variant)",
        transform: `scale(${scale.toFixed(2)})`,
        transition: "transform 90ms linear, background-color 180ms ease",
      }}
    />
  );
}

export type VoiceLayoutMode = "floating-pill" | "side-panel" | "inline-card";

export function GeminiVoiceChat({
  layout = "inline-card",
  systemInstruction,
}: {
  layout?: VoiceLayoutMode;
  systemInstruction?: string;
}) {
  const { state, error, inputLevel, outputLevel, transcripts, connect, disconnect, interruptPlayback } =
    useGeminiLive({ systemInstruction });

  const active = state !== "idle" && state !== "error";
  const level = state === "speaking" ? outputLevel : inputLevel;

  const containerStyle: Record<VoiceLayoutMode, React.CSSProperties> = {
    "floating-pill": {
      position: "fixed",
      right: "var(--md-sys-space-6)",
      bottom: "var(--md-sys-space-6)",
      zIndex: 40,
      borderRadius: "var(--md-sys-shape-corner-full)",
      display: "flex",
      alignItems: "center",
      gap: "var(--md-sys-space-3)",
      padding: "var(--md-sys-space-2) var(--md-sys-space-4)",
    },
    "side-panel": {
      display: "flex",
      flexDirection: "column",
      gap: "var(--md-sys-space-3)",
      height: "100%",
    },
    "inline-card": {
      display: "flex",
      flexDirection: "column",
      gap: "var(--md-sys-space-3)",
    },
  };

  return (
    <section
      aria-label="Gemini Live voice assistant"
      data-testid="gemini-voice-chat"
      data-layout={layout}
      data-voice-state={state}
      className="m3-card m3-card--elevated"
      style={containerStyle[layout]}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "var(--md-sys-space-3)" }}>
        <VoiceVisualizer level={level} state={state} />
        <div style={{ flex: 1 }}>
          <div className="m3-title">Voice Assistant</div>
          <div role="status" aria-live="polite" className="m3-label" data-testid="voice-status">
            {state}
          </div>
        </div>

        {state === "speaking" && (
          <button
            type="button"
            className="m3-button m3-button--tonal"
            onClick={interruptPlayback}
            aria-label="Interrupt assistant voice"
            data-testid="voice-interrupt-button"
          >
            Interrupt
          </button>
        )}

        <button
          type="button"
          className={`m3-button ${active ? "m3-button--danger" : ""}`}
          onClick={active ? disconnect : connect}
          aria-label={active ? "End voice session" : "Start voice session"}
          data-testid="voice-toggle-button"
        >
          {active ? "End Voice" : "Start Voice"}
        </button>
      </div>

      {error && (
        <div role="alert" className="m3-badge m3-badge--error" data-testid="voice-error">
          {error}
        </div>
      )}

      {layout !== "floating-pill" && transcripts.length > 0 && (
        <div
          aria-live="polite"
          data-testid="voice-transcripts"
          style={{ display: "flex", flexDirection: "column", gap: "var(--md-sys-space-2)", maxHeight: 220, overflowY: "auto" }}
        >
          {transcripts.map((entry) => (
            <p key={entry.id} className="m3-body">
              <strong>{entry.role === "assistant" ? "Agent: " : "You: "}</strong>
              {entry.text}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}
```
