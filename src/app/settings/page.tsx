"use client";

import { FormEvent, useEffect, useState } from "react";
import { CalendarBlank, CheckCircle } from "@phosphor-icons/react";
import { AppShell } from "@/components/app-shell";
import { Panel, PrimaryButton, SectionTitle, TextInput } from "@/components/ui";
import type { Dashboard } from "@/lib/types";

const emptyIntegrations = {
  gemini: false,
  google: false,
  apple: false,
  mongodb: false,
  aiBriefings: false,
};

export default function SettingsPage() {
  const [integrations, setIntegrations] = useState(emptyIntegrations);
  const [appleUrl, setAppleUrl] = useState("https://caldav.icloud.com");
  const [appleUsername, setAppleUsername] = useState("");
  const [applePassword, setApplePassword] = useState("");

  async function loadSettings() {
    const response = await fetch("/api/dashboard", { cache: "no-store" });
    if (response.ok) {
      const dashboard = (await response.json()) as Dashboard;
      setIntegrations(dashboard.integrations);
    }
  }

  useEffect(() => {
    void Promise.resolve().then(loadSettings);
  }, []);

  async function submitApple(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await fetch("/api/apple", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        serverUrl: appleUrl,
        username: appleUsername,
        appPassword: applePassword,
      }),
    });
    setApplePassword("");
    loadSettings();
  }

  return (
    <AppShell>
      <section className="grid gap-5 lg:grid-cols-2">
        <Panel>
          <SectionTitle eyebrow="Status" title="Connections" />
          <div className="mt-5 grid gap-3">
            <Status label="MongoDB" active={integrations.mongodb} />
            <Status label="Gemini" active={integrations.gemini} />
            <Status label="AI briefings" active={integrations.aiBriefings} />
            <Status label="Google Calendar" active={integrations.google} />
            <Status label="Apple CalDAV" active={integrations.apple} />
          </div>
        </Panel>

        <Panel>
          <SectionTitle eyebrow="Google" title="Calendar sync" />
          {integrations.google ? (
            <div className="mt-5 flex items-center gap-3 border border-[#252a22] bg-[#080908] p-4 text-sm text-[#d9dfd1]">
              <CheckCircle size={20} weight="fill" className="text-[#d8ff63]" />
              Connected. New appointments sync to Google Calendar.
            </div>
          ) : (
            <a
              href="/api/google/connect"
              className="mt-5 inline-flex h-11 items-center gap-2 bg-[#f5f1e8] px-4 text-sm font-semibold text-[#080908] transition duration-300 hover:bg-white"
            >
              <CalendarBlank size={17} weight="bold" />
              Connect Google Calendar
            </a>
          )}
        </Panel>

        <Panel className="lg:col-span-2">
          <SectionTitle eyebrow="Apple" title="CalDAV settings" />
          <form onSubmit={submitApple} className="mt-5 grid gap-3 md:grid-cols-[1fr_1fr_1fr_auto]">
            <TextInput value={appleUrl} onChange={(event) => setAppleUrl(event.target.value)} aria-label="Apple CalDAV server" />
            <TextInput value={appleUsername} onChange={(event) => setAppleUsername(event.target.value)} placeholder="Apple ID email" aria-label="Apple ID email" />
            <TextInput type="password" value={applePassword} onChange={(event) => setApplePassword(event.target.value)} placeholder="App-specific password" aria-label="Apple app password" />
            <PrimaryButton>Save</PrimaryButton>
          </form>
        </Panel>
      </section>
    </AppShell>
  );
}

function Status({ label, active }: { label: string; active: boolean }) {
  return (
    <div className="flex items-center justify-between border border-[#252a22] bg-[#080908] p-4">
      <span className="text-sm text-[#d9dfd1]">{label}</span>
      <span className={`font-mono text-[10px] uppercase tracking-[0.16em] ${active ? "text-[#d8ff63]" : "text-[#697060]"}`}>
        {active ? "online" : "not set"}
      </span>
    </div>
  );
}
