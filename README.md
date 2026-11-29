# AirCare AI — Breathe Better. Live Smarter.

AirCare AI is a full-stack global air pollution assistant that pairs real environmental monitoring with Google Gemini AI, Firebase Authentication, Cloud Firestore, and transparent sustainability impact tracking.

## Features Implemented

1. **Authentication & Personalized Onboarding**
   - Firebase Authentication with Google Sign-In (`signInWithPopup`), Email/Password registration & sign-in, email verification guard, and password recovery.
   - Multi-step private onboarding collecting location, household size, lifestyle, commute method, home type, optional cooking fuel, outdoor preferences, and environmental goals — with clear optional skip paths and explicit geolocation permission explanations.
2. **Global Air Quality Monitoring (Provider-Adapter Architecture)**
   - Server-side `OpenAQv3Adapter` (`OPENAQ_API_KEY`) for ground monitoring stations and sensor measurements (`PM2.5`, `PM10`, `NO₂`, `O₃`, `CO`, `SO₂`) with freshness and stale-reading indicators.
   - Live real-world fallback via `OpenMeteoAtmosphericAdapter` (Copernicus CAMS atmospheric air quality + real Open-Meteo weather telemetry) when `OPENAQ_API_KEY` is unconfigured or a city has no OpenAQ station coverage within 25 km.
   - Strict separation between **US EPA AQI (0–500)** and **European AQI (EEA)** scales — never mixing incompatible AQI scales or fabricating unavailable readings.
   - 7-day historical pollutant trend charts and WHO 2021 24-hour guideline comparisons.
3. **Smart Daily Planner**
   - Structured Gemini JSON schedule across **Morning**, **Afternoon**, **Evening**, and **Night** calibrated to live local air quality and household routines.
   - Safety guardrails replace strenuous outdoor workouts with indoor alternatives when pollution is elevated.
   - Full Firestore persistence (`users/{uid}/routines/{date}`), activity completion toggles, inline editing, custom activities, and weekly saved schedule view.
4. **Indoor Air Quality Guide**
   - Interactive CADR room-sizing calculator and personalized Gemini recommendations across Ventilation, Dust Management, Cooking Pollution, Air Filtration, and Household Habits.
   - Evidence-based guardrails explicitly warning against ozone generators and clarifying that ordinary houseplants do not replace mechanical HEPA filtration.
5. **Multilingual AirCare Assistant**
   - Server-side Gemini conversational assistant grounded in the user's real environmental readings and household profile, supporting English, Hindi, Spanish, French, Arabic, Mandarin, Japanese, German, and Portuguese.
   - Persistent Firestore threads and messages (`users/{uid}/chats/{chatId}/messages/{messageId}`).
6. **Sustainable Alternatives & Environmental Impact Tracker**
   - 6-category recommendation library with side-by-side habit comparison cards and Firestore bookmarks (`savedRecommendations`).
   - Deterministic, cited CO₂e calculation engine (UK DESNZ/DEFRA 2024, US EPA WARM v16, IEA 2024) showing exact formulas and assumptions, refusing to count unverified actions without sufficient quantitative inputs.
7. **Privacy-Safe Community & Settings**
   - Public `communityChallenges` (with atomic `writeBatch` join/leave `participants` subcollection) and `communityTips` without exposing email, household details, or GPS coordinates.
   - Full profile editing, language/theme/AQI alert preferences, and complete account + Firestore data deletion.

---

## Architecture & Directory Layout

```
/
├── server.ts                         # Express full-stack server (port 3000) + Vite middleware
├── server/
│   ├── airQualityProviders.ts        # OpenAQ v3 & Open-Meteo CAMS provider-adapter layer
│   └── geminiService.ts              # Server-side @google/genai (gemini-4-hydrogen) routines/chat
├── functions/                        # Deployable Firebase Cloud Functions v2 mirror
│   └── src/index.ts
├── src/
│   ├── context/AirCareContext.tsx    # Auth, Firestore subscriptions, air data, theme, toasts
│   ├── lib/
│   │   ├── firebase.ts               # Firebase SDK init + structured handleFirestoreError
│   │   ├── aqiUtils.ts               # Scale-strict US EPA & European AQI classifiers
│   │   └── emissionFactors.ts        # Cited deterministic CO2e calculation factors
│   ├── services/
│   │   ├── apiClient.ts              # Typed API client with Firebase ID token Bearer auth
│   │   └── firestoreService.ts       # Schema-synchronized Firestore CRUD & atomic batches
│   └── components/
│       ├── auth/AuthScreen.tsx
│       ├── onboarding/OnboardingFlow.tsx
│       ├── layout/AppShell.tsx
│       └── views/                    # All 9 dashboard views
├── firebase-blueprint.json           # Firestore entity & collection schema blueprint
├── firestore.rules                   # Hardened Eight-Pillars Firestore security rules
├── firestore.rules.test.ts           # Phase 0 Dirty Dozen adversarial test cases
└── firebase.json                     # Firebase Hosting, Firestore & Cloud Functions config
```

---

## Setup & Configuration

### 1. Environment Variables & Secrets
Copy `.env.example` or configure secrets in your hosting environment (`Settings > Secrets` in AI Studio):

- `GEMINI_API_KEY` *(Required for AI Planner, Indoor Personalization, Overview Suggestions, and AI Assistant)* — Kept strictly server-side.
- `OPENAQ_API_KEY` *(Optional for OpenAQ API v3 ground stations)* — Register at [explore.openaq.org](https://explore.openaq.org/register). When omitted, AirCare transparently uses live Copernicus CAMS atmospheric data via Open-Meteo and displays OpenAQ setup status.

### 2. Firebase Configuration
- `firebase-applet-config.json` is provisioned for Cloud Firestore (`ai-studio-7564e417-a966-45b0-ba58-f65bf9f6b802`) and Google Sign-In.
- **Enabling Email/Password Auth**: Google Sign-In works immediately. To also allow Email & Password sign-ups, open the Firebase Console → **Authentication → Sign-in method** and enable **Email/Password**.

### 3. Local Development & Build

```bash
npm install
npm run dev       # Starts full-stack Express + Vite dev server on http://localhost:3000
npm run build     # Builds production Vite client bundle into dist/
npm run lint      # Runs TypeScript type-checking
```

### 4. Firebase Deployment (Hosting, Rules & Cloud Functions)

```bash
# Deploy Firestore security rules
firebase deploy --only firestore:rules

# Configure Cloud Functions secrets
firebase functions:secrets:set GEMINI_API_KEY
firebase functions:secrets:set OPENAQ_API_KEY

# Build & deploy Cloud Functions + Hosting
npm run build
cd functions && npm install && npm run build && cd ..
firebase deploy
```

### 5. Security Rules Auditing & Testing

```bash
# Lint Firestore rules with @firebase/eslint-plugin-security-rules
npx eslint firestore.rules

# Verify Dirty Dozen test cases against Firebase Emulator Suite
firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"
```

> **Security Note**: Review and customize `firestore.rules` for your specific deployment requirements before sharing broadly in production.
