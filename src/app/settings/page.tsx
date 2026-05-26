"use client";

import { FormEvent, useEffect, useState } from "react";
import type { ReactNode } from "react";
import {
  Barbell,
  Brain,
  CalendarBlank,
  CheckCircle,
  Database,
  GearSix,
  LinkBreak,
  Sparkle,
} from "@phosphor-icons/react";
import { AppShell } from "@/components/app-shell";
import {
  GhostButton,
  Panel,
  PrimaryButton,
  SectionTitle,
  TextInput,
  WorkStatus,
} from "@/components/ui";
import type { Dashboard } from "@/lib/types";

type Settings = Dashboard["settings"];
type Tab = "ai" | "connections" | "calendar" | "system";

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
  aiTone: "direct",
  aiAnswerLength: "short",
  briefingStyle: "fast",
  briefingRefreshMinutes: 30,
  includeFitnessInBriefings: true,
  cacheAiResponses: true,
};

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<Tab>("ai");
  const [integrations, setIntegrations] = useState(emptyIntegrations);
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [mongoUri, setMongoUri] = useState("");
  const [appleUrl, setAppleUrl] = useState("https://caldav.icloud.com");
  const [appleUsername, setAppleUsername] = useState("");
  const [applePassword, setApplePassword] = useState("");
  const [saving, setSaving] = useState("");

  async function loadSettings() {
    const response = await fetch("/api/dashboard", { cache: "no-store" });
    if (response.ok) {
      const dashboard = (await response.json()) as Dashboard;
      setIntegrations(dashboard.integrations);
      setSettings({ ...defaultSettings, ...dashboard.settings });
      setMongoUri(dashboard.settings.savedMongoUri ?? "");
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
      const saved = await response.json();
      setSettings({ ...defaultSettings, ...saved });
      setSaving("Saved");
    } else {
      setSaving("Save failed");
      await loadSettings();
    }

    window.setTimeout(() => setSaving(""), 900);
  }

  async function submitMongo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await updateSetting({ savedMongoUri: mongoUri.trim() || undefined });
  }

  async function submitApple(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving("Saving Apple");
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

  async function unlinkGoogle() {
    setSaving("Unlinking Google");
    await fetch("/api/google/connect", { method: "DELETE" });
    await loadSettings();
    setSaving("Google unlinked");
    window.setTimeout(() => setSaving(""), 900);
  }

  async function unlinkApple() {
    setSaving("Unlinking Apple");
    await fetch("/api/apple", { method: "DELETE" });
    await loadSettings();
    setSaving("Apple unlinked");
    window.setTimeout(() => setSaving(""), 900);
  }

  return (
    <AppShell>
      <section className="grid gap-3 lg:grid-cols-[0.72fr_1.28fr]">
        <Panel>
          <SectionTitle eyebrow="Settings" title="Control center" />
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-1">
            <TabButton active={activeTab === "ai"} onClick={() => setActiveTab("ai")}>
              <Brain size={17} />
              AI
            </TabButton>
            <TabButton
              active={activeTab === "connections"}
              onClick={() => setActiveTab("connections")}
            >
              <Database size={17} />
              Links
            </TabButton>
            <TabButton
              active={activeTab === "calendar"}
              onClick={() => setActiveTab("calendar")}
            >
              <CalendarBlank size={17} />
              Calendar
            </TabButton>
            <TabButton
              active={activeTab === "system"}
              onClick={() => setActiveTab("system")}
            >
              <GearSix size={17} />
              System
            </TabButton>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Status label="MongoDB" active={integrations.mongodb} icon={<Database size={18} />} />
            <Status label="Gemini" active={integrations.gemini} icon={<Sparkle size={18} />} />
            <Status label="Hevy" active={integrations.hevy} icon={<Barbell size={18} />} />
            <Status
              label="Google"
              active={integrations.google}
              icon={<CalendarBlank size={18} />}
            />
          </div>
          <WorkStatus active={Boolean(saving)} label={saving} />
        </Panel>

        {activeTab === "ai" ? (
          <Panel>
            <SectionTitle eyebrow="AI behavior" title="Replies and briefings" />
            <div className="mt-4 grid gap-2">
              <ToggleRow
                title="AI briefings"
                description="Use Gemini for the Now summary."
                active={settings.aiBriefings}
                onChange={() => updateSetting({ aiBriefings: !settings.aiBriefings })}
              />
              <ToggleRow
                title="Fitness context"
                description="Let fitness todos use synced Hevy signals."
                active={settings.includeFitnessInBriefings}
                onChange={() =>
                  updateSetting({
                    includeFitnessInBriefings: !settings.includeFitnessInBriefings,
                  })
                }
              />
              <ToggleRow
                title="Cache AI answers"
                description="Reuse answers until source data changes."
                active={settings.cacheAiResponses}
                onChange={() => updateSetting({ cacheAiResponses: !settings.cacheAiResponses })}
              />
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-3">
              <SelectField
                label="Tone"
                value={settings.aiTone}
                onChange={(value) =>
                  updateSetting({ aiTone: value as Settings["aiTone"] })
                }
                options={[
                  ["direct", "Direct"],
                  ["coach", "Coach"],
                  ["analyst", "Analyst"],
                ]}
              />
              <SelectField
                label="Answer length"
                value={settings.aiAnswerLength}
                onChange={(value) =>
                  updateSetting({
                    aiAnswerLength: value as Settings["aiAnswerLength"],
                  })
                }
                options={[
                  ["short", "Short"],
                  ["balanced", "Balanced"],
                  ["detailed", "Detailed"],
                ]}
              />
              <SelectField
                label="Briefing style"
                value={settings.briefingStyle}
                onChange={(value) =>
                  updateSetting({
                    briefingStyle: value as Settings["briefingStyle"],
                  })
                }
                options={[
                  ["fast", "Fast"],
                  ["calm", "Calm"],
                  ["detailed", "Detailed"],
                ]}
              />
            </div>
            <label className="mt-4 grid gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#697060]">
                Briefing refresh minutes
              </span>
              <input
                type="number"
                min={5}
                max={240}
                value={settings.briefingRefreshMinutes}
                onChange={(event) =>
                  updateSetting({
                    briefingRefreshMinutes: Number(event.target.value),
                  })
                }
                className="h-11 border border-[#30352b] bg-[#080908] px-3 text-sm text-[#f5f1e8] outline-none focus:border-[#d8ff63]"
              />
            </label>
          </Panel>
        ) : null}

        {activeTab === "connections" ? (
          <Panel>
            <SectionTitle eyebrow="Connections" title="Manage links" />
            <div className="mt-4 grid gap-3">
              <ConnectionRow
                title="Google Calendar"
                active={integrations.google}
                icon={<CalendarBlank size={19} />}
                action={
                  integrations.google ? (
                    <GhostButton onClick={unlinkGoogle}>
                      <LinkBreak size={16} />
                      Unlink
                    </GhostButton>
                  ) : (
                    <a
                      href="/api/google/connect"
                      className="inline-flex h-10 items-center gap-2 bg-[#f5f1e8] px-3 text-sm font-semibold text-[#080908] transition duration-300 hover:bg-white"
                    >
                      <CalendarBlank size={17} weight="bold" />
                      Link
                    </a>
                  )
                }
              />
              <ConnectionRow
                title="Hevy API"
                active={integrations.hevy}
                icon={<Barbell size={19} />}
                detail="Edit HEVY_API_KEY in .env.local."
              />
              <ConnectionRow
                title="Gemini"
                active={integrations.gemini}
                icon={<Sparkle size={19} />}
                detail="Edit GEMINI_API_KEY in .env.local."
              />
            </div>
          </Panel>
        ) : null}

        {activeTab === "calendar" ? (
          <Panel>
            <SectionTitle eyebrow="Calendar" title="Apple CalDAV" />
            {integrations.apple ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border border-[#252a22] bg-[#080908] p-3">
                <span className="flex items-center gap-2 text-sm text-[#d9dfd1]">
                  <CheckCircle size={20} weight="fill" className="text-[#d8ff63]" />
                  Apple saved
                </span>
                <GhostButton onClick={unlinkApple}>
                  <LinkBreak size={16} />
                  Unlink
                </GhostButton>
              </div>
            ) : null}
            <form onSubmit={submitApple} className="mt-4 grid gap-2">
              <TextInput
                value={appleUrl}
                onChange={(event) => setAppleUrl(event.target.value)}
                aria-label="Apple CalDAV server"
              />
              <TextInput
                value={appleUsername}
                onChange={(event) => setAppleUsername(event.target.value)}
                placeholder="Apple ID email"
                aria-label="Apple ID email"
              />
              <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                <TextInput
                  type="password"
                  value={applePassword}
                  onChange={(event) => setApplePassword(event.target.value)}
                  placeholder="App-specific password"
                  aria-label="Apple app password"
                />
                <PrimaryButton>Save</PrimaryButton>
              </div>
            </form>
          </Panel>
        ) : null}

        {activeTab === "system" ? (
          <Panel>
            <SectionTitle eyebrow="System" title="Layout and data" />
            <div className="mt-4 grid gap-2">
              <ToggleRow
                title="Compact home"
                description="Short dashboard panels with internal scrolling."
                active={settings.compactHome}
                onChange={() => updateSetting({ compactHome: !settings.compactHome })}
              />
            </div>
            <form onSubmit={submitMongo} className="mt-4 grid gap-2">
              <label className="grid gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#697060]">
                  MongoDB URI
                </span>
                <textarea
                  value={mongoUri}
                  onChange={(event) => setMongoUri(event.target.value)}
                  className="min-h-24 resize-none border border-[#30352b] bg-[#080908] p-3 text-sm leading-6 text-[#f5f1e8] outline-none placeholder:text-[#697060] focus:border-[#d8ff63]"
                  placeholder="mongodb://127.0.0.1:27017/planner"
                />
              </label>
              <PrimaryButton className="w-full sm:w-max">Save Mongo URI</PrimaryButton>
              <p className="text-xs leading-5 text-[#8d9385]">
                Active runtime still uses MONGODB_URI from the app environment.
              </p>
            </form>
          </Panel>
        ) : null}
      </section>
    </AppShell>
  );
}

function TabButton({
  children,
  active,
  onClick,
}: {
  children: ReactNode;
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

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<[string, string]>;
  onChange: (value: string) => void;
}) {
  return (
    <label className="grid gap-2">
      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#697060]">
        {label}
      </span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 border border-[#30352b] bg-[#080908] px-3 text-sm text-[#f5f1e8] outline-none focus:border-[#d8ff63]"
      >
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>
            {optionLabel}
          </option>
        ))}
      </select>
    </label>
  );
}

function ConnectionRow({
  title,
  active,
  icon,
  detail,
  action,
}: {
  title: string;
  active: boolean;
  icon: ReactNode;
  detail?: string;
  action?: ReactNode;
}) {
  return (
    <div className="grid gap-3 border border-[#252a22] bg-[#080908] p-3 sm:grid-cols-[1fr_auto] sm:items-center">
      <div className="flex min-w-0 items-start gap-3">
        <span className={active ? "mt-0.5 text-[#d8ff63]" : "mt-0.5 text-[#697060]"}>
          {icon}
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-[#f5f1e8]">{title}</span>
          <span className="mt-1 block text-xs leading-5 text-[#8d9385]">
            {detail ?? (active ? "Connected" : "Not connected")}
          </span>
        </span>
      </div>
      {action}
    </div>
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
    <div className="flex items-center justify-between gap-2 border border-[#252a22] bg-[#080908] p-2.5">
      <span className="flex min-w-0 items-center gap-2 text-xs text-[#d9dfd1]">
        <span className={active ? "text-[#d8ff63]" : "text-[#697060]"}>{icon}</span>
        <span className="truncate">{label}</span>
      </span>
      <span
        className={`font-mono text-[9px] uppercase tracking-[0.14em] ${
          active ? "text-[#d8ff63]" : "text-[#697060]"
        }`}
      >
        {active ? "on" : "off"}
      </span>
    </div>
  );
}
