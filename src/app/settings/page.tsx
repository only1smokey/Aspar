"use client";

import { FormEvent, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Barbell, CalendarBlank, CheckCircle, Database, Sparkle } from "@phosphor-icons/react";
import { AppShell } from "@/components/app-shell";
import { Panel, PrimaryButton, SectionTitle, TextInput, WorkStatus } from "@/components/ui";
import type { Dashboard } from "@/lib/types";

type Settings = {
  aiBriefings: boolean;
  compactHome: boolean;
};

const emptyIntegrations = {
  gemini: false,
  google: false,
  apple: false,
  mongodb: false,
  aiBriefings: false,
  hevy: false,
};

const defaultSettings: Settings = {
  aiBriefings: false,
  compactHome: true,
};

export default function SettingsPage() {
  const [integrations, setIntegrations] = useState(emptyIntegrations);
  const [settings, setSettings] = useState(defaultSettings);
  const [appleUrl, setAppleUrl] = useState("https://caldav.icloud.com");
  const [appleUsername, setAppleUsername] = useState("");
  const [applePassword, setApplePassword] = useState("");
  const [saving, setSaving] = useState("");

  async function loadSettings() {
    const response = await fetch("/api/dashboard", { cache: "no-store" });
    if (response.ok) {
      const dashboard = (await response.json()) as Dashboard;
      setIntegrations(dashboard.integrations);
      setSettings(dashboard.settings);
    }
  }

  useEffect(() => {
    void Promise.resolve().then(loadSettings);
  }, []);

  async function updateSetting(next: Partial<Settings>) {
    const optimistic = { ...settings, ...next };
    setSettings(optimistic);
    setSaving("Saving settings");

    const response = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    });

    if (response.ok) {
      setSettings(await response.json());
      setSaving("Saved");
    } else {
      setSaving("Save failed");
      await loadSettings();
    }

    window.setTimeout(() => setSaving(""), 900);
  }

  async function submitApple(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving("Saving Apple settings");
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
    await loadSettings();
    setSaving("Saved");
    window.setTimeout(() => setSaving(""), 900);
  }

  return (
    <AppShell>
      <section className="grid gap-3 lg:grid-cols-[0.9fr_1.1fr]">
        <Panel>
          <SectionTitle eyebrow="System" title="Live controls" />
          <div className="mt-4 grid gap-2">
            <ToggleRow
              title="AI briefings"
              description="Uses Gemini for the dashboard summary. Leave off to save quota."
              active={settings.aiBriefings}
              onChange={() => updateSetting({ aiBriefings: !settings.aiBriefings })}
            />
            <ToggleRow
              title="Compact home"
              description="Keeps dashboard cards short with internal scrolling."
              active={settings.compactHome}
              onChange={() => updateSetting({ compactHome: !settings.compactHome })}
            />
          </div>
          <WorkStatus active={Boolean(saving)} label={saving} />
        </Panel>

        <Panel>
          <SectionTitle eyebrow="Connections" title="Status" />
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <Status label="MongoDB" active={integrations.mongodb} icon={<Database size={18} />} />
            <Status label="Gemini key" active={integrations.gemini} icon={<Sparkle size={18} />} />
            <Status label="Hevy API" active={integrations.hevy} icon={<Barbell size={18} />} />
            <Status label="Google Calendar" active={integrations.google} icon={<CalendarBlank size={18} />} />
            <Status label="Apple CalDAV" active={integrations.apple} icon={<CheckCircle size={18} />} />
          </div>
        </Panel>

        <Panel>
          <SectionTitle eyebrow="Google" title="Calendar sync" />
          {integrations.google ? (
            <div className="mt-4 flex items-center gap-3 border border-[#252a22] bg-[#080908] p-3 text-sm text-[#d9dfd1]">
              <CheckCircle size={20} weight="fill" className="text-[#d8ff63]" />
              Connected. Accepted suggestions and new events sync to Google.
            </div>
          ) : (
            <a
              href="/api/google/connect"
              className="mt-4 inline-flex h-10 items-center gap-2 bg-[#f5f1e8] px-3 text-sm font-semibold text-[#080908] transition duration-300 hover:bg-white"
            >
              <CalendarBlank size={17} weight="bold" />
              Connect Google
            </a>
          )}
        </Panel>

        <Panel>
          <SectionTitle eyebrow="Hevy" title="Webhook" />
          <div className="mt-4 grid gap-2 text-sm text-[#d9dfd1]">
            <div className="border border-[#252a22] bg-[#080908] p-3">
              <p className="text-xs uppercase tracking-[0.14em] text-[#697060]">URL</p>
              <code className="mt-2 block break-all text-[#d8ff63]">
                http://localhost:3000/api/hevy/webhook
              </code>
            </div>
            <div className="border border-[#252a22] bg-[#080908] p-3">
              <p className="text-xs uppercase tracking-[0.14em] text-[#697060]">Authorization header</p>
              <code className="mt-2 block break-all text-[#d8ff63]">
                Bearer your HEVY_WEBHOOK_TOKEN
              </code>
            </div>
            <p className="text-xs leading-5 text-[#8d9385]">
              For a public Hevy webhook, expose this local app with a tunnel and use that HTTPS URL.
            </p>
          </div>
        </Panel>

        <Panel>
          <SectionTitle eyebrow="Apple" title="CalDAV" />
          <form onSubmit={submitApple} className="mt-4 grid gap-2">
            <TextInput value={appleUrl} onChange={(event) => setAppleUrl(event.target.value)} aria-label="Apple CalDAV server" />
            <TextInput value={appleUsername} onChange={(event) => setAppleUsername(event.target.value)} placeholder="Apple ID email" aria-label="Apple ID email" />
            <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
              <TextInput type="password" value={applePassword} onChange={(event) => setApplePassword(event.target.value)} placeholder="App-specific password" aria-label="Apple app password" />
              <PrimaryButton>Save</PrimaryButton>
            </div>
          </form>
        </Panel>
      </section>
    </AppShell>
  );
}

function ToggleRow({
  title,
  description,
  active,
  onChange,
}: {
  title: string;
  description: string;
  active: boolean;
  onChange: () => void;
}) {
  return (
    <button
      onClick={onChange}
      className="grid grid-cols-[1fr_auto] gap-4 border border-[#252a22] bg-[#080908] p-3 text-left transition duration-300 hover:border-[#3a4234]"
    >
      <span>
        <span className="block text-sm font-semibold text-[#f5f1e8]">{title}</span>
        <span className="mt-1 block text-xs leading-5 text-[#8d9385]">{description}</span>
      </span>
      <span
        className={`mt-1 h-6 w-11 border p-0.5 transition duration-300 ${
          active ? "border-[#d8ff63] bg-[#d8ff63]" : "border-[#30352b] bg-[#11140f]"
        }`}
      >
        <span
          className={`block h-4 w-4 bg-[#080908] transition duration-300 ${
            active ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </span>
    </button>
  );
}

function Status({
  label,
  active,
  icon,
}: {
  label: string;
  active: boolean;
  icon: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border border-[#252a22] bg-[#080908] p-3">
      <span className="flex min-w-0 items-center gap-2 text-sm text-[#d9dfd1]">
        <span className={active ? "text-[#d8ff63]" : "text-[#697060]"}>{icon}</span>
        <span className="truncate">{label}</span>
      </span>
      <span className={`font-mono text-[10px] uppercase tracking-[0.16em] ${active ? "text-[#d8ff63]" : "text-[#697060]"}`}>
        {active ? "on" : "off"}
      </span>
    </div>
  );
}
