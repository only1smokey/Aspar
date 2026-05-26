"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  ArrowsClockwise,
  Barbell,
  Brain,
  ChartLineUp,
  FunnelSimple,
  MagnifyingGlass,
} from "@phosphor-icons/react";
import { AppShell } from "@/components/app-shell";
import { formatDateTime } from "@/components/format";
import {
  EmptyState,
  GhostButton,
  Panel,
  PrimaryButton,
  SectionTitle,
  TextInput,
  WorkStatus,
} from "@/components/ui";

type View = "overview" | "ask" | "explore" | "sync";

type HevySyncResource =
  | "workouts"
  | "routines"
  | "routine_folders"
  | "exercise_templates"
  | "body_measurements"
  | "exercise_history";

type HevyStats = {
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
  resources: Record<HevySyncResource, number>;
  ai: {
    available: boolean;
    currentModel: string;
    callsToday: number;
    failuresToday: number;
    quotaNote: string;
  };
  filters: {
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
    reps: number;
    volumeKg: number;
  }>;
  recentWorkouts: Array<{
    id: string;
    title: string;
    startTime?: string;
    volumeKg: number;
    sets: number;
  }>;
};

type SyncBootstrap = {
  syncRunId: string;
  totalWorkouts: number;
  workoutPages: number;
  pageSize: number;
};

type SyncPageResult = {
  page: number;
  pageCount: number;
  synced: number;
  totalSyncedForRun?: number;
};

type SyncHistoryResult = {
  offset: number;
  limit: number;
  totalTemplates: number;
  processedTemplates: number;
  syncedEntries: number;
};

const emptyStats: HevyStats = {
  connected: false,
  totalWorkouts: 0,
  cachedWorkouts: 0,
  filteredWorkouts: 0,
  workoutsThisWeek: 0,
  totalVolumeKg: 0,
  totalSets: 0,
  totalReps: 0,
  averageWorkoutMinutes: 0,
  resources: {
    workouts: 0,
    routines: 0,
    routine_folders: 0,
    exercise_templates: 0,
    body_measurements: 0,
    exercise_history: 0,
  },
  ai: {
    available: false,
    currentModel: "gemini-2.5-flash-lite",
    callsToday: 0,
    failuresToday: 0,
    quotaNote: "Gemini does not expose remaining credits through this app.",
  },
  filters: { exercises: [] },
  topExercises: [],
  recentWorkouts: [],
};

const referenceResources: Array<{
  resource: Exclude<HevySyncResource, "workouts" | "exercise_history">;
  label: string;
  pageSize: number;
}> = [
  { resource: "exercise_templates", label: "exercise templates", pageSize: 100 },
  { resource: "routines", label: "routines", pageSize: 10 },
  { resource: "routine_folders", label: "routine folders", pageSize: 10 },
  { resource: "body_measurements", label: "body measurements", pageSize: 10 },
];

const promptChips = [
  "Should I do Pull A or Pull B next?",
  "What changed in my last push workout?",
  "Which exercise is progressing fastest?",
  "What should I focus on this week?",
];

export default function FitnessPage() {
  const [stats, setStats] = useState<HevyStats>(emptyStats);
  const [activeView, setActiveView] = useState<View>("overview");
  const [status, setStatus] = useState("");
  const [statusDetail, setStatusDetail] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [filters, setFilters] = useState({
    from: "",
    to: "",
    exercise: "",
    query: "",
  });
  const [question, setQuestion] = useState("Should I do Pull A or Pull B next?");
  const [insight, setInsight] = useState("");
  const [insightMode, setInsightMode] = useState("");
  const [insightMeta, setInsightMeta] = useState("");

  const filtered = useMemo(
    () => Object.fromEntries(Object.entries(filters).filter(([, value]) => value.trim())),
    [filters],
  );

  async function loadStats(nextFilters = filters) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(nextFilters)) {
      if (value.trim()) {
        params.set(key, value.trim());
      }
    }

    const response = await fetch(`/api/hevy/stats?${params.toString()}`, {
      cache: "no-store",
    });
    if (response.ok) {
      setStats(await response.json());
    }
  }

  useEffect(() => {
    async function loadInitialStats() {
      const response = await fetch("/api/hevy/stats", { cache: "no-store" });
      if (response.ok) {
        setStats(await response.json());
      }
    }

    void loadInitialStats();
  }, []);

  async function syncHevy() {
    setSyncing(true);
    setActiveView("sync");
    setInsightMeta("");
    setStatus("Checking Hevy workout count");
    setStatusDetail("Using /v1/workouts/count before paging workouts.");

    try {
      const bootstrap = await postSync<SyncBootstrap>({ stage: "bootstrap" });

      for (let page = 1; page <= bootstrap.workoutPages; page += 1) {
        setStatus(`Syncing workouts ${page}/${bootstrap.workoutPages}`);
        const result = await postSync<SyncPageResult>({
          stage: "resource",
          resource: "workouts",
          page,
          pageSize: bootstrap.pageSize,
          syncRunId: bootstrap.syncRunId,
        });
        setStatusDetail(
          `${result.totalSyncedForRun ?? 0} of ${bootstrap.totalWorkouts} workouts cached.`,
        );
        await wait(320);
      }

      for (const item of referenceResources) {
        let page = 1;
        let pageCount = 1;
        do {
          setStatus(`Syncing ${item.label}`);
          const result = await postSync<SyncPageResult>({
            stage: "resource",
            resource: item.resource,
            page,
            pageSize: item.pageSize,
            syncRunId: bootstrap.syncRunId,
          });
          pageCount = result.pageCount || 1;
          setStatusDetail(`Page ${page}/${pageCount}.`);
          page += 1;
          await wait(220);
        } while (page <= pageCount);
      }

      let offset = 0;
      let totalTemplates = 1;
      do {
        setStatus("Syncing exercise history");
        const result = await postSync<SyncHistoryResult>({
          stage: "exerciseHistory",
          offset,
          limit: 4,
          syncRunId: bootstrap.syncRunId,
        });
        totalTemplates = result.totalTemplates;
        offset += result.processedTemplates;
        setStatusDetail(`${Math.min(offset, totalTemplates)} of ${totalTemplates} exercise histories.`);
        await wait(260);
      } while (offset < totalTemplates);

      setStatus("Finalizing local cache");
      await postSync({ stage: "finalize", syncRunId: bootstrap.syncRunId });
      await loadStats();
      setStatus("Sync complete");
      setStatusDetail(`${bootstrap.totalWorkouts} workouts and Hevy reference data checked.`);
    } catch {
      setStatus("Sync failed");
      setStatusDetail("Check the Hevy API key and try again.");
    } finally {
      setSyncing(false);
      window.setTimeout(() => {
        setStatus("");
        setStatusDetail("");
      }, 1800);
    }
  }

  async function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await loadStats(filters);
  }

  async function clearFilters() {
    const next = { from: "", to: "", exercise: "", query: "" };
    setFilters(next);
    await loadStats(next);
  }

  async function askAi(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    setActiveView("ask");
    setInsight("");
    setInsightMeta("");
    setStatus("Selecting relevant Hevy data");
    setStatusDetail("Only compact matching data is sent to AI.");

    const response = await fetch("/api/hevy/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, filters: filtered }),
    });

    if (response.ok) {
      const payload = await response.json();
      setInsight(payload.insight);
      setInsightMode(payload.mode);
      setInsightMeta(
        [
          payload.model ? `Model ${payload.model}` : payload.mode,
          payload.cached ? "cached" : "fresh",
          payload.contextSummary,
        ]
          .filter(Boolean)
          .join(" - "),
      );
      setStatus("AI answer ready");
      setStatusDetail("");
    } else {
      setStatus("AI help failed");
      setStatusDetail("The local Hevy readout is still available.");
    }

    window.setTimeout(() => {
      setStatus("");
      setStatusDetail("");
    }, 1200);
  }

  return (
    <AppShell>
      <section className="grid gap-3 lg:grid-cols-[1.1fr_0.9fr]">
        <Panel className="p-4 sm:p-5">
          <SectionTitle
            eyebrow="Hevy"
            title={stats.latestWorkout?.title ?? "Workout data"}
            action={
              <span
                className={`font-mono text-[10px] uppercase tracking-[0.16em] ${
                  stats.connected ? "text-[#d8ff63]" : "text-[#d17878]"
                }`}
              >
                {stats.connected ? "connected" : "not set"}
              </span>
            }
          />
          {stats.latestWorkout ? (
            <div className="mt-4 grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
              <div>
                <p className="text-sm text-[#8d9385]">
                  {stats.latestWorkout.startTime
                    ? formatDateTime(stats.latestWorkout.startTime)
                    : "No date"}
                </p>
                <div className="mt-4 grid grid-cols-3 gap-2">
                  <HeroMetric label="Volume" value={`${formatKg(stats.latestWorkout.volumeKg)}`} />
                  <HeroMetric
                    label="Duration"
                    value={formatDuration(stats.latestWorkout.durationMinutes)}
                  />
                  <HeroMetric label="Exercises" value={String(stats.latestWorkout.exerciseCount)} />
                </div>
              </div>
              <PrimaryButton onClick={() => void askAi()} className="w-full md:w-auto">
                <Brain size={16} weight="bold" />
                Ask next
              </PrimaryButton>
            </div>
          ) : (
            <EmptyState>Run a full sync to show your latest Hevy workout.</EmptyState>
          )}
        </Panel>

        <Panel>
          <SectionTitle eyebrow="Flow" title="What do you need?" />
          <div className="mt-4 grid grid-cols-2 gap-2">
            <ViewButton active={activeView === "overview"} onClick={() => setActiveView("overview")}>
              <Barbell size={17} />
              Overview
            </ViewButton>
            <ViewButton active={activeView === "ask"} onClick={() => setActiveView("ask")}>
              <Brain size={17} />
              Ask
            </ViewButton>
            <ViewButton active={activeView === "explore"} onClick={() => setActiveView("explore")}>
              <FunnelSimple size={17} />
              Explore
            </ViewButton>
            <ViewButton active={activeView === "sync"} onClick={() => setActiveView("sync")}>
              <ArrowsClockwise size={17} />
              Sync
            </ViewButton>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2">
            <SmallMetric label="Cached" value={`${stats.cachedWorkouts}/${stats.totalWorkouts}`} />
            <SmallMetric label="Week" value={String(stats.workoutsThisWeek)} />
            <SmallMetric label="Avg" value={`${stats.averageWorkoutMinutes}m`} />
          </div>
        </Panel>
      </section>

      {activeView === "overview" ? (
        <Panel>
          <SectionTitle eyebrow="Snapshot" title="Recent work" />
          <div className="mt-4 grid gap-2 md:grid-cols-3">
            {stats.recentWorkouts.slice(0, 6).map((workout) => (
              <button
                key={workout.id}
                onClick={() => {
                  setFilters((current) => ({ ...current, query: workout.title }));
                  setActiveView("explore");
                }}
                className="grid gap-2 border border-[#252a22] bg-[#080908] p-3 text-left transition duration-300 hover:border-[#3a4234]"
              >
                <span className="truncate text-sm font-semibold text-[#f5f1e8]">{workout.title}</span>
                <span className="text-xs text-[#8d9385]">
                  {workout.startTime ? formatDateTime(workout.startTime) : "No date"}
                </span>
                <span className="font-mono text-sm text-[#d8ff63]">{formatKg(workout.volumeKg)}</span>
              </button>
            ))}
          </div>
        </Panel>
      ) : null}

      {activeView === "ask" ? (
        <section className="grid items-start gap-3 lg:grid-cols-[0.8fr_1.2fr]">
          <Panel>
            <SectionTitle eyebrow="AI" title="Ask about Hevy" />
            <div className="mt-4 flex flex-wrap gap-2">
              {promptChips.map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => setQuestion(prompt)}
                  className="border border-[#252a22] bg-[#080908] px-3 py-2 text-left text-xs text-[#d9dfd1] transition duration-300 hover:border-[#d8ff63]"
                >
                  {prompt}
                </button>
              ))}
            </div>
            <form onSubmit={askAi} className="mt-4 grid gap-2">
              <textarea
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                className="min-h-24 resize-none border border-[#30352b] bg-[#080908] p-3 text-sm leading-6 text-[#f5f1e8] outline-none placeholder:text-[#697060] focus:border-[#d8ff63]"
                placeholder="Ask about next routine, progress, volume, consistency..."
              />
              <PrimaryButton disabled={!question.trim()}>
                <Brain size={16} weight="bold" />
                Ask with focused data
              </PrimaryButton>
            </form>
            <p className="mt-3 text-xs leading-5 text-[#7e8678]">
              Model: {stats.ai.currentModel}. Calls today: {stats.ai.callsToday}.
            </p>
          </Panel>

          <Panel>
            <SectionTitle eyebrow={insightMode ? `Mode: ${insightMode}` : "Answer"} title="Result" />
            {insight ? (
              <>
                <div className="mt-4 max-h-[360px] overflow-y-auto pr-1 text-sm leading-6 text-[#d9dfd1]">
                  <MarkdownText value={insight} />
                </div>
                {insightMeta ? (
                  <p className="mt-3 text-xs leading-5 text-[#7e8678]">{insightMeta}</p>
                ) : null}
              </>
            ) : (
              <EmptyState>Ask a question to get a focused answer from synced Hevy data.</EmptyState>
            )}
          </Panel>
        </section>
      ) : null}

      {activeView === "explore" ? (
        <section className="grid items-start gap-3 lg:grid-cols-[0.72fr_1.28fr]">
          <Panel>
            <SectionTitle eyebrow="Filters" title="Narrow data" />
            <form onSubmit={applyFilters} className="mt-4 grid gap-2">
              <div className="grid grid-cols-2 gap-2">
                <DateInput
                  label="From"
                  value={filters.from}
                  onChange={(value) => setFilters((current) => ({ ...current, from: value }))}
                />
                <DateInput
                  label="To"
                  value={filters.to}
                  onChange={(value) => setFilters((current) => ({ ...current, to: value }))}
                />
              </div>
              <label className="grid gap-1">
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#697060]">
                  Exercise
                </span>
                <select
                  value={filters.exercise}
                  onChange={(event) =>
                    setFilters((current) => ({ ...current, exercise: event.target.value }))
                  }
                  className="h-11 border border-[#30352b] bg-[#080908] px-3 text-sm text-[#f5f1e8] outline-none focus:border-[#d8ff63]"
                >
                  <option value="">All exercises</option>
                  {stats.filters.exercises.map((exercise) => (
                    <option key={exercise} value={exercise}>
                      {exercise}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <TextInput
                  value={filters.query}
                  onChange={(event) =>
                    setFilters((current) => ({ ...current, query: event.target.value }))
                  }
                  placeholder="Search title, note, exercise"
                />
                <PrimaryButton aria-label="Apply filters">
                  <MagnifyingGlass size={17} weight="bold" />
                </PrimaryButton>
              </div>
              <GhostButton type="button" onClick={clearFilters} className="w-full">
                Clear
              </GhostButton>
            </form>
          </Panel>

          <Panel>
            <SectionTitle eyebrow="Progress" title="Top exercises" />
            <div className="mt-4 max-h-[420px] overflow-y-auto pr-1">
              {stats.topExercises.length ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {stats.topExercises.map((exercise) => (
                    <div
                      key={exercise.title}
                      className="grid grid-cols-[1fr_auto] gap-3 border border-[#252a22] bg-[#080908] p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{exercise.title}</p>
                        <p className="mt-1 text-xs text-[#8d9385]">
                          {exercise.sets} sets - {exercise.reps} reps
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-sm text-[#d8ff63]">
                          {formatKg(exercise.volumeKg)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState>No exercise volume matches these filters.</EmptyState>
              )}
            </div>
          </Panel>
        </section>
      ) : null}

      {activeView === "sync" ? (
        <Panel>
          <SectionTitle eyebrow="Sync" title="Hevy data sources" />
          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            <Resource label="Workouts" value={stats.resources.workouts} />
            <Resource label="Routines" value={stats.resources.routines} />
            <Resource label="Folders" value={stats.resources.routine_folders} />
            <Resource label="Exercises" value={stats.resources.exercise_templates} />
            <Resource label="Body" value={stats.resources.body_measurements} />
            <Resource label="History" value={stats.resources.exercise_history} />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <PrimaryButton onClick={syncHevy} disabled={syncing || !stats.connected}>
              <ArrowsClockwise size={16} weight="bold" />
              {syncing ? "Syncing" : "Full slow sync"}
            </PrimaryButton>
            <GhostButton onClick={() => void loadStats()} disabled={syncing}>
              <ChartLineUp size={16} />
              Refresh stats
            </GhostButton>
          </div>
          <WorkStatus active={Boolean(status)} label={status} detail={statusDetail} />
          <p className="mt-3 text-xs leading-5 text-[#7e8678]">
            {stats.lastSyncedAt
              ? `Last sync ${formatDateTime(stats.lastSyncedAt)}.`
              : "No completed full sync yet."}{" "}
            Uses Hevy count, workouts, routines, folders, exercise templates, body measurements, and exercise history.
          </p>
        </Panel>
      ) : null}
    </AppShell>
  );
}

async function postSync<T>(body: unknown): Promise<T> {
  const response = await fetch("/api/hevy/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error("Hevy sync failed");
  }

  return response.json();
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function ViewButton({
  children,
  active,
  onClick,
}: {
  children: React.ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex h-11 items-center justify-center gap-2 border px-3 text-sm transition duration-300 ${
        active
          ? "border-[#d8ff63] bg-[#1b2114] text-[#f5f1e8]"
          : "border-[#252a22] bg-[#080908] text-[#8d9385] hover:border-[#3a4234] hover:text-[#f5f1e8]"
      }`}
    >
      {children}
    </button>
  );
}

function HeroMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-[#252a22] bg-[#080908] p-3">
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#697060]">
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-[#f5f1e8]">
        {value}
      </p>
    </div>
  );
}

function SmallMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-[#252a22] bg-[#080908] p-2">
      <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-[#697060]">
        {label}
      </p>
      <p className="mt-1 text-sm font-semibold text-[#f5f1e8]">{value}</p>
    </div>
  );
}

function Resource({ label, value }: { label: string; value: number }) {
  return (
    <div className="border border-[#252a22] bg-[#080908] p-3">
      <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#697060]">
        {label}
      </span>
      <span className="mt-1 block text-lg font-semibold text-[#f5f1e8]">
        {value.toLocaleString()}
      </span>
    </div>
  );
}

function DateInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="grid gap-1">
      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#697060]">
        {label}
      </span>
      <input
        type="date"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 border border-[#30352b] bg-[#080908] px-3 text-sm text-[#f5f1e8] outline-none focus:border-[#d8ff63]"
      />
    </label>
  );
}

function MarkdownText({ value }: { value: string }) {
  return (
    <div className="grid gap-2">
      {value.split(/\n+/).map((line, index) => {
        const trimmed = line.trim();

        if (!trimmed) {
          return null;
        }

        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          return (
            <p key={`${trimmed}-${index}`} className="grid grid-cols-[auto_1fr] gap-2">
              <span className="mt-2 h-1.5 w-1.5 bg-[#d8ff63]" />
              <span>{renderInline(trimmed.slice(2).trim())}</span>
            </p>
          );
        }

        return <p key={`${trimmed}-${index}`}>{renderInline(trimmed.replace(/^#+\s*/, ""))}</p>;
      })}
    </div>
  );
}

function renderInline(value: string) {
  const parts = value.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, index) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong key={`${part}-${index}`} className="font-semibold text-[#f5f1e8]">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <span key={`${part}-${index}`}>{part}</span>
    ),
  );
}

function formatKg(value: number) {
  return `${value.toLocaleString("en-US")} kg`;
}

function formatDuration(minutes?: number) {
  if (!minutes) {
    return "0m";
  }

  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours}h ${rest}m` : `${rest}m`;
}
