import type { ReactNode } from "react";

export function Msg({ kind, children }: { kind: "ok" | "err" | "warn"; children: ReactNode }) {
  return (
    <div className={`msg ${kind}`} role={kind === "err" ? "alert" : "status"}>
      {children}
    </div>
  );
}

export function Pill({ tone, children }: { tone: "on" | "off" | "bad"; children: ReactNode }) {
  return <span className={`pill ${tone}`}>{children}</span>;
}
