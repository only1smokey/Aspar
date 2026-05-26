"use client";

import { useEffect, useState } from "react";
import { ArrowsClockwise, Barbell, Brain, Lightning } from "@phosphor-icons/react";
import { AppShell } from "@/components/app-shell";
import { formatDateTime } from "@/components/format";
import { EmptyState, GhostButton, Panel, PrimaryButton, SectionTitle, WorkStatus } from "@/components/ui";

type HevyStats = {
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

const emptyStats: HevyStats = {
  connected: false,
  totalWorkouts: 0,
  cachedWorkouts: 0,
  workoutsThisWeek: 0,
  totalVolumeKg: 0,
  totalSets: 0,
  totalReps: 0,
  topExercises: [],
};

export default function FitnessPage() {
  const [stats, setStats] = useState<HevyStats>(emptyStats);
  const [status, setStatus] = useState("");
  const [insight, setInsight] = useState("");
  const [insightMode, setInsightMode] = useState("");

  async function loadStats() {
    const response = await fetch("/api/hevy/stats", { cache: "no-store" });
    if (response.ok) {
      setStats(await response.json());
    }
  }

  useEffect(() => {
    void Promise.resolve().then(loadStats);
  }, []);

  async function syncHevy() {
    setStatus("Syncing latest workouts");
    const response = await fetch("/api/hevy/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pageSize: 10 }),
    });

    if (response.ok) {
      setStatus("Updating statistics");
      await loadStats();
      setStatus("Synced");
    } else {
      setStatus("Sync failed");
    }

    window.setTimeout(() => setStatus(""), 900);
  }

  async function askAi() {
    setInsight("");
    setStatus("Asking Aspar for workout help");
    const response = await fetch("/api/hevy/ai", { method: "POST" });

    if (response.ok) {
      const payload = await response.json();
      setInsight(payload.insight);
      setInsightMode(payload.mode);
      setStatus("Done");
    } else {
      setStatus("AI help failed");
    }

    window.setTimeout(() => setStatus(""), 900);
  }

  return (
    <AppShell>
      <section className="grid gap-3 lg:grid-cols-[0.95fr_1.05fr]">
        <Panel>
          <SectionTitle
            eyebrow="Hevy"
            title="Workout overview"
            action={
              <span className={`font-mono text-[10px] uppercase tracking-[0.16em] ${stats.connected ? "text-[#d8ff63]" : "text-[#697060]"}`}>
                {stats.connected ? "connected" : "not set"}
              </span>
            }
          />
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Metric label="Cached" value={stats.cachedWorkouts} />
            <Metric label="This week" value={stats.workoutsThisWeek} />
            <Metric label="Sets" value={stats.totalSets} />
            <Metric label="Volume kg" value={stats.totalVolumeKg} />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <PrimaryButton onClick={syncHevy}>
              <ArrowsClockwise size={16} weight="bold" />
              Sync Hevy
            </PrimaryButton>
            <GhostButton onClick={askAi}>
              <Brain size={16} />
              Ask AI
            </GhostButton>
          </div>
          <WorkStatus active={Boolean(status)} label={status} />
          {stats.lastSyncedAt ? (
            <p className="mt-3 text-xs text-[#697060]">
              Last sync {formatDateTime(stats.lastSyncedAt)}
            </p>
          ) : null}
        </Panel>

        <Panel>
          <SectionTitle eyebrow="Latest" title="Last workout" />
          {stats.latestWorkout ? (
            <div className="mt-4 border border-[#252a22] bg-[#080908] p-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xl font-semibold tracking-[-0.04em]">{stats.latestWorkout.title}</p>
                  <p className="mt-2 text-sm text-[#8d9385]">
                    {stats.latestWorkout.startTime ? formatDateTime(stats.latestWorkout.startTime) : "No date"}
                  </p>
                </div>
                <Barbell size={26} className="text-[#d8ff63]" />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Metric label="Exercises" value={stats.latestWorkout.exerciseCount} />
                <Metric label="Volume kg" value={stats.latestWorkout.volumeKg} />
              </div>
            </div>
          ) : (
            <EmptyState>Sync Hevy to show your latest workout.</EmptyState>
          )}
        </Panel>

        <Panel>
          <SectionTitle eyebrow="Progress" title="Top exercises" />
          <div className="mt-4 max-h-[340px] overflow-y-auto pr-1">
            {stats.topExercises.length ? (
              <div className="grid gap-2">
                {stats.topExercises.map((exercise) => (
                  <div key={exercise.title} className="grid grid-cols-[1fr_auto] gap-3 border border-[#252a22] bg-[#080908] p-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{exercise.title}</p>
                      <p className="mt-1 text-xs text-[#8d9385]">{exercise.sets} sets</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-sm text-[#d8ff63]">{exercise.volumeKg}</p>
                      <p className="text-[10px] uppercase tracking-[0.14em] text-[#697060]">kg</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState>No exercise volume cached yet.</EmptyState>
            )}
          </div>
        </Panel>

        <Panel>
          <SectionTitle
            eyebrow={insightMode ? `Mode: ${insightMode}` : "Manual AI"}
            title="Workout help"
            action={<Lightning size={20} className="text-[#d8ff63]" />}
          />
          {insight ? (
            <p className="mt-4 text-sm leading-6 text-[#d9dfd1]">{insight}</p>
          ) : (
            <EmptyState>
              AI is never called automatically here. Click Ask AI when you want a workout readout.
            </EmptyState>
          )}
        </Panel>
      </section>
    </AppShell>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="border border-[#252a22] bg-[#080908] p-3">
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#697060]">{label}</p>
      <p className="mt-2 text-2xl font-semibold tracking-[-0.05em]">{value.toLocaleString()}</p>
    </div>
  );
}
