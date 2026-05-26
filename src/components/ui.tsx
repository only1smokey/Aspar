import { ReactNode } from "react";

export function Panel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`border border-[#252a22] bg-[#0d0f0b] p-3 sm:p-4 ${className}`}>
      {children}
    </section>
  );
}

export function SectionTitle({
  eyebrow,
  title,
  action,
}: {
  eyebrow?: string;
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        {eyebrow ? (
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#7e8678]">
            {eyebrow}
          </p>
        ) : null}
        <h2 className="mt-1 text-xl font-semibold tracking-[-0.04em] text-[#f5f1e8] sm:text-2xl">
          {title}
        </h2>
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="border border-dashed border-[#30352b] p-5 text-sm leading-6 text-[#8d9385]">
      {children}
    </div>
  );
}

export function PrimaryButton({
  children,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode }) {
  return (
    <button
      className={`inline-flex h-11 items-center justify-center gap-2 bg-[#d8ff63] px-4 text-sm font-semibold text-[#080908] transition duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-[#efffae] active:scale-[0.98] disabled:opacity-60 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function GhostButton({
  children,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode }) {
  return (
    <button
      className={`inline-flex h-10 items-center justify-center gap-2 border border-[#30352b] px-3 text-sm text-[#d9dfd1] transition duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-[#d8ff63] hover:text-[#f5f1e8] active:scale-[0.98] ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className="w-full border border-[#30352b] bg-[#080908] px-3 py-3 text-sm text-[#f5f1e8] outline-none placeholder:text-[#697060] focus:border-[#d8ff63]"
      {...props}
    />
  );
}

export function WorkStatus({
  active,
  label,
  detail,
}: {
  active: boolean;
  label: string;
  detail?: string;
}) {
  if (!active) {
    return null;
  }

  return (
    <div className="flex items-center gap-3 border border-[#30352b] bg-[#080908] p-3 text-sm text-[#d9dfd1]">
      <span className="relative grid h-3 w-3 place-items-center">
        <span className="absolute h-3 w-3 animate-ping bg-[#d8ff63] opacity-40" />
        <span className="h-2 w-2 bg-[#d8ff63]" />
      </span>
      <span>
        <span className="block font-medium text-[#f5f1e8]">{label}</span>
        {detail ? (
          <span className="mt-0.5 block text-xs text-[#8d9385]">{detail}</span>
        ) : null}
      </span>
    </div>
  );
}
