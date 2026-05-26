import crypto from "node:crypto";
import type { Todo } from "./types";
import { getDb } from "./mongodb";

const HEVY_BASE_URL = "https://api.hevyapp.com";
const WORKOUT_PAGE_SIZE = 10;

type HevySet = {
  type?: string;
  weight_kg?: number | null;
  reps?: number | null;
  distance_meters?: number | null;
  duration_seconds?: number | null;
  rpe?: number | null;
  custom_metric?: number | null;
};

type HevyWorkout = {
  id: string;
  title?: string;
  routine_id?: string;
  description?: string;
  start_time?: string;
  end_time?: string;
  created_at?: string;
  updated_at?: string;
  exercises?: Array<{
    index?: number;
    title?: string;
    notes?: string;
    exercise_template_id?: string;
    supersets_id?: number | null;
    sets?: HevySet[];
  }>;
  syncedAt?: string;
  lastFullSyncRunId?: string;
};

type HevyPaginatedPayload = {
  page: number;
  page_count: number;
  [key: string]: unknown;
};

export type HevySyncResource =
  | "workouts"
  | "routines"
  | "routine_folders"
  | "exercise_templates"
  | "body_measurements"
  | "exercise_history";

type HevyResourceConfig = {
  path: string;
  collection: string;
  payloadKey: string;
  maxPageSize: number;
};

const RESOURCE_CONFIG: Record<HevySyncResource, HevyResourceConfig> = {
  workouts: {
    path: "/v1/workouts",
    collection: "hevyWorkouts",
    payloadKey: "workouts",
    maxPageSize: 10,
  },
  routines: {
    path: "/v1/routines",
    collection: "hevyRoutines",
    payloadKey: "routines",
    maxPageSize: 10,
  },
  routine_folders: {
    path: "/v1/routine_folders",
    collection: "hevyRoutineFolders",
    payloadKey: "routine_folders",
    maxPageSize: 10,
  },
  exercise_templates: {
    path: "/v1/exercise_templates",
    collection: "hevyExerciseTemplates",
    payloadKey: "exercise_templates",
    maxPageSize: 100,
  },
  body_measurements: {
    path: "/v1/body_measurements",
    collection: "hevyBodyMeasurements",
    payloadKey: "body_measurements",
    maxPageSize: 10,
  },
  exercise_history: {
    path: "/v1/exercise_history",
    collection: "hevyExerciseHistory",
    payloadKey: "exercise_history",
    maxPageSize: 1,
  },
};

type HevyExerciseTemplate = {
  id?: string;
  title?: string;
  type?: string;
  equipment?: string;
};

type HevyBodyMeasurement = {
  date?: string;
  weight_kg?: number | null;
};

type VolumeContext = {
  templatesById: Map<string, HevyExerciseTemplate>;
  templatesByTitle: Map<string, HevyExerciseTemplate>;
  bodyMeasurements: HevyBodyMeasurement[];
};

export type HevyStatsFilters = {
  from?: string;
  to?: string;
  exercise?: string;
  query?: string;
};

export type HevyStats = {
  connected: boolean;
  lastSyncedAt?: string;
  totalWorkouts: number;
  cachedWorkouts: number;
  filteredWorkouts: number;
  workoutsThisWeek: number;
  totalVolumeKg: number;
  totalSets: number;
  totalReps: number;
  averageWorkoutMinutes: number;
  sync?: {
    fullSyncRunId?: string;
    totalWorkoutPages?: number;
    totalWorkouts?: number;
    finalizedAt?: string;
  };
  resources: Record<HevySyncResource, number>;
  ai: {
    available: boolean;
    currentModel: string;
    callsToday: number;
    failuresToday: number;
    quotaNote: string;
  };
  filters: {
    from?: string;
    to?: string;
    exercise?: string;
    query?: string;
    exercises: string[];
  };
  latestWorkout?: {
    id: string;
    title: string;
    startTime?: string;
    durationMinutes?: number;
    exerciseCount: number;
    volumeKg: number;
  };
  topExercises: Array<{
    title: string;
    sets: number;
    volumeKg: number;
    reps: number;
  }>;
  recentWorkouts: Array<{
    id: string;
    title: string;
    startTime?: string;
    volumeKg: number;
    sets: number;
  }>;
};

export type HevySyncBootstrap = {
  syncRunId: string;
  totalWorkouts: number;
  workoutPages: number;
  pageSize: number;
  userSynced: boolean;
};

export type HevyResourceSyncResult = {
  resource: HevySyncResource;
  page: number;
  pageCount: number;
  synced: number;
  totalSyncedForRun?: number;
};

export type HevyExerciseHistorySyncResult = {
  resource: "exercise_history";
  offset: number;
  limit: number;
  totalTemplates: number;
  processedTemplates: number;
  syncedEntries: number;
};

export type HevyQuestionContext = {
  fingerprint: string;
  contextSummary: string;
  data: {
    question: string;
    filters: HevyStatsFilters;
    stats: Pick<
      HevyStats,
      | "totalWorkouts"
      | "cachedWorkouts"
      | "filteredWorkouts"
      | "workoutsThisWeek"
      | "totalVolumeKg"
      | "totalSets"
      | "totalReps"
      | "averageWorkoutMinutes"
      | "topExercises"
      | "recentWorkouts"
    >;
    matchedExercises: string[];
    workouts: Array<{
      title: string;
      startTime?: string;
      durationMinutes?: number;
      volumeKg: number;
      exercises: Array<{
        title: string;
        sets: number;
        reps: number;
        volumeKg: number;
        bestWeightKg?: number;
        bestReps?: number;
        averageRpe?: number;
      }>;
    }>;
    routines: Array<{
      title: string;
      exerciseCount: number;
      exercises: string[];
    }>;
  };
};

export function hevyConfigured() {
  return Boolean(process.env.HEVY_API_KEY);
}

async function hevyFetch<T>(path: string): Promise<T> {
  const apiKey = process.env.HEVY_API_KEY;

  if (!apiKey) {
    throw new Error("HEVY_API_KEY is not configured.");
  }

  const response = await fetch(`${HEVY_BASE_URL}${path}`, {
    headers: {
      "api-key": apiKey,
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`Hevy request failed: ${response.status}`);
  }

  return response.json();
}

export async function fetchHevyWorkout(id: string) {
  return hevyFetch<HevyWorkout>(`/v1/workouts/${encodeURIComponent(id)}`);
}

export async function bootstrapHevyFullSync(): Promise<HevySyncBootstrap> {
  const syncRunId = crypto.randomUUID();
  const now = new Date().toISOString();
  const [countPayload, userPayload] = await Promise.all([
    hevyFetch<{ workout_count?: number }>("/v1/workouts/count"),
    hevyFetch<unknown>("/v1/user/info").catch(() => null),
  ]);
  const totalWorkouts = Number(countPayload.workout_count ?? 0);
  const workoutPages = Math.max(1, Math.ceil(totalWorkouts / WORKOUT_PAGE_SIZE));
  const db = await getDb();

  if (userPayload) {
    await db.collection("hevyUserInfo").updateOne(
      { key: "userInfo" },
      {
        $set: {
          key: "userInfo",
          value: userPayload,
          syncedAt: now,
        },
      },
      { upsert: true },
    );
  }

  await db.collection("settings").updateOne(
    { key: "hevySync" },
    {
      $set: {
        key: "hevySync",
        value: {
          fullSyncRunId: syncRunId,
          fullSyncStartedAt: now,
          totalWorkouts,
          totalWorkoutPages: workoutPages,
          pageSize: WORKOUT_PAGE_SIZE,
          status: "running",
        },
      },
    },
    { upsert: true },
  );

  return {
    syncRunId,
    totalWorkouts,
    workoutPages,
    pageSize: WORKOUT_PAGE_SIZE,
    userSynced: Boolean(userPayload),
  };
}

export async function syncHevyResourcePage({
  resource,
  page,
  pageSize,
  syncRunId,
}: {
  resource: HevySyncResource;
  page: number;
  pageSize?: number;
  syncRunId?: string;
}): Promise<HevyResourceSyncResult> {
  const config = RESOURCE_CONFIG[resource];
  const safePage = Math.max(1, page);
  const safePageSize = Math.min(
    Math.max(1, pageSize ?? config.maxPageSize),
    config.maxPageSize,
  );
  const payload = await hevyFetch<HevyPaginatedPayload>(
    `${config.path}?page=${safePage}&pageSize=${safePageSize}`,
  );
  const items = Array.isArray(payload[config.payloadKey])
    ? (payload[config.payloadKey] as Array<Record<string, unknown>>)
    : [];
  const db = await getDb();
  const now = new Date().toISOString();

  if (items.length) {
    await db.collection(config.collection).bulkWrite(
      items.map((item) => {
        const key = hevyItemKey(item);
        return {
          updateOne: {
            filter: resource === "workouts" && item.id ? { id: item.id } : { _hevyKey: key },
            update: {
              $set: {
                ...item,
                _hevyKey: key,
                syncedAt: now,
                ...(syncRunId ? { lastFullSyncRunId: syncRunId } : {}),
              },
            },
            upsert: true,
          },
        };
      }),
    );
  }

  if (resource === "workouts" && syncRunId) {
    const totalSyncedForRun = await db
      .collection("hevyWorkouts")
      .countDocuments({ lastFullSyncRunId: syncRunId });
    await db.collection("settings").updateOne(
      { key: "hevySync" },
      {
        $set: {
          "value.lastWorkoutPageSynced": safePage,
          "value.syncedWorkoutsForRun": totalSyncedForRun,
          "value.updatedAt": now,
        },
      },
    );

    return {
      resource,
      page: safePage,
      pageCount: Number(payload.page_count ?? 1),
      synced: items.length,
      totalSyncedForRun,
    };
  }

  return {
    resource,
    page: safePage,
    pageCount: Number(payload.page_count ?? 1),
    synced: items.length,
  };
}

export async function syncHevyExerciseHistoryBatch({
  offset,
  limit,
  syncRunId,
}: {
  offset: number;
  limit: number;
  syncRunId?: string;
}): Promise<HevyExerciseHistorySyncResult> {
  const db = await getDb();
  const templateIds = await db
    .collection("hevyWorkouts")
    .distinct("exercises.exercise_template_id");
  const ids = templateIds
    .filter((id): id is string => typeof id === "string" && Boolean(id))
    .sort((a, b) => a.localeCompare(b));
  const selected = ids.slice(offset, offset + limit);
  const now = new Date().toISOString();
  let syncedEntries = 0;

  for (const templateId of selected) {
    const payload = await hevyFetch<{ exercise_history?: Array<Record<string, unknown>> }>(
      `/v1/exercise_history/${encodeURIComponent(templateId)}`,
    );
    const entries = Array.isArray(payload.exercise_history)
      ? payload.exercise_history
      : [];

    if (entries.length) {
      await db.collection("hevyExerciseHistory").bulkWrite(
        entries.map((entry) => {
          const key = crypto
            .createHash("sha1")
            .update(JSON.stringify(entry))
            .digest("hex");
          return {
            updateOne: {
              filter: { _hevyKey: `${templateId}:${key}` },
              update: {
                $set: {
                  ...entry,
                  _hevyKey: `${templateId}:${key}`,
                  exercise_template_id: templateId,
                  syncedAt: now,
                  ...(syncRunId ? { lastFullSyncRunId: syncRunId } : {}),
                },
              },
              upsert: true,
            },
          };
        }),
      );
      syncedEntries += entries.length;
    }
  }

  return {
    resource: "exercise_history",
    offset,
    limit,
    totalTemplates: ids.length,
    processedTemplates: selected.length,
    syncedEntries,
  };
}

export async function finalizeHevyFullSync(syncRunId: string) {
  const db = await getDb();
  const now = new Date().toISOString();
  const syncSettings = await db.collection("settings").findOne({ key: "hevySync" });
  const expectedTotal =
    typeof syncSettings?.value?.totalWorkouts === "number"
      ? syncSettings.value.totalWorkouts
      : 0;
  const syncedCount = await db
    .collection("hevyWorkouts")
    .countDocuments({ lastFullSyncRunId: syncRunId });
  const staleDeleted =
    expectedTotal > 0 && syncedCount >= expectedTotal
      ? (await db.collection("hevyWorkouts").deleteMany({
          lastFullSyncRunId: { $ne: syncRunId },
        })).deletedCount
      : 0;

  await db.collection("settings").updateOne(
    { key: "hevySync" },
    {
      $set: {
        "value.status": "complete",
        "value.lastSyncedAt": now,
        "value.finalizedAt": now,
        "value.syncedWorkoutsForRun": syncedCount,
        "value.staleDeleted": staleDeleted,
      },
    },
    { upsert: true },
  );

  return { ok: true, syncedWorkouts: syncedCount, staleDeleted };
}

export async function syncRecentHevyWorkouts(pageSize = WORKOUT_PAGE_SIZE) {
  const bootstrap = await bootstrapHevyFullSync();
  const firstPage = await syncHevyResourcePage({
    resource: "workouts",
    page: 1,
    pageSize,
    syncRunId: bootstrap.syncRunId,
  });
  await finalizeHevyFullSync(bootstrap.syncRunId);
  return firstPage.synced;
}

export async function syncHevyWorkoutById(id: string) {
  const workout = await fetchHevyWorkout(id);
  const db = await getDb();
  await db.collection("hevyWorkouts").updateOne(
    { id: workout.id },
    {
      $set: {
        ...workout,
        syncedAt: new Date().toISOString(),
      },
    },
    { upsert: true },
  );

  return workout;
}

export async function getHevyStats(filters: HevyStatsFilters = {}): Promise<HevyStats> {
  const db = await getDb();
  const [
    workouts,
    syncSettings,
    resourceCounts,
    aiUsage,
    volumeContext,
  ] = await Promise.all([
    db.collection("hevyWorkouts").find({}).sort({ start_time: -1 }).toArray(),
    db.collection("settings").findOne({ key: "hevySync" }),
    getResourceCounts(),
    getAiUsage(),
    getVolumeContext(),
  ]);

  const parsed = workouts as unknown as HevyWorkout[];
  const normalizedFilters = normalizeFilters(filters);
  const filtered = filterWorkouts(parsed, normalizedFilters);
  const now = new Date();
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  weekStart.setHours(0, 0, 0, 0);

  const exerciseMap = new Map<string, { sets: number; volumeKg: number; reps: number }>();
  let totalVolumeKg = 0;
  let totalSets = 0;
  let totalReps = 0;
  let totalMinutes = 0;
  let durationCount = 0;

  for (const workout of filtered) {
    const duration = workoutDurationMinutes(workout);
    if (duration) {
      totalMinutes += duration;
      durationCount += 1;
    }

    for (const exercise of workout.exercises ?? []) {
      const title = exercise.title ?? "Exercise";
      const aggregate = exerciseMap.get(title) ?? { sets: 0, volumeKg: 0, reps: 0 };

      for (const set of exercise.sets ?? []) {
        const reps = Number(set.reps ?? 0);
        const volume = setVolume({ set, exercise, workout, context: volumeContext });
        totalSets += 1;
        totalReps += reps;
        totalVolumeKg += volume;
        aggregate.sets += 1;
        aggregate.reps += reps;
        aggregate.volumeKg += volume;
      }

      exerciseMap.set(title, aggregate);
    }
  }

  const latest = filtered[0];
  const allExercises = Array.from(
    new Set(
      parsed.flatMap((workout) =>
        (workout.exercises ?? [])
          .map((exercise) => exercise.title)
          .filter((title): title is string => Boolean(title)),
      ),
    ),
  ).sort((a, b) => a.localeCompare(b));

  return {
    connected: hevyConfigured(),
    lastSyncedAt:
      typeof syncSettings?.value?.lastSyncedAt === "string"
        ? syncSettings.value.lastSyncedAt
        : undefined,
    totalWorkouts:
      typeof syncSettings?.value?.totalWorkouts === "number"
        ? syncSettings.value.totalWorkouts
        : parsed.length,
    cachedWorkouts: parsed.length,
    filteredWorkouts: filtered.length,
    workoutsThisWeek: filtered.filter(
      (workout) =>
        workout.start_time && new Date(workout.start_time) >= weekStart,
    ).length,
    totalVolumeKg: Math.round(totalVolumeKg),
    totalSets,
    totalReps,
    averageWorkoutMinutes: durationCount ? Math.round(totalMinutes / durationCount) : 0,
    sync: syncSettings?.value
      ? {
          fullSyncRunId:
            typeof syncSettings.value.fullSyncRunId === "string"
              ? syncSettings.value.fullSyncRunId
              : undefined,
          totalWorkoutPages:
            typeof syncSettings.value.totalWorkoutPages === "number"
              ? syncSettings.value.totalWorkoutPages
              : undefined,
          totalWorkouts:
            typeof syncSettings.value.totalWorkouts === "number"
              ? syncSettings.value.totalWorkouts
              : undefined,
          finalizedAt:
            typeof syncSettings.value.finalizedAt === "string"
              ? syncSettings.value.finalizedAt
              : undefined,
        }
      : undefined,
    resources: resourceCounts,
    ai: {
      available: Boolean(process.env.GEMINI_API_KEY),
      currentModel: getCurrentAiModel(),
      callsToday: aiUsage.calls,
      failuresToday: aiUsage.failures,
      quotaNote: "Gemini does not expose remaining credits through this app.",
    },
    filters: {
      ...normalizedFilters,
      exercises: allExercises.slice(0, 120),
    },
    latestWorkout: latest
      ? {
          id: latest.id,
          title: latest.title ?? "Workout",
          startTime: latest.start_time,
          durationMinutes: workoutDurationMinutes(latest),
          exerciseCount: latest.exercises?.length ?? 0,
          volumeKg: Math.round(workoutVolume(latest, volumeContext)),
        }
      : undefined,
    topExercises: Array.from(exerciseMap.entries())
      .map(([title, value]) => ({
        title,
        sets: value.sets,
        reps: value.reps,
        volumeKg: Math.round(value.volumeKg),
      }))
      .sort((a, b) => b.volumeKg - a.volumeKg)
      .slice(0, 10),
    recentWorkouts: filtered.slice(0, 12).map((workout) => ({
      id: workout.id,
      title: workout.title ?? "Workout",
      startTime: workout.start_time,
      volumeKg: Math.round(workoutVolume(workout, volumeContext)),
      sets: (workout.exercises ?? []).reduce(
        (count, exercise) => count + (exercise.sets?.length ?? 0),
        0,
      ),
    })),
  };
}

export async function buildHevyQuestionContext(
  question: string,
  filters: HevyStatsFilters = {},
): Promise<HevyQuestionContext> {
  const db = await getDb();
  const [stats, syncSettings, workouts, routines] = await Promise.all([
    getHevyStats(filters),
    db.collection("settings").findOne({ key: "hevySync" }),
    db.collection("hevyWorkouts").find({}).sort({ start_time: -1 }).toArray(),
    db.collection("hevyRoutines").find({}).toArray(),
  ]);
  const volumeContext = await getVolumeContext();
  const parsed = workouts as unknown as HevyWorkout[];
  const parsedRoutines = routines as Array<{
    title?: string;
    exercises?: Array<{ title?: string }>;
  }>;
  const normalizedFilters = normalizeFilters(filters);
  const questionTerms = tokenize(question);
  const filtered = filterWorkouts(parsed, normalizedFilters);
  const exerciseTitles = Array.from(
    new Set(
      filtered.flatMap((workout) =>
        (workout.exercises ?? [])
          .map((exercise) => exercise.title)
          .filter((title): title is string => Boolean(title)),
      ),
    ),
  );
  const matchedExercises = exerciseTitles.filter((title) => {
    const lower = title.toLowerCase();
    return questionTerms.some((term) => lower.includes(term)) || question.toLowerCase().includes(lower);
  });
  const wantsLatest = /\b(last|latest|recent|today|week|month)\b/i.test(question);
  const wantsTrends = /\b(progress|trend|compare|improve|stronger|volume|history)\b/i.test(question);
  const scored = filtered
    .map((workout, index) => ({
      workout,
      score: workoutScore(workout, questionTerms, matchedExercises) + Math.max(0, 8 - index),
    }))
    .filter((item) => item.score > 0 || wantsLatest || !matchedExercises.length)
    .sort((a, b) => b.score - a.score || dateValue(b.workout.start_time) - dateValue(a.workout.start_time));
  const selected = (wantsTrends ? scored.slice(0, 16) : scored.slice(0, 10)).map(
    ({ workout }) => compactWorkout(workout, matchedExercises, volumeContext),
  );
  const matchedRoutines = parsedRoutines
    .filter((routine) => routine.title && matchesQuestion(routine.title, question, questionTerms))
    .slice(0, 6)
    .map((routine) => ({
      title: routine.title ?? "Routine",
      exerciseCount: routine.exercises?.length ?? 0,
      exercises: (routine.exercises ?? [])
        .map((exercise) => exercise.title)
        .filter((title): title is string => Boolean(title))
        .slice(0, 12),
    }));
  const fingerprint = [
    syncSettings?.value?.lastSyncedAt ?? syncSettings?.value?.fullSyncStartedAt ?? "never",
    stats.cachedWorkouts,
    stats.totalWorkouts,
    stats.filteredWorkouts,
  ].join(":");
  const contextSummary = matchedExercises.length
    ? `Using ${selected.length} workouts matching ${matchedExercises.slice(0, 4).join(", ")}.`
    : `Using summary stats and ${selected.length} recent workouts.`;

  return {
    fingerprint,
    contextSummary,
    data: {
      question,
      filters: normalizedFilters,
      stats: {
        totalWorkouts: stats.totalWorkouts,
        cachedWorkouts: stats.cachedWorkouts,
        filteredWorkouts: stats.filteredWorkouts,
        workoutsThisWeek: stats.workoutsThisWeek,
        totalVolumeKg: stats.totalVolumeKg,
        totalSets: stats.totalSets,
        totalReps: stats.totalReps,
        averageWorkoutMinutes: stats.averageWorkoutMinutes,
        topExercises: stats.topExercises,
        recentWorkouts: stats.recentWorkouts.slice(0, 8),
      },
      matchedExercises,
      workouts: selected,
      routines: matchedRoutines,
    },
  };
}

export async function getFitnessSignalsForTodos(todos: Todo[]) {
  const fitnessTodos = todos.filter(
    (todo) =>
      !todo.done &&
      /\b(gym|workout|fitness|train|training|lift|run|cardio|exercise|hevy|bench|squat|deadlift)\b/i.test(
        todo.title,
      ),
  );

  if (!fitnessTodos.length || !hevyConfigured()) {
    return [];
  }

  const stats = await getHevyStats();
  if (!stats.cachedWorkouts) {
    return fitnessTodos.slice(0, 3).map((todo) => ({
      todo: todo.title,
      signal: "Hevy is connected but has no synced workout cache yet.",
    }));
  }

  return fitnessTodos.slice(0, 3).map((todo) => {
    const questionTerms = tokenize(todo.title);
    const match = stats.topExercises.find((exercise) =>
      questionTerms.some((term) => exercise.title.toLowerCase().includes(term)),
    );

    return {
      todo: todo.title,
      signal: match
        ? `${match.title}: ${match.sets} sets and ${match.volumeKg} kg in the synced data.`
        : `${stats.workoutsThisWeek} workouts this week, ${stats.cachedWorkouts} synced total.`,
    };
  });
}

function normalizeFilters(filters: HevyStatsFilters): HevyStatsFilters {
  return {
    from: cleanString(filters.from),
    to: cleanString(filters.to),
    exercise: cleanString(filters.exercise),
    query: cleanString(filters.query),
  };
}

function filterWorkouts(workouts: HevyWorkout[], filters: HevyStatsFilters) {
  const from = filters.from ? new Date(filters.from) : null;
  const to = filters.to ? endOfDay(filters.to) : null;
  const exercise = filters.exercise?.toLowerCase();
  const query = filters.query?.toLowerCase();

  return workouts.filter((workout) => {
    const started = workout.start_time ? new Date(workout.start_time) : null;

    if (from && started && started < from) {
      return false;
    }

    if (to && started && started > to) {
      return false;
    }

    if (exercise) {
      const hasExercise = (workout.exercises ?? []).some((item) =>
        item.title?.toLowerCase().includes(exercise),
      );
      if (!hasExercise) {
        return false;
      }
    }

    if (query) {
      const haystack = [
        workout.title,
        workout.description,
        ...(workout.exercises ?? []).flatMap((item) => [item.title, item.notes]),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }

    return true;
  });
}

async function getResourceCounts() {
  const db = await getDb();
  const entries = await Promise.all(
    (Object.entries(RESOURCE_CONFIG) as Array<[HevySyncResource, HevyResourceConfig]>).map(
      async ([resource, config]) =>
        [resource, await db.collection(config.collection).countDocuments()] as const,
    ),
  );

  return Object.fromEntries(entries) as Record<HevySyncResource, number>;
}

async function getVolumeContext(): Promise<VolumeContext> {
  const db = await getDb();
  const [templates, measurements] = await Promise.all([
    db.collection("hevyExerciseTemplates").find({}).toArray(),
    db.collection("hevyBodyMeasurements").find({}).sort({ date: 1 }).toArray(),
  ]);
  const typedTemplates = templates as unknown as HevyExerciseTemplate[];

  return {
    templatesById: new Map(
      typedTemplates
        .filter((template) => template.id)
        .map((template) => [String(template.id), template]),
    ),
    templatesByTitle: new Map(
      typedTemplates
        .filter((template) => template.title)
        .map((template) => [String(template.title).toLowerCase(), template]),
    ),
    bodyMeasurements: measurements as unknown as HevyBodyMeasurement[],
  };
}

async function getAiUsage() {
  const db = await getDb();
  const day = new Date().toISOString().slice(0, 10);
  const docs = await db.collection("aiUsage").find({ day }).toArray();

  return docs.reduce(
    (totals, doc) => ({
      calls: totals.calls + Number(doc.calls ?? 0),
      failures: totals.failures + Number(doc.failures ?? 0),
    }),
    { calls: 0, failures: 0 },
  );
}

function getCurrentAiModel() {
  return (process.env.GEMINI_MODELS ?? process.env.GEMINI_MODEL ?? "gemini-2.5-flash-lite")
    .split(",")[0]
    .trim();
}

function hevyItemKey(item: Record<string, unknown>) {
  if (typeof item.id === "string" || typeof item.id === "number") {
    return String(item.id);
  }

  if (typeof item.date === "string") {
    return item.date;
  }

  if (typeof item.created_at === "string") {
    return String(item.created_at);
  }

  return crypto.createHash("sha1").update(JSON.stringify(item)).digest("hex");
}

function workoutScore(
  workout: HevyWorkout,
  terms: string[],
  matchedExercises: string[],
) {
  const haystack = [
    workout.title,
    workout.description,
    ...(workout.exercises ?? []).flatMap((exercise) => [exercise.title, exercise.notes]),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  const termScore = terms.reduce(
    (score, term) => score + (haystack.includes(term) ? 4 : 0),
    0,
  );
  const exerciseScore = matchedExercises.length
    ? (workout.exercises ?? []).some((exercise) =>
        matchedExercises.includes(exercise.title ?? ""),
      )
      ? 10
      : 0
    : 0;

  return termScore + exerciseScore;
}

function matchesQuestion(title: string, question: string, terms: string[]) {
  const normalizedTitle = title.toLowerCase();
  const normalizedQuestion = question.toLowerCase();
  return (
    normalizedQuestion.includes(normalizedTitle) ||
    terms.some((term) => normalizedTitle.includes(term))
  );
}

function compactWorkout(
  workout: HevyWorkout,
  matchedExercises: string[],
  context: VolumeContext,
) {
  const matched = new Set(matchedExercises);
  const exercises = (workout.exercises ?? [])
    .filter((exercise) => !matched.size || matched.has(exercise.title ?? ""))
    .slice(0, matched.size ? 8 : 5)
    .map((exercise) => {
      let reps = 0;
      let volumeKg = 0;
      let bestWeightKg = 0;
      let bestReps = 0;
      let rpeTotal = 0;
      let rpeCount = 0;

      for (const set of exercise.sets ?? []) {
        const setReps = Number(set.reps ?? 0);
        reps += setReps;
        volumeKg += setVolume({ set, exercise, workout, context });
        const setWeight = Number(set.weight_kg ?? 0);
        bestWeightKg = Math.max(bestWeightKg, setWeight);
        bestReps = Math.max(bestReps, setReps);

        if (typeof set.rpe === "number") {
          rpeTotal += set.rpe;
          rpeCount += 1;
        }
      }

      return {
        title: exercise.title ?? "Exercise",
        sets: exercise.sets?.length ?? 0,
        reps,
        volumeKg: Math.round(volumeKg),
        bestWeightKg: bestWeightKg || undefined,
        bestReps: bestReps || undefined,
        averageRpe: rpeCount ? Math.round((rpeTotal / rpeCount) * 10) / 10 : undefined,
      };
    });

  return {
    title: workout.title ?? "Workout",
    startTime: workout.start_time,
    durationMinutes: workoutDurationMinutes(workout),
    volumeKg: Math.round(workoutVolume(workout, context)),
    exercises,
  };
}

function workoutVolume(workout: HevyWorkout, context: VolumeContext) {
  let total = 0;

  for (const exercise of workout.exercises ?? []) {
    for (const set of exercise.sets ?? []) {
      total += setVolume({ set, exercise, workout, context });
    }
  }

  return total;
}

function setVolume({
  set,
  exercise,
  workout,
  context,
}: {
  set: HevySet;
  exercise: NonNullable<HevyWorkout["exercises"]>[number];
  workout: HevyWorkout;
  context: VolumeContext;
}) {
  const reps = Number(set.reps ?? 0);

  if (!reps) {
    return 0;
  }

  if (typeof set.weight_kg === "number" && set.weight_kg > 0) {
    return reps * set.weight_kg;
  }

  const template = exercise.exercise_template_id
    ? context.templatesById.get(exercise.exercise_template_id)
    : context.templatesByTitle.get(String(exercise.title ?? "").toLowerCase());

  if (!usesBodyweightVolume(template)) {
    return 0;
  }

  const bodyweight = bodyweightForWorkout(workout, context.bodyMeasurements);
  return bodyweight ? reps * bodyweight : 0;
}

function usesBodyweightVolume(template?: HevyExerciseTemplate) {
  if (!template || template.type !== "reps_only") {
    return false;
  }

  return Boolean(template.equipment && template.equipment !== "none");
}

function bodyweightForWorkout(
  workout: HevyWorkout,
  measurements: HevyBodyMeasurement[],
) {
  const workoutTime = workout.start_time
    ? new Date(workout.start_time).getTime()
    : Date.now();
  let selected: number | undefined;

  for (const measurement of measurements) {
    if (typeof measurement.weight_kg !== "number") {
      continue;
    }

    const measurementTime = measurement.date
      ? new Date(measurement.date).getTime()
      : 0;

    if (measurementTime <= workoutTime) {
      selected = measurement.weight_kg;
    }
  }

  return selected;
}

function workoutDurationMinutes(workout: HevyWorkout) {
  if (!workout.start_time || !workout.end_time) {
    return undefined;
  }

  const minutes = Math.round(
    (new Date(workout.end_time).getTime() - new Date(workout.start_time).getTime()) /
      60_000,
  );

  return minutes > 0 ? minutes : undefined;
}

function tokenize(value: string) {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .map((term) => term.trim())
    .filter((term) => term.length > 2)
    .filter(
      (term) =>
        ![
          "the",
          "and",
          "for",
          "with",
          "about",
          "what",
          "when",
          "where",
          "workout",
          "workouts",
          "exercise",
          "hevy",
        ].includes(term),
    );
}

function cleanString(value?: string) {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, 120) : undefined;
}

function endOfDay(value: string) {
  const date = new Date(value);
  date.setHours(23, 59, 59, 999);
  return date;
}

function dateValue(value?: string) {
  return value ? new Date(value).getTime() : 0;
}
