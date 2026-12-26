# BioPulse — Members Portal & Customer Portal

**Tagline:** Pulse of Innovation, Future of Technology

## Tech Stack
- **Frontend**: React 18 + TypeScript + Vite + Tailwind CSS (`src/`)
- **Backend / Database / Auth / Storage / Realtime**: Supabase (`supabase/schema.sql`, `src/lib/supabase.ts`)
- **Hosting**: Vercel (`vercel.json`)

---

## Vercel Deployment Guide

1. **Import Repository in Vercel**
   - Framework Preset: `Vite`
   - Build Command: `npm run build`
   - Output Directory: `dist`

2. **Add Environment Variables in Vercel**
   Go to **Project Settings → Environment Variables** and add:
   - `VITE_SUPABASE_URL` — Your Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` — Your Supabase `anon` public key

3. **Deploy**
   Click **Deploy**. SPA routing is handled automatically by `vercel.json`.

---

## Local Development Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your Supabase URL and Anon Key:
   ```bash
   cp .env.example .env
   ```
3. Apply `supabase/schema.sql` in your **Supabase SQL Editor** (includes tables, RLS policies, Realtime, Storage buckets, and RPC helpers).
4. Start the local dev server:
   ```bash
   npm run dev
   ```
5. Production build:
   ```bash
   npm run build
   ```
