import type { AiBrief, CalendarEvent, Note, Todo } from "./types";
import crypto from "node:crypto";
import { getDb } from "./mongodb";

const GEMINI_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models";
const DEFAULT_MODEL_POOL = [
  "gemini-2.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash",
  "gemini-3-flash",
  "gemini-3.5-flash",
];

type GeminiResult = {
  text: string;
  model: string;
};

function extractJson(text: string) {
  const cleaned = text
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");

  if (start === -1 || end === -1) {
    throw new Error("The model did not return JSON.");
  }

  return JSON.parse(cleaned.slice(start, end + 1));
}

function getTimeContext() {
  const timezone = process.env.APP_TIMEZONE ?? "Europe/Berlin";
  const now = new Date();

  return {
    nowIso: now.toISOString(),
    timezone,
    localDate: new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now),
    localTime: new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
    }).format(now),
  };
}

function localOrganizeNote(body: string): AiBrief {
  const trimmed = body.trim();
  const sentences = trimmed
    .split(/(?<=[.!?])\s+|\n+/)
    .map((item) => item.trim())
    .filter(Boolean);
  const title =
    sentences[0]?.replace(/[.!?]$/, "").slice(0, 80) || "Untitled note";
  const summary = sentences.slice(0, 2).join(" ").slice(0, 220) || trimmed;
  const lower = trimmed.toLowerCase();
  const tags = new Set<string>(["local"]);

  for (const [needle, tag] of [
    ["bank", "bank"],
    ["call", "call"],
    ["meeting", "meeting"],
    ["appointment", "appointment"],
    ["calendar", "calendar"],
    ["buy", "errand"],
    ["send", "follow-up"],
    ["email", "email"],
  ]) {
    if (lower.includes(needle)) {
      tags.add(tag);
    }
  }

  const todos = sentences
    .filter((sentence) =>
      /\b(need to|have to|todo|call|send|buy|finish|review|schedule|make an appointment|email)\b/i.test(
        sentence,
      ),
    )
    .map((sentence) => ({
      title: sentence
        .replace(/^(i\s+)?(need to|have to|todo:?)\s+/i, "")
        .replace(/[.!?]$/, "")
        .slice(0, 120),
      dueAt: inferLocalDueDate(sentence),
    }))
    .filter((todo) => todo.title)
    .slice(0, 6);
  const events = sentences
    .map((sentence) => inferLocalEvent(sentence))
    .filter((event) => event !== null)
    .slice(0, 4);

  return {
    title,
    summary,
    tags: Array.from(tags).slice(0, 6),
    todos,
    events,
  };
}

function inferLocalDate(text: string) {
  const lower = text.toLowerCase();
  const now = new Date();

  if (lower.includes("tomorrow")) {
    const date = new Date(now);
    date.setDate(date.getDate() + 1);
    date.setHours(9, 0, 0, 0);
    return date.toISOString();
  }

  if (lower.includes("today")) {
    const date = new Date(now);
    date.setHours(Math.max(now.getHours() + 1, 9), 0, 0, 0);
    return date.toISOString();
  }

  const weekdays = [
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
  ];
  const weekday = weekdays.findIndex((day) => lower.includes(day));

  if (weekday >= 0) {
    const date = new Date(now);
    const diff = (weekday - date.getDay() + 7) % 7 || 7;
    date.setDate(date.getDate() + diff);
    date.setHours(9, 0, 0, 0);
    return date.toISOString();
  }

  return undefined;
}

function inferLocalDueDate(text: string) {
  return inferLocalDate(text);
}

function inferLocalEvent(text: string) {
  if (
    !/\b(meeting|appointment|calendar|schedule|call|visit|doctor|bank)\b/i.test(
      text,
    )
  ) {
    return null;
  }

  const start = inferLocalDate(text);

  if (!start) {
    return null;
  }

  const startDate = new Date(start);
  const timeMatch = text.match(/\b([01]?\d|2[0-3])(?::([0-5]\d))?\b/);

  if (timeMatch) {
    startDate.setHours(
      Number(timeMatch[1]),
      timeMatch[2] ? Number(timeMatch[2]) : 0,
      0,
      0,
    );
  }

  const endDate = new Date(startDate);
  endDate.setHours(startDate.getHours() + 1);

  return {
    title: text.replace(/[.!?]$/, "").slice(0, 100),
    start: startDate.toISOString(),
    end: endDate.toISOString(),
    notes: "Suggested locally from note.",
  };
}

export function cacheKey(prefix: string, payload: unknown) {
  return `${prefix}:${crypto
    .createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex")}`;
}

export async function getCached<T>(key: string): Promise<T | null> {
  const db = await getDb();
  const cached = await db.collection("aiCache").findOne({
    key,
    expiresAt: { $gt: new Date() },
  });

  return (cached?.value as T | undefined) ?? null;
}

export async function setCached(key: string, value: unknown, ttlMs: number) {
  const db = await getDb();
  await db.collection("aiCache").updateOne(
    { key },
    {
      $set: {
        key,
        value,
        expiresAt: new Date(Date.now() + ttlMs),
        updatedAt: new Date().toISOString(),
      },
    },
    { upsert: true },
  );
}

function getModelPool() {
  const configured = process.env.GEMINI_MODELS ?? process.env.GEMINI_MODEL;
  const models = configured
    ?.split(",")
    .map((model) => model.trim())
    .filter(Boolean);

  return models?.length ? models : DEFAULT_MODEL_POOL;
}

function stableIndex(value: string, length: number) {
  if (!length) {
    return 0;
  }

  const hash = crypto.createHash("sha1").update(value).digest();
  return hash[0] % length;
}

function rotateModels(seed: string) {
  const models = getModelPool();
  const start = stableIndex(seed, models.length);
  return [...models.slice(start), ...models.slice(0, start)];
}

async function recordModelUse(model: string, kind: string, ok: boolean) {
  const db = await getDb();
  const day = new Date().toISOString().slice(0, 10);
  await db.collection("aiUsage").updateOne(
    { day, model, kind },
    {
      $inc: { calls: 1, failures: ok ? 0 : 1 },
      $set: { updatedAt: new Date().toISOString() },
      $setOnInsert: { day, model, kind },
    },
    { upsert: true },
  );
}

export async function callGemini({
  kind,
  seed,
  contents,
  responseJson,
  temperature,
  maxOutputTokens,
}: {
  kind: string;
  seed: string;
  contents: string;
  responseJson?: boolean;
  temperature: number;
  maxOutputTokens?: number;
}): Promise<GeminiResult> {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  let lastError = "Gemini request failed.";

  for (const model of rotateModels(`${kind}:${seed}`)) {
    try {
      const response = await fetch(`${GEMINI_ENDPOINT}/${model}:generateContent`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [{ text: contents }],
            },
          ],
          generationConfig: {
            ...(responseJson ? { responseMimeType: "application/json" } : {}),
            temperature,
            ...(maxOutputTokens ? { maxOutputTokens } : {}),
          },
        }),
      });

      if (!response.ok) {
        lastError = `${model} failed: ${response.status}`;
        await recordModelUse(model, kind, false);

        if ([400, 401, 403].includes(response.status)) {
          continue;
        }

        continue;
      }

      const payload = await response.json();
      const parts = payload?.candidates?.[0]?.content?.parts;
      const text = Array.isArray(parts)
        ? parts.map((part) => part?.text ?? "").join("")
        : "";
      await recordModelUse(model, kind, true);
      return { text, model };
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      await recordModelUse(model, kind, false);
    }
  }

  throw new Error(lastError);
}

export async function organizeNote(body: string): Promise<AiBrief> {
  const apiKey = process.env.GEMINI_API_KEY;
  const time = getTimeContext();

  if (!apiKey) {
    return localOrganizeNote(body);
  }

  const key = cacheKey("organize-note", { body, localDate: time.localDate });
  const cached = await getCached<AiBrief>(key);

  if (cached) {
    return cached;
  }

  try {
    const { text } = await callGemini({
      kind: "organize-note",
      seed: body,
      responseJson: true,
      temperature: 0.15,
      contents: `You are Aspar, a private planner assistant named after Asparuh. Today is ${time.localDate}, local time ${time.localTime}, timezone ${time.timezone}, ISO now ${time.nowIso}.

Organize this personal planner note for a local dashboard.
Return only JSON:
{
  "title": "short title",
  "summary": "one useful sentence",
  "tags": ["max 6 lowercase tags"],
  "todos": [{"title": "actionable task", "dueAt": "ISO datetime or omit"}],
  "events": [{"title": "calendar event", "start": "ISO datetime", "end": "ISO datetime", "notes": "optional"}]
}

Rules:
- Resolve relative dates like today, tomorrow, next Friday, morning, evening using the provided local date/time.
- If a task has no date, omit dueAt.
- Only create events for explicit appointments, meetings, calls, visits, or planned calendar blocks with a clear date. If time is missing but date is clear, use 09:00 local and one hour duration.
- Do not create calendar events for vague todos.
- Keep todos action-oriented and short.
- Do not invent commitments not present in the note.

Note:
${body}`,
    });
    const parsed = extractJson(text);
    const organized = {
      title: String(parsed.title ?? "Untitled note").slice(0, 100),
      summary: String(parsed.summary ?? ""),
      tags: Array.isArray(parsed.tags) ? parsed.tags.map(String).slice(0, 8) : [],
      todos: Array.isArray(parsed.todos)
        ? parsed.todos
            .map((todo: unknown) => {
              if (typeof todo === "string") {
                return { title: todo };
              }

              if (todo && typeof todo === "object") {
                const record = todo as Record<string, unknown>;
                return {
                  title: String(record.title ?? "").trim(),
                  dueAt:
                    typeof record.dueAt === "string" ? record.dueAt : undefined,
                };
              }

              return { title: "" };
            })
            .filter((todo: { title: string }) => todo.title)
            .slice(0, 8)
        : [],
      events: Array.isArray(parsed.events)
        ? parsed.events
            .map((event: unknown) => {
              if (event && typeof event === "object") {
                const record = event as Record<string, unknown>;
                return {
                  title: String(record.title ?? "").trim(),
                  start: String(record.start ?? "").trim(),
                  end: String(record.end ?? "").trim(),
                  notes:
                    typeof record.notes === "string" ? record.notes : undefined,
                };
              }

              return { title: "", start: "", end: "" };
            })
            .filter(
              (event: { title: string; start: string; end: string }) =>
                event.title && event.start && event.end,
            )
            .slice(0, 4)
        : [],
    };

    await setCached(key, organized, 1000 * 60 * 60 * 24 * 14);
    return organized;
  } catch {
    const organized = localOrganizeNote(body);
    await setCached(key, organized, 1000 * 60 * 60);
    return organized;
  }
}

export async function createBriefing(input: {
  notes: Note[];
  todos: Todo[];
  events: CalendarEvent[];
  aiBriefings?: boolean;
  fitnessSignals?: Array<{ todo: string; signal: string }>;
  aiTone?: "direct" | "coach" | "analyst";
  briefingStyle?: "fast" | "calm" | "detailed";
  briefingRefreshMinutes?: number;
}) {
  const apiKey = process.env.GEMINI_API_KEY;
  const time = getTimeContext();
  const openTodos = input.todos.filter((todo) => !todo.done);
  const upcomingEvents = input.events
    .filter((event) => new Date(event.end) >= new Date())
    .slice(0, 5);

  const fallback = [
    openTodos.length
      ? `You have ${openTodos.length} open todo${openTodos.length === 1 ? "" : "s"}.`
      : "No open todos.",
    upcomingEvents.length
      ? `Next up: ${upcomingEvents[0].title} at ${new Date(
          upcomingEvents[0].start,
        ).toLocaleString("en-GB", { timeZone: time.timezone })}.`
      : "No upcoming calendar events stored locally.",
    input.notes[0]?.summary
      ? `Latest note: ${input.notes[0].summary}`
      : "Drop a note to start building the briefing.",
    input.fitnessSignals?.[0]
      ? `Fitness context: ${input.fitnessSignals[0].signal}`
      : "",
  ].filter(Boolean).join(" ");

  const aiBriefingsEnabled = Boolean(input.aiBriefings);

  if (!apiKey || !aiBriefingsEnabled) {
    return fallback;
  }

  const refreshMinutes = Math.min(
    Math.max(input.briefingRefreshMinutes ?? 30, 5),
    240,
  );
  const compactInput = {
    now: {
      localDate: time.localDate,
      timezone: time.timezone,
      refreshBucket: Math.floor(Date.now() / (refreshMinutes * 60_000)),
    },
    notes: input.notes.slice(0, 5).map((note) => ({
      title: note.title,
      summary: note.summary,
      tags: note.tags,
      createdAt: note.createdAt,
    })),
    todos: openTodos.slice(0, 10).map((todo) => ({
      title: todo.title,
      dueAt: todo.dueAt,
    })),
    events: upcomingEvents.map((event) => ({
      title: event.title,
      start: event.start,
      end: event.end,
      source: event.source,
    })),
    fitnessSignals: input.fitnessSignals?.slice(0, 3) ?? [],
    tone: input.aiTone ?? "direct",
    style: input.briefingStyle ?? "fast",
  };
  const key = cacheKey("briefing", compactInput);
  const cached = await getCached<string>(key);

  if (cached) {
    return cached;
  }

  try {
    const { text } = await callGemini({
      kind: "briefing",
      seed: JSON.stringify(compactInput),
      temperature: 0.25,
      maxOutputTokens: 220,
      contents: `You are Aspar, a calm private planning assistant named after Asparuh. Today is ${time.localDate}, local time ${time.localTime}, timezone ${time.timezone}.

Tone setting: ${input.aiTone ?? "direct"}.
Briefing style setting: ${input.briefingStyle ?? "fast"}.

Write a fast-scan briefing in 3 short sentences. Use plain words. Keep each sentence under 18 words. Mention the next appointment by time if one exists, urgent dated todos, useful fitness context when present, and the strongest theme from recent notes. Do not say "Jarvis"; your name is Aspar.

Data:
${JSON.stringify(compactInput)}`,
    });
    const briefing = text.trim() || fallback;
    await setCached(
      key,
      briefing,
      1000 * 60 * refreshMinutes,
    );
    return briefing;
  } catch {
    return fallback;
  }
}
