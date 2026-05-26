import { NextResponse } from "next/server";
import { createBriefing } from "@/lib/ai";
import { getAppSettings } from "@/lib/app-settings";
import { getGoogleTokens, googleConfigured } from "@/lib/google-calendar";
import { getFitnessSignalsForTodos, hevyConfigured } from "@/lib/hevy";
import { ensureIndexes, getDb } from "@/lib/mongodb";
import {
  serializeEvent,
  serializeNote,
  serializeSuggestedEvent,
  serializeTodo,
} from "@/lib/serializers";
import type { Dashboard } from "@/lib/types";

export async function GET() {
  await ensureIndexes();
  const db = await getDb();
  const [noteDocs, todoDocs, eventDocs, suggestionDocs, googleTokens, appleSettings, appSettings] =
    await Promise.all([
      db.collection("notes").find({}).sort({ createdAt: -1 }).limit(8).toArray(),
      db.collection("todos").find({}).sort({ done: 1, createdAt: -1 }).limit(12).toArray(),
      db.collection("events").find({}).sort({ start: 1 }).limit(8).toArray(),
      db
        .collection("suggestedEvents")
        .find({ status: "pending" })
        .sort({ start: 1 })
        .limit(6)
        .toArray(),
      getGoogleTokens(),
      db.collection("settings").findOne({ key: "appleCalDav" }),
      getAppSettings(),
    ]);

  const notes = noteDocs.map(serializeNote);
  const todos = todoDocs.map(serializeTodo);
  const events = eventDocs.map(serializeEvent);
  const suggestedEvents = suggestionDocs.map(serializeSuggestedEvent);
  const nextAppointment = events.find(
    (event) => new Date(event.end) >= new Date(),
  );
  const fitnessSignals = appSettings.includeFitnessInBriefings
    ? await getFitnessSignalsForTodos(todos)
    : [];
  const briefing = await createBriefing({
    notes,
    todos,
    events,
    aiBriefings: appSettings.aiBriefings,
    fitnessSignals,
    aiTone: appSettings.aiTone,
    briefingStyle: appSettings.briefingStyle,
    briefingRefreshMinutes: appSettings.briefingRefreshMinutes,
  });

  const dashboard: Dashboard = {
    briefing,
    notes,
    todos,
    events,
    suggestedEvents,
    integrations: {
      gemini: Boolean(process.env.GEMINI_API_KEY),
      google: googleConfigured() && Boolean(googleTokens),
      apple: Boolean(appleSettings?.value),
      mongodb: true,
      aiBriefings: appSettings.aiBriefings,
      hevy: hevyConfigured(),
    },
    settings: appSettings,
    nextAppointment,
  };

  return NextResponse.json(dashboard);
}
