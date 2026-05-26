"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { CalendarBlank, Plus, Trash } from "@phosphor-icons/react";
import { AppShell } from "@/components/app-shell";
import { formatDateTime, formatTime } from "@/components/format";
import { EmptyState, GhostButton, Panel, PrimaryButton, SectionTitle, TextInput } from "@/components/ui";
import type { CalendarEvent } from "@/lib/types";

export default function CalendarPage() {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [title, setTitle] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));

  async function loadEvents() {
    const response = await fetch("/api/events", { cache: "no-store" });
    if (response.ok) {
      setEvents(await response.json());
    }
  }

  useEffect(() => {
    void Promise.resolve().then(loadEvents);
  }, []);

  const calendarDays = useMemo(() => buildMonth(events), [events]);
  const selectedEvents = events.filter((event) => event.start.slice(0, 10) === selectedDate);
  const upcoming = events.filter((event) => new Date(event.end) >= new Date()).slice(0, 8);

  async function submitEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!title || !start || !end) {
      return;
    }

    await fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        start: new Date(start).toISOString(),
        end: new Date(end).toISOString(),
        syncGoogle: true,
      }),
    });
    setTitle("");
    setStart("");
    setEnd("");
    loadEvents();
  }

  async function deleteEvent(id: string) {
    await fetch(`/api/events?id=${id}`, { method: "DELETE" });
    loadEvents();
  }

  return (
    <AppShell>
      <section className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <Panel className="p-5">
          <SectionTitle eyebrow="Calendar" title="Month view" />
          <div className="mt-5 grid grid-cols-7 gap-px bg-[#252a22] border border-[#252a22]">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
              <div key={day} className="bg-[#10130e] p-2 text-center font-mono text-[10px] uppercase tracking-[0.14em] text-[#697060]">
                {day}
              </div>
            ))}
            {calendarDays.map((day) => (
              <button
                key={day.key}
                onClick={() => setSelectedDate(day.iso)}
                className={`min-h-24 bg-[#0d0f0b] p-2 text-left transition duration-300 hover:bg-[#151911] ${
                  day.iso === selectedDate ? "outline outline-1 outline-[#d8ff63]" : ""
                } ${day.inMonth ? "" : "opacity-35"}`}
              >
                <span className="font-mono text-xs text-[#d9dfd1]">{day.date.getDate()}</span>
                <div className="mt-2 grid gap-1">
                  {day.events.slice(0, 3).map((event) => (
                    <span key={event.id} className="truncate bg-[#1b2114] px-2 py-1 text-[11px] text-[#d8ff63]">
                      {formatTime(event.start)} {event.title}
                    </span>
                  ))}
                </div>
              </button>
            ))}
          </div>
        </Panel>

        <div className="grid content-start gap-5">
          <Panel>
            <SectionTitle
              eyebrow={selectedDate}
              title="Selected day"
              action={<CalendarBlank size={24} className="text-[#d8ff63]" />}
            />
            <div className="mt-5 grid gap-3">
              {selectedEvents.length ? (
                selectedEvents.map((event) => (
                  <EventRow key={event.id} event={event} onDelete={deleteEvent} />
                ))
              ) : (
                <EmptyState>No events on this day.</EmptyState>
              )}
            </div>
          </Panel>

          <Panel>
            <SectionTitle eyebrow="Create" title="New appointment" />
            <form onSubmit={submitEvent} className="mt-5 grid gap-3">
              <TextInput value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Title" />
              <label>
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#7e8678]">Start</span>
                <TextInput type="datetime-local" value={start} onChange={(event) => setStart(event.target.value)} />
              </label>
              <label>
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#7e8678]">End</span>
                <TextInput type="datetime-local" value={end} onChange={(event) => setEnd(event.target.value)} />
              </label>
              <PrimaryButton>
                <Plus size={16} weight="bold" />
                Add
              </PrimaryButton>
            </form>
          </Panel>

          <Panel>
            <SectionTitle eyebrow="Agenda" title="Upcoming" />
            <div className="mt-5 grid gap-3">
              {upcoming.length ? (
                upcoming.map((event) => <EventRow key={event.id} event={event} onDelete={deleteEvent} />)
              ) : (
                <EmptyState>No upcoming events.</EmptyState>
              )}
            </div>
          </Panel>
        </div>
      </section>
    </AppShell>
  );
}

function EventRow({
  event,
  onDelete,
}: {
  event: CalendarEvent;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="flex items-start gap-3 border border-[#252a22] bg-[#080908] p-3">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-[#f5f1e8]">{event.title}</p>
        <p className="mt-1 text-xs leading-5 text-[#8d9385]">
          {formatDateTime(event.start)} to {formatTime(event.end)}
        </p>
      </div>
      <GhostButton onClick={() => onDelete(event.id)} aria-label="Delete event">
        <Trash size={15} />
      </GhostButton>
    </div>
  );
}

function buildMonth(events: CalendarEvent[]) {
  const today = new Date();
  const first = new Date(today.getFullYear(), today.getMonth(), 1);
  const startOffset = (first.getDay() + 6) % 7;
  const gridStart = new Date(first);
  gridStart.setDate(first.getDate() - startOffset);

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    const iso = date.toISOString().slice(0, 10);

    return {
      key: iso,
      iso,
      date,
      inMonth: date.getMonth() === today.getMonth(),
      events: events.filter((event) => event.start.slice(0, 10) === iso),
    };
  });
}
