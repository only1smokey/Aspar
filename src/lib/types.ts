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
  suggestedEvents: SuggestedEvent[];
  createdAt: string;
  updatedAt: string;
};

export type SuggestedEvent = {
  id: string;
  title: string;
  start: string;
  end: string;
  notes?: string;
  status: "pending" | "accepted" | "dismissed";
  sourceNoteId?: string;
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
  events: Array<{
    title: string;
    start: string;
    end: string;
    notes?: string;
  }>;
};

export type Dashboard = {
  briefing: string;
  notes: Note[];
  todos: Todo[];
  events: CalendarEvent[];
  suggestedEvents: SuggestedEvent[];
  integrations: {
    gemini: boolean;
    google: boolean;
    apple: boolean;
    mongodb: boolean;
    aiBriefings: boolean;
    hevy: boolean;
  };
  settings: {
    aiBriefings: boolean;
    compactHome: boolean;
    aiTone: "direct" | "coach" | "analyst";
    aiAnswerLength: "short" | "balanced" | "detailed";
    briefingStyle: "fast" | "calm" | "detailed";
    briefingRefreshMinutes: number;
    includeFitnessInBriefings: boolean;
    cacheAiResponses: boolean;
    savedMongoUri?: string;
  };
  nextAppointment?: CalendarEvent;
};
