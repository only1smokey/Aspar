import Link from "next/link";
import { ReactNode } from "react";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-dvh bg-[#080908] text-[#f5f1e8]">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_18%_8%,rgba(216,255,99,0.08),transparent_28%),linear-gradient(180deg,#11130f_0%,#080908_46%,#050605_100%)]" />
      <div className="relative mx-auto flex w-full max-w-[1180px] flex-col gap-3 px-3 py-3 sm:gap-4 sm:px-5 lg:px-6">
        <header className="sticky top-2 z-10 border border-[#252a22] bg-[#0d0f0b]/95 p-2 backdrop-blur-xl">
          <nav className="flex items-center justify-between gap-3">
            <Link href="/" className="flex items-center gap-3 px-2">
              <span className="grid h-9 w-9 place-items-center bg-[#d8ff63] font-mono text-xs font-bold text-[#080908] sm:h-10 sm:w-10 sm:text-sm">
                AS
              </span>
              <span>
                <span className="block text-base font-semibold tracking-[-0.03em] sm:text-lg">
                  Aspar
                </span>
                <span className="hidden font-mono text-[10px] uppercase tracking-[0.2em] text-[#7e8678] sm:block">
                  command system
                </span>
              </span>
            </Link>
            <div className="grid grid-cols-5 gap-1 text-center text-xs sm:flex sm:text-sm">
              <NavLink href="/">Now</NavLink>
              <NavLink href="/calendar">Calendar</NavLink>
              <NavLink href="/fitness">Fitness</NavLink>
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
      className="px-2 py-2 text-[#b8c0b0] transition duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-[#171b14] hover:text-[#f5f1e8] active:scale-[0.98] sm:px-3"
    >
      {children}
    </Link>
  );
}
