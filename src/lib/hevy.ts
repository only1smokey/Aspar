import { getDb } from "./mongodb";

const HEVY_BASE_URL = "https://api.hevyapp.com";

type HevyWorkout = {
  id: string;
  title?: string;
  start_time?: string;
  end_time?: string;
  created_at?: string;
  updated_at?: string;
  exercises?: Array<{
    title?: string;
    sets?: Array<{
      weight_kg?: number | null;
      reps?: number | null;
      distance_meters?: number | null;
      duration_seconds?: number | null;
    }>;
  }>;
};

export type HevyStats = {
  connected: boolean;
  lastSyncedAt?: string;
  totalWorkouts: number;
  cachedWorkouts: number;
  workoutsThisWeek: number;
  totalVolumeKg: number;
  totalSets: number;
  totalReps: number;
  latestWorkout?: {
    id: string;
    title: string;
    startTime?: string;
    exerciseCount: number;
    volumeKg: number;
  };
  topExercises: Array<{
    title: string;
    sets: number;
    volumeKg: number;
  }>;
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

export async function syncRecentHevyWorkouts(pageSize = 10) {
  const payload = await hevyFetch<{
    page: number;
    page_count: number;
    workouts: HevyWorkout[];
  }>(`/v1/workouts?page=1&pageSize=${pageSize}`);
  const db = await getDb();
  const now = new Date().toISOString();

  if (payload.workouts.length) {
    await db.collection("hevyWorkouts").bulkWrite(
      payload.workouts.map((workout) => ({
        updateOne: {
          filter: { id: workout.id },
          update: {
            $set: {
              ...workout,
              syncedAt: now,
            },
          },
          upsert: true,
        },
      })),
    );
  }

  await db.collection("settings").updateOne(
    { key: "hevySync" },
    {
      $set: {
        key: "hevySync",
        value: {
          lastSyncedAt: now,
          pageCount: payload.page_count,
        },
      },
    },
    { upsert: true },
  );

  return payload.workouts.length;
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

export async function getHevyStats(): Promise<HevyStats> {
  const db = await getDb();
  const [workouts, syncSettings] = await Promise.all([
    db
      .collection("hevyWorkouts")
      .find({})
      .sort({ start_time: -1 })
      .limit(100)
      .toArray(),
    db.collection("settings").findOne({ key: "hevySync" }),
  ]);

  const parsed = workouts as unknown as HevyWorkout[];
  const now = new Date();
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  weekStart.setHours(0, 0, 0, 0);

  const exerciseMap = new Map<string, { sets: number; volumeKg: number }>();
  let totalVolumeKg = 0;
  let totalSets = 0;
  let totalReps = 0;

  for (const workout of parsed) {
    for (const exercise of workout.exercises ?? []) {
      const title = exercise.title ?? "Exercise";
      const aggregate = exerciseMap.get(title) ?? { sets: 0, volumeKg: 0 };

      for (const set of exercise.sets ?? []) {
        const reps = Number(set.reps ?? 0);
        const weight = Number(set.weight_kg ?? 0);
        const volume = reps * weight;
        totalSets += 1;
        totalReps += reps;
        totalVolumeKg += volume;
        aggregate.sets += 1;
        aggregate.volumeKg += volume;
      }

      exerciseMap.set(title, aggregate);
    }
  }

  const latest = parsed[0];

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
    workoutsThisWeek: parsed.filter(
      (workout) =>
        workout.start_time && new Date(workout.start_time) >= weekStart,
    ).length,
    totalVolumeKg: Math.round(totalVolumeKg),
    totalSets,
    totalReps,
    latestWorkout: latest
      ? {
          id: latest.id,
          title: latest.title ?? "Workout",
          startTime: latest.start_time,
          exerciseCount: latest.exercises?.length ?? 0,
          volumeKg: Math.round(workoutVolume(latest)),
        }
      : undefined,
    topExercises: Array.from(exerciseMap.entries())
      .map(([title, value]) => ({
        title,
        sets: value.sets,
        volumeKg: Math.round(value.volumeKg),
      }))
      .sort((a, b) => b.volumeKg - a.volumeKg)
      .slice(0, 8),
  };
}

function workoutVolume(workout: HevyWorkout) {
  let total = 0;

  for (const exercise of workout.exercises ?? []) {
    for (const set of exercise.sets ?? []) {
      total += Number(set.reps ?? 0) * Number(set.weight_kg ?? 0);
    }
  }

  return total;
}
