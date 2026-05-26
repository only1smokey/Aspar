"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarPlus, CheckCircle, Circle, Plus, Sparkle, Trash, X } from "@phosphor-icons/react";
import { AppShell } from "@/components/app-shell";
import { formatDateTime } from "@/components/format";
import { EmptyState, GhostButton, Panel, PrimaryButton, SectionTitle, TextInput, WorkStatus } from "@/components/ui";
import type { Dashboard, Todo } from "@/lib/types";

const emptyDashboard: Dashboard = {
  briefing: "Loading.",
  notes: [],
  todos: [],
  events: [],
  integrations: {
    gemini: false,
    google: false,
    apple: false,
    mongodb: false,
    aiBriefings: false,
  },
  suggestedEvents: [],
};

export default function Home() {
  const [dashboard, setDashboard] = useState<Dashboard>(emptyDashboard);
  const [note, setNote] = useState("");
  const [todoTitle, setTodoTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [workStatus, setWorkStatus] = useState("");
  const [error, setError] = useState("");

  async function loadDashboard() {
    const response = await fetch("/api/dashboard", { cache: "no-store" });

    if (!response.ok) {
      setError("Could not read local data.");
      return;
    }

    setError("");
    setDashboard(await response.json());
  }

  useEffect(() => {
    void Promise.resolve().then(loadDashboard);
  }, []);

  const nextAppointment = useMemo(
    () =>
      dashboard.nextAppointment ??
      dashboard.events.find((event) => new Date(event.end) >= new Date()),
    [dashboard.events, dashboard.nextAppointment],
  );
  const openTodos = dashboard.todos.filter((todo) => !todo.done).slice(0, 5);

  async function submitNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!note.trim()) {
      return;
    }

    setBusy(true);
    setWorkStatus("Preparing note");
    window.setTimeout(() => setWorkStatus("Talking to AI or local fallback"), 300);
    window.setTimeout(() => setWorkStatus("Extracting tasks and calendar suggestions"), 1_100);
    const response = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: note, organize: true }),
    });

    if (!response.ok) {
      setError("Could not organize that note.");
      setBusy(false);
      setWorkStatus("");
      return;
    }

    setWorkStatus("Saving data");
    setNote("");
    await loadDashboard();
    setWorkStatus("Done");
    window.setTimeout(() => {
      setBusy(false);
      setWorkStatus("");
    }, 700);
  }

  async function submitTodo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!todoTitle.trim()) {
      return;
    }

    await fetch("/api/todos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: todoTitle }),
    });
    setTodoTitle("");
    loadDashboard();
  }

  async function toggleTodo(todo: Todo) {
    await fetch("/api/todos", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: todo.id, done: !todo.done }),
    });
    loadDashboard();
  }

  async function deleteTodo(id: string) {
    await fetch(`/api/todos?id=${id}`, { method: "DELETE" });
    loadDashboard();
  }

  async function handleSuggestion(id: string, action: "accept" | "dismiss") {
    await fetch("/api/suggestions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    });
    loadDashboard();
  }

  return (
    <AppShell>
      {error ? (
        <div className="border border-[#d22a2a] bg-[#2b1111] px-4 py-3 text-sm text-[#ffb8b8]">
          {error}
        </div>
      ) : null}

      <section className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <Panel className="min-h-[320px] p-5 sm:p-7">
          <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#d8ff63]">
            Now
          </p>
          <h1 className="mt-4 max-w-3xl text-5xl font-semibold leading-[0.94] tracking-[-0.06em] sm:text-7xl">
            {nextAppointment ? nextAppointment.title : "Clear board"}
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-7 text-[#b8c0b0]">
            {nextAppointment
              ? formatDateTime(nextAppointment.start)
              : "No upcoming appointment stored locally."}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/calendar"
              className="inline-flex h-11 items-center gap-2 bg-[#f5f1e8] px-4 text-sm font-semibold text-[#080908] transition duration-300 hover:bg-white"
            >
              Open calendar
              <ArrowRight size={16} weight="bold" />
            </Link>
            <Link
              href="/notes"
              className="inline-flex h-11 items-center gap-2 border border-[#30352b] px-4 text-sm text-[#d9dfd1] transition duration-300 hover:border-[#d8ff63]"
            >
              Browse memory
            </Link>
          </div>
        </Panel>

        <Panel className="p-5 sm:p-7">
          <SectionTitle eyebrow="Aspar brief" title="What matters" />
          <p className="mt-5 text-lg leading-8 text-[#d9dfd1]">{dashboard.briefing}</p>
          <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.18em] text-[#697060]">
            {dashboard.integrations.aiBriefings
              ? "AI briefing mode"
              : "Local briefing mode"}
          </p>
          <div className="mt-7 grid grid-cols-3 gap-2">
            <Metric label="Todos" value={dashboard.todos.filter((todo) => !todo.done).length} />
            <Metric label="Notes" value={dashboard.notes.length} />
            <Metric label="Events" value={dashboard.events.length} />
          </div>
        </Panel>
      </section>

      <section className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
        <Panel>
          <SectionTitle eyebrow="Quick capture" title="Add a note" />
          <form onSubmit={submitNote} className="mt-5 grid gap-3">
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              className="min-h-32 w-full resize-y border border-[#30352b] bg-[#080908] p-4 text-sm leading-6 text-[#f5f1e8] outline-none placeholder:text-[#697060] focus:border-[#d8ff63]"
              placeholder="Write naturally. Dates like tomorrow or Friday are understood."
            />
            <PrimaryButton disabled={busy} className="w-full sm:w-max">
              <Sparkle size={17} weight="fill" />
              {busy ? "Working" : "Organize"}
            </PrimaryButton>
            <WorkStatus
              active={busy}
              label={workStatus || "Working"}
              detail="This can take a moment when Gemini is checking several models."
            />
          </form>
        </Panel>

        <Panel>
          <SectionTitle eyebrow="Next actions" title="Open todos" />
          <form onSubmit={submitTodo} className="mt-5 flex gap-2">
            <TextInput
              value={todoTitle}
              onChange={(event) => setTodoTitle(event.target.value)}
              placeholder="Add a task"
              aria-label="Add todo"
            />
            <PrimaryButton aria-label="Add todo">
              <Plus size={17} weight="bold" />
            </PrimaryButton>
          </form>
          <div className="mt-4 divide-y divide-[#252a22]">
            {openTodos.length ? (
              openTodos.map((todo) => (
                <div key={todo.id} className="flex items-start gap-3 py-3">
                  <button
                    onClick={() => toggleTodo(todo)}
                    className="mt-0.5 text-[#d8ff63]"
                    aria-label="Complete todo"
                  >
                    {todo.done ? <CheckCircle size={20} weight="fill" /> : <Circle size={20} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-6 text-[#f5f1e8]">{todo.title}</p>
                    {todo.dueAt ? (
                      <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#d22a2a]">
                        {formatDateTime(todo.dueAt)}
                      </p>
                    ) : null}
                  </div>
                  <GhostButton onClick={() => deleteTodo(todo.id)} aria-label="Delete todo">
                    <Trash size={15} />
                  </GhostButton>
                </div>
              ))
            ) : (
              <EmptyState>No open todos.</EmptyState>
            )}
          </div>
        </Panel>
      </section>

      {dashboard.suggestedEvents.length ? (
        <Panel>
          <SectionTitle eyebrow="Review" title="Calendar suggestions" />
          <div className="mt-5 grid gap-3 md:grid-cols-2">
            {dashboard.suggestedEvents.map((event) => (
              <div key={event.id} className="border border-[#252a22] bg-[#080908] p-4">
                <p className="text-sm font-semibold text-[#f5f1e8]">{event.title}</p>
                <p className="mt-2 text-xs leading-5 text-[#8d9385]">
                  {formatDateTime(event.start)} to {formatDateTime(event.end)}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <PrimaryButton onClick={() => handleSuggestion(event.id, "accept")}>
                    <CalendarPlus size={16} weight="bold" />
                    Add
                  </PrimaryButton>
                  <GhostButton onClick={() => handleSuggestion(event.id, "dismiss")}>
                    <X size={16} />
                    Dismiss
                  </GhostButton>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}
    </AppShell>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="border border-[#252a22] bg-[#080908] p-3">
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#697060]">
        {label}
      </p>
      <p className="mt-2 text-3xl font-semibold tracking-[-0.05em]">{value}</p>
    </div>
  );
}
