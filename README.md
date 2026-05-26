# Aspar Command System

Local-first Next.js planner with Tailwind, TypeScript, MongoDB, Gemini note organization, todos, and calendar planning.

## Run locally

```powershell
npm run dev
```

Open `http://localhost:3000`.

MongoDB is expected at `mongodb://127.0.0.1:27017/planner`. On this machine the `MongoDB` Windows service was found running and set to automatic startup.

## Configure AI

Add a Gemini key in `.env.local`:

```env
GEMINI_API_KEY=your_key_here
GEMINI_MODELS=gemini-2.5-flash-lite,gemini-3.1-flash-lite,gemini-2.5-flash,gemini-3-flash,gemini-3.5-flash
ASPAR_AI_BRIEFINGS=false
APP_TIMEZONE=Europe/Berlin
```

Gemini is currently the best free fit for this app because the API key flow is simple and the free tier is generous enough for organizing personal notes. Google publishes rate limits per model, so keep the model pool configurable.

Aspar conserves free usage by:

- rotating note organization across `GEMINI_MODELS`
- falling back to the next model if one is rate-limited
- caching identical note organization for 14 days
- using a local dashboard briefing by default
- only using AI briefings when `ASPAR_AI_BRIEFINGS=true`

Aspar sends the current date, local time, and timezone with note requests so relative dates like "tomorrow" resolve correctly.

## Configure Google Calendar

Create a Google Cloud OAuth web client and set:

```env
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REDIRECT_URI=http://localhost:3000/api/google/callback
```

Enable the Google Calendar API and add the redirect URI above. Then use the "Connect Google Calendar" button in the app. New planner events will be stored locally and inserted into the primary Google Calendar when connected.

## Apple Calendar

Apple Calendar is prepared as a CalDAV settings panel. Apple commonly requires an iCloud app-specific password for third-party calendar access, so this scaffold stores the configuration locally but does not yet perform CalDAV event sync.

## Hevy

Set these in `.env.local`:

```env
HEVY_API_KEY=your_hevy_key
HEVY_WEBHOOK_TOKEN=your_local_webhook_token
```

The Fitness page syncs recent workouts manually and computes local stats without AI. Workout AI help is manual-only from the Fitness page so Gemini credits are spent only when you click `Ask AI`.

Webhook receiver:

```text
POST /api/hevy/webhook
Authorization: Bearer your_local_webhook_token
Body: { "workoutId": "..." }
```

## Start on Windows login

Build and register the startup task:

```powershell
npm run startup:register
```

That creates a Windows Scheduled Task named `Planner Command Center`. It starts MongoDB if the service exists, then starts the production Next.js server.
