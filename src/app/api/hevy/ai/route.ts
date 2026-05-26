import { NextResponse } from "next/server";
import { getHevyStats } from "@/lib/hevy";
import { guardMutation, handleRouteError } from "@/lib/security";

export async function POST(request: Request) {
  const blocked = guardMutation(request, { key: "hevy:ai", limit: 8 });

  if (blocked) {
    return blocked;
  }

  try {
    const stats = await getHevyStats();

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({
        insight: buildLocalInsight(stats),
        mode: "local",
      });
    }

    // Keep this endpoint manual-only from the UI. It intentionally does not run during page loads.
    const model = (process.env.GEMINI_MODELS ?? "gemini-2.5-flash-lite")
      .split(",")[0]
      .trim();
    const gemini = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY,
        },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `You are Aspar. Give concise workout coaching from these Hevy stats. No medical claims. Mention what to focus on next. Data: ${JSON.stringify(
                    stats,
                  )}`,
                },
              ],
            },
          ],
          generationConfig: { temperature: 0.35 },
        }),
      },
    );

    if (!gemini.ok) {
      return NextResponse.json({
        insight: buildLocalInsight(stats),
        mode: "local",
      });
    }

    const payload = await gemini.json();
    return NextResponse.json({
      insight:
        payload?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ??
        buildLocalInsight(stats),
      mode: "ai",
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

function buildLocalInsight(stats: Awaited<ReturnType<typeof getHevyStats>>) {
  if (!stats.cachedWorkouts) {
    return "Sync Hevy first. Aspar needs recent workouts before it can compare volume, sets, and exercise trends.";
  }

  const top = stats.topExercises[0];
  return [
    `Cached ${stats.cachedWorkouts} workouts with ${stats.totalSets} sets and ${stats.totalVolumeKg} kg total volume.`,
    top ? `Top volume exercise: ${top.title} (${top.volumeKg} kg).` : "",
    stats.workoutsThisWeek
      ? `${stats.workoutsThisWeek} workout${stats.workoutsThisWeek === 1 ? "" : "s"} logged this week.`
      : "No workout cached for this week yet.",
  ]
    .filter(Boolean)
    .join(" ");
}
