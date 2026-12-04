import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { nameRule } from "@/lib/validation";

type Result = { id: string } | { error: string };

/**
 * Turns the value of a mineral pick-list into a mineral id. When the user
 * chose "Other", the typed name is matched against the list (ignoring case)
 * and added to it if it is new, so it appears in the pick-lists from then on.
 */
export async function resolveMineral(
  supabase: SupabaseClient,
  choice: string,
  otherName: string,
  use: "input" | "output",
): Promise<Result> {
  if (choice !== "other") return choice ? { id: choice } : { error: "Choose from the list" };

  const parsed = nameRule("The name").safeParse(otherName);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Enter the name" };
  const name = parsed.data.replace(/\s+/g, " ");
  if (name.length > 60) return { error: "Keep the name under 60 characters" };

  const pattern = name.replace(/[\\%_]/g, (c) => `\\${c}`);
  const existing = await supabase.from("minerals").select("id, can_be_input, can_be_output").ilike("name", pattern).limit(1);
  if (existing.error) return { error: existing.error.message };

  const found = existing.data?.[0];
  if (found) {
    const flag = use === "input" ? "can_be_input" : "can_be_output";
    if (!found[flag]) {
      const fix = await supabase.from("minerals").update({ [flag]: true, is_active: true }).eq("id", found.id);
      if (fix.error) return { error: fix.error.message };
    }
    return { id: found.id as string };
  }

  const added = await supabase
    .from("minerals")
    .insert({ name, can_be_input: true, can_be_output: true })
    .select("id")
    .single();
  if (added.error) return { error: added.error.message };
  return { id: added.data.id as string };
}
