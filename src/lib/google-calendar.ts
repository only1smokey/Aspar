import { getDb } from "./mongodb";

const TOKEN_KEY = "googleCalendarTokens";

type GoogleTokens = {
  access_token: string;
  refresh_token?: string;
  expires_at?: number;
  scope?: string;
  token_type?: string;
};

export function googleConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function googleAuthUrl() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI ??
    "http://localhost:3000/api/google/callback";

  if (!clientId) {
    throw new Error("GOOGLE_CLIENT_ID is not configured.");
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    scope: "https://www.googleapis.com/auth/calendar.events",
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function saveGoogleTokens(tokens: GoogleTokens) {
  const db = await getDb();
  await db.collection("settings").updateOne(
    { key: TOKEN_KEY },
    {
      $set: {
        key: TOKEN_KEY,
        value: tokens,
        updatedAt: new Date().toISOString(),
      },
    },
    { upsert: true },
  );
}

export async function getGoogleTokens(): Promise<GoogleTokens | null> {
  const db = await getDb();
  const doc = await db.collection("settings").findOne({ key: TOKEN_KEY });
  return (doc?.value as GoogleTokens | undefined) ?? null;
}

export async function deleteGoogleTokens() {
  const db = await getDb();
  await db.collection("settings").deleteOne({ key: TOKEN_KEY });
}

export async function exchangeGoogleCode(code: string) {
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI ??
    "http://localhost:3000/api/google/callback";

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });

  if (!response.ok) {
    throw new Error(`Google token exchange failed: ${response.status}`);
  }

  const payload = await response.json();
  await saveGoogleTokens({
    access_token: payload.access_token,
    refresh_token: payload.refresh_token,
    expires_at: Date.now() + Number(payload.expires_in ?? 0) * 1000,
    scope: payload.scope,
    token_type: payload.token_type,
  });
}

async function refreshGoogleToken(tokens: GoogleTokens) {
  if (!tokens.refresh_token) {
    return tokens;
  }

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      refresh_token: tokens.refresh_token,
      grant_type: "refresh_token",
    }),
  });

  if (!response.ok) {
    return tokens;
  }

  const payload = await response.json();
  const nextTokens = {
    ...tokens,
    access_token: payload.access_token,
    expires_at: Date.now() + Number(payload.expires_in ?? 0) * 1000,
  };
  await saveGoogleTokens(nextTokens);
  return nextTokens;
}

export async function getUsableGoogleToken() {
  const tokens = await getGoogleTokens();

  if (!tokens) {
    return null;
  }

  if (tokens.expires_at && tokens.expires_at - Date.now() < 60_000) {
    return refreshGoogleToken(tokens);
  }

  return tokens;
}

export async function createGoogleCalendarEvent(event: {
  title: string;
  start: string;
  end: string;
  notes?: string;
}) {
  const tokens = await getUsableGoogleToken();

  if (!tokens) {
    return null;
  }

  const response = await fetch(
    "https://www.googleapis.com/calendar/v3/calendars/primary/events",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokens.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        summary: event.title,
        description: event.notes,
        start: { dateTime: event.start },
        end: { dateTime: event.end },
      }),
    },
  );

  if (!response.ok) {
    throw new Error(`Google Calendar create failed: ${response.status}`);
  }

  return response.json();
}
