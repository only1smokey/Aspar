import { getDb } from "./mongodb";

export type AppSettings = {
  aiBriefings: boolean;
  compactHome: boolean;
};

const DEFAULT_SETTINGS: AppSettings = {
  aiBriefings: false,
  compactHome: true,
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
