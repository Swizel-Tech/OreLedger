import type { ReactNode } from "react";
import { CheckCircle2 } from "lucide-react";

export function ActionlessNote({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 rounded-2xl border border-ok/40 bg-ok/10 px-4 py-3 text-sm font-medium text-ok">
      <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />
      {children}
    </p>
  );
}
