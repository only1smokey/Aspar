import { ObjectId, WithId } from "mongodb";
import type { CalendarEvent, Note, SuggestedEvent, Todo } from "./types";

function idOf(value: ObjectId | string) {
  return value.toString();
}

export function serializeNote(doc: WithId<Record<string, unknown>>): Note {
  const todos = Array.isArray(doc.todos)
    ? doc.todos
        .map((todo) => {
          if (typeof todo === "string") {
            return { title: todo };
          }

          if (todo && typeof todo === "object") {
            const record = todo as Record<string, unknown>;
            return {
              title: String(record.title ?? "").trim(),
              dueAt:
                typeof record.dueAt === "string" ? record.dueAt : undefined,
            };
          }

          return { title: "" };
        })
        .filter((todo) => todo.title)
    : [];

  return {
    id: idOf(doc._id),
    body: String(doc.body ?? ""),
    title: typeof doc.title === "string" ? doc.title : undefined,
    summary: typeof doc.summary === "string" ? doc.summary : undefined,
    tags: Array.isArray(doc.tags) ? doc.tags.map(String) : [],
    todos,
    suggestedEvents: Array.isArray(doc.suggestedEvents)
      ? doc.suggestedEvents
          .map((event) => serializeEmbeddedSuggestedEvent(event))
          .filter((event) => event.title && event.start && event.end)
      : [],
    createdAt: String(doc.createdAt),
    updatedAt: String(doc.updatedAt),
  };
}

function serializeEmbeddedSuggestedEvent(value: unknown): SuggestedEvent {
  const record =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const status = ["pending", "accepted", "dismissed"].includes(
    String(record.status),
  )
    ? (record.status as SuggestedEvent["status"])
    : "pending";

  return {
    id: String(record.id ?? ""),
    title: String(record.title ?? ""),
    start: String(record.start ?? ""),
    end: String(record.end ?? ""),
    notes: typeof record.notes === "string" ? record.notes : undefined,
    status,
    sourceNoteId:
      typeof record.sourceNoteId === "string" ? record.sourceNoteId : undefined,
  };
}

export function serializeSuggestedEvent(
  doc: WithId<Record<string, unknown>>,
): SuggestedEvent {
  const status = ["pending", "accepted", "dismissed"].includes(
    String(doc.status),
  )
    ? (doc.status as SuggestedEvent["status"])
    : "pending";

  return {
    id: idOf(doc._id),
    title: String(doc.title ?? ""),
    start: String(doc.start ?? ""),
    end: String(doc.end ?? ""),
    notes: typeof doc.notes === "string" ? doc.notes : undefined,
    status,
    sourceNoteId:
      typeof doc.sourceNoteId === "string" ? doc.sourceNoteId : undefined,
  };
}

export function serializeTodo(doc: WithId<Record<string, unknown>>): Todo {
  return {
    id: idOf(doc._id),
    title: String(doc.title ?? ""),
    done: Boolean(doc.done),
    dueAt: typeof doc.dueAt === "string" ? doc.dueAt : undefined,
    sourceNoteId:
      typeof doc.sourceNoteId === "string" ? doc.sourceNoteId : undefined,
    createdAt: String(doc.createdAt),
  };
}

export function serializeEvent(
  doc: WithId<Record<string, unknown>>,
): CalendarEvent {
  const source = ["local", "google", "apple"].includes(String(doc.source))
    ? (doc.source as CalendarEvent["source"])
    : "local";

  return {
    id: idOf(doc._id),
    title: String(doc.title ?? ""),
    start: String(doc.start),
    end: String(doc.end),
    notes: typeof doc.notes === "string" ? doc.notes : undefined,
    source,
    googleEventId:
      typeof doc.googleEventId === "string" ? doc.googleEventId : undefined,
    createdAt: String(doc.createdAt),
  };
}
