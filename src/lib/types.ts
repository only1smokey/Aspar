export type Note = {
  id: string;
  body: string;
  title?: string;
  summary?: string;
  tags: string[];
  todos: Array<{
    title: string;
    dueAt?: string;
  }>;
  createdAt: string;
  updatedAt: string;
};

export type Todo = {
  id: string;
  title: string;
  done: boolean;
  dueAt?: string;
  sourceNoteId?: string;
  createdAt: string;
};

export type CalendarEvent = {
  id: string;
  title: string;
  start: string;
  end: string;
  notes?: string;
  source: "local" | "google" | "apple";
  googleEventId?: string;
  createdAt: string;
};

export type AiBrief = {
  title: string;
  summary: string;
  tags: string[];
  todos: Array<{
    title: string;
    dueAt?: string;
  }>;
};

export type Dashboard = {
  briefing: string;
  notes: Note[];
  todos: Todo[];
  events: CalendarEvent[];
  integrations: {
    gemini: boolean;
    google: boolean;
    apple: boolean;
    mongodb: boolean;
    aiBriefings: boolean;
  };
  nextAppointment?: CalendarEvent;
};
