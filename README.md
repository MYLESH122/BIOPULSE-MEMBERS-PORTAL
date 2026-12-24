# BioPulse — Complete Full-Stack Biomedical Engineering Team Platform

**Tagline:** Pulse of Innovation, Future of Technology

## Project Structure
```
biopulse-members-portal/
├── src/                  # React + TypeScript + Tailwind CSS frontend
├── public/               # Static assets
├── backend/              # Node.js + Express.js REST API + RBAC + tests
│   ├── src/
│   │   ├── config/       # env.js, supabase.js
│   │   ├── controllers/  # auth, member, admin, project, notification, chat
│   │   ├── middleware/   # auth.js (JWT + RBAC), rateLimiter, validate, errorHandler
│   │   ├── routes/       # Express routes
│   │   ├── services/     # activityService.js, notificationService.js
│   │   ├── scripts/      # initAdmins.js (Founder, Co-Founder, CEO)
│   │   ├── app.js
│   │   └── server.js
│   └── tests/            # Node test runner suite
├── supabase/
│   ├── schema.sql        # Full PostgreSQL schema, triggers, RLS, storage buckets
│   └── seed.sql          # Flagship projects (RED LENS AI, NEUROVOICE AI, REHAVIOX)
└── standalone/           # Single-file offline-capable index.html build
```

---

## Step-by-Step Beginner Setup Guide

### Step 1: Open in VS Code & Install Packages
1. Open the `biopulse-members-portal` folder in **VS Code**.
2. Open the Terminal (`Ctrl + ~` or `Terminal -> New Terminal`) and run:
   ```bash
   # Install frontend packages
   npm install

   # Install backend packages
   cd backend
   npm install
   cd ..
   ```

### Step 2: Create Your Supabase Project & Run SQL
1. Go to [supabase.com](https://supabase.com) and create a new project.
2. Open **SQL Editor** → click **New Query** → paste the entire contents of `supabase/schema.sql` → click **Run**.
3. Open another **New Query** → paste `supabase/seed.sql` → click **Run**.
4. Go to **Project Settings → API** and copy:
   - **Project URL** (`SUPABASE_URL`)
   - **anon public** key (`SUPABASE_ANON_KEY`)
   - **service_role** key (`SUPABASE_SERVICE_ROLE_KEY` — **KEEP SECRET! Backend only!**)

### Step 3: Configure Environment Variables
1. **Frontend** (`.env` in root folder):
   ```bash
   cp .env.example .env
   ```
   Open `.env` and paste your `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_API_URL=http://localhost:5000/api`.
2. **Backend** (`backend/.env`):
   ```bash
   cp backend/.env.example backend/.env
   ```
   Open `backend/.env` and paste `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and set passwords for `FOUNDER_PASSWORD`, `COFOUNDER_PASSWORD`, and `CEO_PASSWORD`.

### Step 4: Initialize the 3 Equal Administrators
Run this command once from the `backend/` folder to automatically create the Founder, Co-Founder, and CEO accounts with equal permissions:
```bash
cd backend
npm run init-admins
```

### Step 5: Start Backend & Frontend Locally
1. Terminal 1 (Backend):
   ```bash
   cd backend
   npm run dev
   ```
2. Terminal 2 (Frontend):
   ```bash
   npm run dev
   ```
3. Open the URL shown in the terminal (e.g. `http://localhost:5173`).

---

## Deployment Guide

### Deploy Backend to Render
1. Push this repository to GitHub.
2. On [render.com](https://render.com), click **New → Web Service** and connect your repo.
3. Set **Root Directory** to `backend`, **Build Command** to `npm install`, **Start Command** to `npm start`.
4. Add Environment Variables from `backend/.env` (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CORS_ORIGINS=https://your-vercel-app.vercel.app`).

### Deploy Frontend to Vercel / Netlify
1. On [vercel.com](https://vercel.com) or [netlify.com](https://netlify.com), import the same GitHub repo.
2. Set **Build Command** to `npm run build` and **Output Directory** to `dist`.
3. Add Environment Variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_API_URL=https://your-render-backend.onrender.com/api`
4. Click **Deploy**.
