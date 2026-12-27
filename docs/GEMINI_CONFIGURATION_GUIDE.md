# ARCANIS — Optional Gemini AI Configuration Guide

## Optional & Disabled by Default
The **Gemini AI Dashboard Assistant** is an **optional enhancement** located in the Desktop **Reports** view. Every core ARCANIS capability—camera capture, MediaPipe object/face detection, custom JS tracking, movement analysis, trajectory prediction, 7 analytics charts, IndexedDB history, CSV/JSON/PDF exports, and device sync—works 100% **without Gemini**.

---

## Configuration Options (Zero Hardcoded Secrets)

### Option 1: Recommended Server-Side Proxy URL (Most Secure)
Deploy a lightweight proxy (e.g. Cloudflare Worker, Vercel Edge Function, or Google Cloud Run) that holds your `GEMINI_API_KEY` securely on the server and forwards `POST` requests to the Gemini API:
1. Open Desktop **Reports → Gemini AI Analytical Assistant**.
2. Check **Enable external Gemini AI explanations**.
3. Enter your proxy endpoint URL (`https://your-proxy.example/analyze`).
4. Click **Save Assistant Settings**.

### Option 2: Session-Only API Key (Personal Local Testing)
1. Check **Enable external Gemini AI explanations**.
2. Paste your personal key into **Session-Only API Key** and click **Save Assistant Settings**.
3. The key stays strictly in browser memory / `sessionStorage` and is cleared automatically when the tab closes (or immediately via **Clear Session Key**). It is **never** written to LocalStorage, IndexedDB, QR codes, or Git.

---

## Privacy Minimization & Offline Fallback
- When enabled, ARCANIS calls `buildMinimizedAnalyticsContext()` and sends **ONLY aggregated, anonymized statistics** (counts, category distributions, movement summaries, observable cue totals).
- Raw camera frames, facial images, 478 landmark vectors, bounding boxes, and personal identifiers are **never** transmitted.
- If Gemini is disabled, offline, unconfigured, rate-limited (`HTTP 429`), or unreachable, ARCANIS automatically generates a deterministic **Local Fallback Summary** without crashing.
- External Gemini API availability and free-tier quotas are governed by Google and may change at any time.
