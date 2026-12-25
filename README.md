# BioPulse — Firebase Full-Stack Members Portal

**Tagline:** Pulse of Innovation, Future of Technology

## Architecture
- **Frontend**: React + TypeScript + Tailwind CSS (`src/`)
- **Authentication**: Firebase Authentication (Email/Password, Email Verification, Password Reset, Custom Claims for 3 equal admins: `Founder`, `Co-Founder`, `CEO`)
- **Database**: Cloud Firestore (`users`, `join_requests`, `projects`, `project_members`, `documents`, `notifications`, `chat_messages`, `conversations`, `activity_logs`, `id_cards`, `company_settings`, `gallery_photos`, `posts`, `contact_messages`)
- **Storage**: Firebase Storage (`profile-photos/`, `project-images/`, `project-documents/`, `id-cards/`, `public-media/`)
- **Cloud Functions**: `functions/index.js` (`approveJoinRequest`, `rejectJoinRequest`, `grantAdminRole`) + `functions/initAdmins.js`
- **Security Rules**: `firestore.rules` & `storage.rules`

---

## Beginner-Friendly Setup Guide (Windows 11 + VS Code)

### Step 1: Open Project in VS Code & Install Packages
1. Install **Node.js (LTS)** from [nodejs.org](https://nodejs.org) and **VS Code**.
2. Open the `biopulse-members-portal` folder in **VS Code**.
3. Open the VS Code Terminal (`Ctrl + ~`) and run:
   ```powershell
   npm install
   cd functions
   npm install
   cd ..
   ```

### Step 2: Create a Firebase Project
1. Go to [console.firebase.google.com](https://console.firebase.google.com) and click **Add Project** → name it `biopulse-portal`.
2. In **Authentication → Sign-in method**, enable **Email/Password**.
3. In **Firestore Database**, click **Create database** (Production mode).
4. In **Storage**, click **Get started** (Production mode).
5. Go to **Project Settings → General → Your apps → Web (`</>`)** → Register app → copy your `firebaseConfig` values.

### Step 3: Add Environment Variables
1. Copy `.env.example` to `.env` in the root folder:
   ```powershell
   copy .env.example .env
   ```
2. Open `.env` in VS Code and paste your Firebase Web App values:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`

### Step 4: Deploy Security Rules & Cloud Functions
1. Install Firebase CLI once:
   ```powershell
   npm install -g firebase-tools
   firebase login
   firebase use --add
   ```
2. Deploy Firestore Rules, Storage Rules, and Cloud Functions:
   ```powershell
   firebase deploy --only firestore:rules,storage,functions
   ```

### Step 5: Initialize the 3 Equal Administrators (Founder, Co-Founder, CEO)
1. In Firebase Console → **Project Settings → Service Accounts**, click **Generate new private key**.
2. Save the downloaded JSON file as `functions/serviceAccountKey.json` (**never commit this file!**).
3. Run:
   ```powershell
   cd functions
   npm run init-admins
   cd ..
   ```

### Step 6: Run Locally & Deploy
- Run locally:
  ```powershell
  npm run dev
  ```
- Deploy to Firebase Hosting (or Vercel):
  ```powershell
  npm run build
  firebase deploy --only hosting
  ```
