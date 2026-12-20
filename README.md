# Beauty’T — Your Skin. Your Science. Your Beauty.

Bilingual (Persian/English, full RTL/LTR) AI-powered personalized skincare platform built with React, TypeScript, Vite PWA, Express, Drizzle ORM, Cloud SQL (PostgreSQL), Firebase Authentication, and server-side Gemini AI (`@google/genai`).

## Core Capabilities

- **Beauty’T AI Consultant**: Progressive 5-step cosmetic assessment with optional 3-angle facial photography, deterministic safety screening (pregnancy, breastfeeding, allergies, sensitivity), budget tier optimization (`Basic`, `Balanced`, `Advanced`), conversational Q&A, and OCR Ingredient Label Scanner.
- **Deterministic Scientific Engine**: Evidence-based active ingredient rules grounded in traceable references (PubMed, AAD, NICE) that LLMs cannot override.
- **Daily Routine Assistant & Smart Reminders**: Actionable morning/evening/weekly schedules with interactive step wait timers, offline completion queueing, irritation reporting + AI safety follow-up, quiet hours, and browser Web Notifications.
- **Skin Journey & Curated Shop**: Longitudinal adherence/tolerance tracking, registered product catalog with USD & Toman pricing, "Buy My Complete Routine", wishlist, cart, checkout, and Admin Dashboard.
- **PWA & Capacitor Ready**: Installable Vite PWA (`vite-plugin-pwa`) + `capacitor.config.ts` for Android APK/AAB and iOS builds from one shared codebase.

## Environment Variables

Configure via `.env` / Secrets panel:
- `GEMINI_API_KEY`: Server-side Gemini API key (never exposed to browser).
- `APP_URL`: Deployed Cloud Run / preview URL.
- `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`: Provisioned Cloud SQL PostgreSQL connection variables.

## Scripts

- `npm run dev`: Starts Express + Vite development server on port `3000`.
- `npm run build`: Builds the production SPA & PWA bundle in `dist/`.
- `npm run start`: Serves the production build via Express.
- `npm run lint`: Runs `tsc --noEmit` strict TypeScript checks.
- `npx tsx tests/scienceEngine.test.ts`: Runs deterministic safety & routine tests.
