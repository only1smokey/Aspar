import { getDb } from "./mongodb";

export type AppSettings = {
  aiBriefings: boolean;
  compactHome: boolean;
  aiTone: "direct" | "coach" | "analyst";
  aiAnswerLength: "short" | "balanced" | "detailed";
  briefingStyle: "fast" | "calm" | "detailed";
  briefingRefreshMinutes: number;
  includeFitnessInBriefings: boolean;
  cacheAiResponses: boolean;
  savedMongoUri?: string;
};

const DEFAULT_SETTINGS: AppSettings = {
  aiBriefings: false,
  compactHome: true,
  aiTone: "direct",
  aiAnswerLength: "short",
  briefingStyle: "fast",
  briefingRefreshMinutes: 30,
  includeFitnessInBriefings: true,
  cacheAiResponses: true,
};

export async function getAppSettings(): Promise<AppSettings> {
  const db = await getDb();
  const doc = await db.collection("settings").findOne({ key: "appSettings" });
  const value = doc?.value as Partial<AppSettings> | undefined;

  return {
    aiBriefings:
      typeof value?.aiBriefings === "boolean"
        ? value.aiBriefings
        : process.env.ASPAR_AI_BRIEFINGS === "true",
    compactHome:
      typeof value?.compactHome === "boolean"
        ? value.compactHome
        : DEFAULT_SETTINGS.compactHome,
    aiTone: isOneOf(value?.aiTone, ["direct", "coach", "analyst"])
      ? value.aiTone
      : DEFAULT_SETTINGS.aiTone,
    aiAnswerLength: isOneOf(value?.aiAnswerLength, ["short", "balanced", "detailed"])
      ? value.aiAnswerLength
      : DEFAULT_SETTINGS.aiAnswerLength,
    briefingStyle: isOneOf(value?.briefingStyle, ["fast", "calm", "detailed"])
      ? value.briefingStyle
      : DEFAULT_SETTINGS.briefingStyle,
    briefingRefreshMinutes:
      typeof value?.briefingRefreshMinutes === "number"
        ? Math.min(Math.max(value.briefingRefreshMinutes, 5), 240)
        : DEFAULT_SETTINGS.briefingRefreshMinutes,
    includeFitnessInBriefings:
      typeof value?.includeFitnessInBriefings === "boolean"
        ? value.includeFitnessInBriefings
        : DEFAULT_SETTINGS.includeFitnessInBriefings,
    cacheAiResponses:
      typeof value?.cacheAiResponses === "boolean"
        ? value.cacheAiResponses
        : DEFAULT_SETTINGS.cacheAiResponses,
    savedMongoUri:
      typeof value?.savedMongoUri === "string" ? value.savedMongoUri : undefined,
  };
}

export async function updateAppSettings(settings: Partial<AppSettings>) {
  const current = await getAppSettings();
  const next = { ...current, ...settings };
  const db = await getDb();

  await db.collection("settings").updateOne(
    { key: "appSettings" },
    {
      $set: {
        key: "appSettings",
        value: next,
        updatedAt: new Date().toISOString(),
      },
    },
    { upsert: true },
  );

  return next;
}

function isOneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
): value is T {
  return typeof value === "string" && allowed.includes(value as T);
}
