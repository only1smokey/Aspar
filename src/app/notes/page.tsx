"use client";

import { FormEvent, useEffect, useState } from "react";
import { CalendarPlus, Sparkle, Trash, X } from "@phosphor-icons/react";
import { AppShell } from "@/components/app-shell";
import { EmptyState, GhostButton, Panel, PrimaryButton, SectionTitle, WorkStatus } from "@/components/ui";
import type { Note } from "@/lib/types";

export default function NotesPage() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [workStatus, setWorkStatus] = useState("");

  async function loadNotes() {
    const response = await fetch("/api/notes", { cache: "no-store" });
    if (response.ok) {
      setNotes(await response.json());
    }
  }

  useEffect(() => {
    void Promise.resolve().then(loadNotes);
  }, []);

  async function submitNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!body.trim()) {
      return;
    }

    setBusy(true);
    setWorkStatus("Preparing note");
    window.setTimeout(() => setWorkStatus("Talking to AI or local fallback"), 300);
    window.setTimeout(() => setWorkStatus("Finding tasks and appointments"), 1_100);
    const response = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body, organize: true }),
    });

    if (!response.ok) {
      setWorkStatus("Could not save note");
      setBusy(false);
      return;
    }

    setWorkStatus("Saving data");
    setBody("");
    await loadNotes();
    setWorkStatus("Done");
    window.setTimeout(() => {
      setBusy(false);
      setWorkStatus("");
    }, 700);
  }

  async function deleteNote(id: string) {
    await fetch(`/api/notes?id=${id}`, { method: "DELETE" });
    loadNotes();
  }

  async function handleSuggestion(id: string, action: "accept" | "dismiss") {
    await fetch("/api/suggestions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    });
    loadNotes();
  }

  return (
    <AppShell>
      <section className="grid gap-5 lg:grid-cols-[420px_1fr]">
        <Panel className="h-max">
          <SectionTitle eyebrow="Capture" title="New note" />
          <form onSubmit={submitNote} className="mt-5 grid gap-3">
            <textarea
              value={body}
              onChange={(event) => setBody(event.target.value)}
              className="min-h-64 w-full resize-y border border-[#30352b] bg-[#080908] p-4 text-sm leading-6 text-[#f5f1e8] outline-none placeholder:text-[#697060] focus:border-[#d8ff63]"
              placeholder="Write the rough version. Aspar will title, tag, summarize, and pull out dated tasks."
            />
            <PrimaryButton disabled={busy}>
              <Sparkle size={17} weight="fill" />
              {busy ? "Working" : "Organize"}
            </PrimaryButton>
            <WorkStatus
              active={busy}
              label={workStatus || "Working"}
              detail="Aspar saves the note even if AI quota is exhausted."
            />
          </form>
        </Panel>

        <Panel>
          <SectionTitle eyebrow="Memory" title="Notes" />
          <div className="mt-5 grid gap-3 xl:grid-cols-2">
            {notes.length ? (
              notes.map((note) => (
                <article key={note.id} className="border border-[#252a22] bg-[#080908] p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex flex-wrap gap-2">
                      {note.tags.map((tag) => (
                        <span key={tag} className="bg-[#1b2114] px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#d8ff63]">
                          {tag}
                        </span>
                      ))}
                    </div>
                    <GhostButton onClick={() => deleteNote(note.id)} aria-label="Delete note">
                      <Trash size={15} />
                    </GhostButton>
                  </div>
                  <h2 className="mt-4 text-xl font-semibold tracking-[-0.03em]">{note.title}</h2>
                  <p className="mt-3 text-sm leading-6 text-[#aeb7a4]">{note.summary}</p>
                  <p className="mt-4 line-clamp-5 border-t border-[#252a22] pt-4 text-sm leading-6 text-[#d9dfd1]">
                    {note.body}
                  </p>
                  {note.suggestedEvents.filter((event) => event.status === "pending").length ? (
                    <div className="mt-4 grid gap-2 border-t border-[#252a22] pt-4">
                      {note.suggestedEvents
                        .filter((event) => event.status === "pending")
                        .map((event) => (
                          <div key={event.id} className="bg-[#11150e] p-3">
                            <p className="text-sm font-semibold text-[#f5f1e8]">{event.title}</p>
                            <p className="mt-1 text-xs text-[#8d9385]">
                              {new Date(event.start).toLocaleString()} to {new Date(event.end).toLocaleString()}
                            </p>
                            <div className="mt-3 flex gap-2">
                              <PrimaryButton onClick={() => handleSuggestion(event.id, "accept")}>
                                <CalendarPlus size={16} weight="bold" />
                                Add
                              </PrimaryButton>
                              <GhostButton onClick={() => handleSuggestion(event.id, "dismiss")}>
                                <X size={16} />
                              </GhostButton>
                            </div>
                          </div>
                        ))}
                    </div>
                  ) : null}
                </article>
              ))
            ) : (
              <EmptyState>No notes yet.</EmptyState>
            )}
          </div>
        </Panel>
      </section>
    </AppShell>
  );
}
