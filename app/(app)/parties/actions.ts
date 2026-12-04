"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/types";

const optionalText = (max = 300) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v));

const schema = z.object({
  name: z.string().trim().min(1, "Name is required").max(160),
  roles: z.array(z.enum(["customer", "supplier", "buyer", "investor"])).min(1, "Tick at least one role"),
  phone: optionalText(40),
  email: z
    .string()
    .trim()
    .max(200)
    .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email")
    .transform((v) => (v === "" ? null : v)),
  address: optionalText(),
  notes: optionalText(1000),
  is_active: z.boolean(),
});

export async function saveParty(id: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = schema.safeParse({
    name: formData.get("name") ?? "",
    roles: formData.getAll("roles"),
    phone: formData.get("phone") ?? "",
    email: formData.get("email") ?? "",
    address: formData.get("address") ?? "",
    notes: formData.get("notes") ?? "",
    is_active: id ? formData.get("is_active") === "on" : true,
  });
  if (!parsed.success) {
    return { error: "Check the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const supabase = await createClient();
  const query = id
    ? supabase.from("parties").update(parsed.data).eq("id", id).select("id")
    : supabase.from("parties").insert(parsed.data).select("id");
  const { data, error } = await query;

  if (error) return { error: error.message };
  if (!data?.length) return { error: "Not saved. This account may not have access." };

  revalidatePath("/parties");
  redirect("/parties");
}
