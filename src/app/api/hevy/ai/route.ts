import { NextResponse } from "next/server";
import { z } from "zod";
import { cacheKey, callGemini, getCached, setCached } from "@/lib/ai";
import { getAppSettings } from "@/lib/app-settings";
import { buildHevyQuestionContext } from "@/lib/hevy";
import { guardMutation, handleRouteError } from "@/lib/security";

const questionSchema = z.object({
  question: z.string().trim().min(1).max(400).default("What should I focus on next?"),
  filters: z
    .object({
      from: z.string().trim().max(40).optional(),
      to: z.string().trim().max(40).optional(),
      exercise: z.string().trim().max(120).optional(),
      query: z.string().trim().max(120).optional(),
    })
    .optional(),
});

type HevyAiResponse = {
  insight: string;
  mode: "ai" | "local";
  model?: string;
  cached: boolean;
  contextSummary: string;
};

export async function POST(request: Request) {
  const blocked = guardMutation(request, { key: "hevy:ai", limit: 30 });

  if (blocked) {
    return blocked;
  }

  try {
    const input = questionSchema.parse(await request.json().catch(() => ({})));
    const [context, settings] = await Promise.all([
      buildHevyQuestionContext(input.question, input.filters),
      getAppSettings(),
    ]);
    const key = cacheKey("hevy-question", {
      version: 5,
      question: input.question,
      filters: input.filters ?? {},
      fingerprint: context.fingerprint,
      tone: settings.aiTone,
      length: settings.aiAnswerLength,
    });
    const cached = settings.cacheAiResponses
      ? await getCached<HevyAiResponse>(key)
      : null;

    if (cached) {
      return NextResponse.json({ ...cached, cached: true });
    }

    if (!process.env.GEMINI_API_KEY) {
      const response = {
        insight: buildLocalInsight(context),
        mode: "local" as const,
        cached: false,
        contextSummary: context.contextSummary,
      };
      if (settings.cacheAiResponses) {
        await setCached(key, response, 1000 * 60 * 60);
      }
      return NextResponse.json(response);
    }

    try {
      const { text, model } = await callGemini({
        kind: "hevy-question",
        seed: key,
        temperature: 0.25,
        maxOutputTokens:
          settings.aiAnswerLength === "detailed"
            ? 900
            : settings.aiAnswerLength === "balanced"
              ? 650
              : 420,
        contents: `You are Aspar, a private fitness data analyst.

Answer the user's question using only the compact Hevy data below.
Return Markdown only.
Tone setting: ${settings.aiTone}.
Length setting: ${settings.aiAnswerLength}.
Format:
- Start with a direct 1 sentence answer.
- Then ${settings.aiAnswerLength === "detailed" ? "5 to 7" : "3 to 5"} short bullets.
- Keep sentences short and easy to scan.
- No medical claims.
- If the data is insufficient, say exactly what is missing.

User question:
${input.question}

Compact data:
${JSON.stringify(context.data)}`,
      });
      const insight = text.trim();
      const fallback = buildLocalInsight(context);
      const isUsable = usableInsight(insight);
      const response = {
        insight: isUsable ? insight : fallback,
        mode: isUsable ? ("ai" as const) : ("local" as const),
        model: isUsable ? model : undefined,
        cached: false,
        contextSummary: context.contextSummary,
      };
      if (settings.cacheAiResponses) {
        await setCached(key, response, 1000 * 60 * 60 * 24 * 30);
      }
      return NextResponse.json(response);
    } catch {
      const response = {
        insight: buildLocalInsight(context),
        mode: "local" as const,
        cached: false,
        contextSummary: context.contextSummary,
      };
      if (settings.cacheAiResponses) {
        await setCached(key, response, 1000 * 60 * 30);
      }
      return NextResponse.json(response);
    }
  } catch (error) {
    return handleRouteError(error);
  }
}

function buildLocalInsight(context: Awaited<ReturnType<typeof buildHevyQuestionContext>>) {
  const { stats, workouts, routines, question } = context.data;

  if (!stats.cachedWorkouts) {
    return "Sync Hevy first. Aspar needs cached workouts before it can compare volume, sets, and exercise trends.";
  }

  const lowerQuestion = question.toLowerCase();
  const routineChoice = routines.filter((routine) =>
    lowerQuestion.includes(routine.title.toLowerCase()),
  );
  const workoutGroups = new Map<string, typeof workouts>();

  for (const workout of workouts) {
    const group = workoutGroups.get(workout.title) ?? [];
    group.push(workout);
    workoutGroups.set(workout.title, group);
  }

  if (routineChoice.length >= 2) {
    const [first, second] = routineChoice;
    const firstLatest = workoutGroups.get(first.title)?.[0];
    const secondLatest = workoutGroups.get(second.title)?.[0];
    const pick = pickRoutine(first.title, firstLatest, second.title, secondLatest);

    return [
      `${pick} looks like the better next pick from the synced data.`,
      "",
      `- ${first.title}: ${summaryForWorkout(firstLatest)}.`,
      `- ${second.title}: ${summaryForWorkout(secondLatest)}.`,
      `- ${first.title} has ${first.exerciseCount} planned exercises.`,
      `- ${second.title} has ${second.exerciseCount} planned exercises.`,
    ].join("\n");
  }

  const top = stats.topExercises[0];
  return [
    `Synced ${stats.cachedWorkouts} of ${stats.totalWorkouts} workouts.`,
    "",
    `- Filtered workouts: ${stats.filteredWorkouts}.`,
    `- Total volume: ${stats.totalVolumeKg.toLocaleString()} kg across ${stats.totalSets.toLocaleString()} sets.`,
    top ? `- Top volume exercise: ${top.title} (${top.volumeKg.toLocaleString()} kg).` : "",
    stats.workoutsThisWeek
      ? `- This week: ${stats.workoutsThisWeek} workout${stats.workoutsThisWeek === 1 ? "" : "s"}.`
      : "- This week: no synced workout yet.",
  ]
    .filter(Boolean)
    .join("\n");
}

function pickRoutine(
  firstTitle: string,
  first?: { startTime?: string; volumeKg: number },
  secondTitle?: string,
  second?: { startTime?: string; volumeKg: number },
) {
  if (!first) {
    return firstTitle;
  }

  if (!second || !secondTitle) {
    return firstTitle;
  }

  const firstTime = first.startTime ? new Date(first.startTime).getTime() : 0;
  const secondTime = second.startTime ? new Date(second.startTime).getTime() : 0;

  if (firstTime < secondTime) {
    return firstTitle;
  }

  if (secondTime < firstTime) {
    return secondTitle;
  }

  return first.volumeKg <= second.volumeKg ? firstTitle : secondTitle;
}

function summaryForWorkout(workout?: {
  startTime?: string;
  volumeKg: number;
  sets?: number;
}) {
  if (!workout) {
    return "no recent synced workout found";
  }

  const date = workout.startTime
    ? new Date(workout.startTime).toLocaleDateString("en-GB")
    : "unknown date";
  return `${date}, ${workout.volumeKg.toLocaleString()} kg`;
}

function usableInsight(value: string) {
  return value.length >= 30 && /^[A-Za-z0-9#*_>-]/.test(value) && /[.!?)]$/.test(value);
}
