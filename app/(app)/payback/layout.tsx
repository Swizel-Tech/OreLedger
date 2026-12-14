import type { ReactNode } from "react";
import { requireFeature } from "@/lib/access";

/** Payback sits with Reports: only people who can see Reports can open it. */
export default async function SectionLayout({ children }: { children: ReactNode }) {
  await requireFeature("reports");
  return children;
}
