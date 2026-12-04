import type { ReactNode } from "react";
import { requireFeature } from "@/lib/access";

/** Only people with this feature switched on can open these pages. */
export default async function SectionLayout({ children }: { children: ReactNode }) {
  await requireFeature("manager");
  return children;
}
