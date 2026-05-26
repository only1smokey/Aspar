import Link from "next/link";
import { ReactNode } from "react";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-dvh bg-[#080908] text-[#f5f1e8]">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_18%_8%,rgba(216,255,99,0.08),transparent_28%),linear-gradient(180deg,#11130f_0%,#080908_46%,#050605_100%)]" />
      <div className="relative mx-auto flex w-full max-w-[1320px] flex-col gap-5 px-4 py-4 sm:px-6 lg:px-8">
        <header className="sticky top-3 z-10 border border-[#252a22] bg-[#0d0f0b]/90 p-2 backdrop-blur-xl">
          <nav className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Link href="/" className="flex items-center gap-3 px-2">
              <span className="grid h-10 w-10 place-items-center bg-[#d8ff63] font-mono text-sm font-bold text-[#080908]">
                AS
              </span>
              <span>
                <span className="block text-lg font-semibold tracking-[-0.03em]">
                  Aspar
                </span>
                <span className="block font-mono text-[10px] uppercase tracking-[0.2em] text-[#7e8678]">
                  command system
                </span>
              </span>
            </Link>
            <div className="grid grid-cols-4 gap-1 text-center text-sm sm:flex">
              <NavLink href="/">Now</NavLink>
              <NavLink href="/calendar">Calendar</NavLink>
              <NavLink href="/notes">Notes</NavLink>
              <NavLink href="/settings">Settings</NavLink>
            </div>
          </nav>
        </header>
        {children}
      </div>
    </main>
  );
}

function NavLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="px-3 py-2 text-[#b8c0b0] transition duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-[#171b14] hover:text-[#f5f1e8] active:scale-[0.98]"
    >
      {children}
    </Link>
  );
}
