import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, KeyRound, UserPlus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Badge, Card, EmptyState, LinkButton, LoadProblem } from "@/components/ui";
import { features } from "@/config/app";
import { requireFeature } from "@/lib/access";
import { adminConfigured } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import type { Member } from "./member-form";

export const metadata: Metadata = { title: "Team & access" };

const roleBadge = { owner: ["warn", "Owner"], admin: ["brand", "Admin"], staff: ["info", "Staff"] } as const;
const avatarTone = { owner: "from-amber-300 to-orange-400", admin: "from-sky-300 to-blue-500", staff: "from-emerald-300 to-teal-500" };
const label = Object.fromEntries(features.map((f) => [f.key, f.label])) as Record<string, string>;

export default async function TeamPage() {
  const me = await requireFeature("manager");
  const supabase = await createClient();
  const { data, error } = await supabase.from("app_users").select("user_id, full_name, email, role, permissions, active").order("created_at");
  const people = (data ?? []) as Member[];
  const ready = adminConfigured();

  return (
    <>
      <PageHeader
        title="Team & access"
        description="Give staff their own sign-in and switch on only the sections they need."
        actions={
          !error && (
            <LinkButton href="/team/new">
              <UserPlus className="size-4" aria-hidden="true" /> Add a person
            </LinkButton>
          )
        }
      />

      {!ready && !error && (
        <div className="glass mb-6 flex gap-4 rounded-2xl border-warn/40 p-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-warn/15 text-warn">
            <KeyRound className="size-5" aria-hidden="true" />
          </span>
          <div className="text-sm">
            <p className="text-[15px] font-semibold">One setting is needed before new sign-ins can be created</p>
            <p className="mt-1 text-muted">
              For the administrator: in Supabase, open Project Settings, API keys, and copy the <span className="font-medium text-ink">secret</span> key. In Vercel, add it
              to the project as <span className="font-mono font-medium text-ink">SUPABASE_SECRET_KEY</span>, then redeploy. Changing the access of people already listed
              works without it.
            </p>
          </div>
        </div>
      )}

      {error ? (
        <LoadProblem error={error} what="team" />
      ) : (
        <Card>
          {people.length === 0 ? (
            <EmptyState title="Nobody here yet" />
          ) : (
            <ul className="divide-y divide-line">
              {people.map((p) => {
                const [tone, roleName] = roleBadge[p.role] ?? roleBadge.staff;
                return (
                  <li key={p.user_id}>
                    <Link href={`/team/${p.user_id}`} className={cn("flex items-center gap-4 px-5 py-4 transition hover:bg-brand/5", !p.active && "opacity-60")}>
                      <span aria-hidden="true" className={cn("font-display grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-lg font-semibold text-white shadow-sm", avatarTone[p.role] ?? avatarTone.staff)}>
                        {p.full_name.replace(/^(engr|mr|mrs|ms|dr)\.?\s+/i, "").charAt(0).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-[15px] font-semibold">{p.full_name}</span>
                          <Badge tone={tone}>{roleName}</Badge>
                          {!p.active && <Badge tone="danger">Switched off</Badge>}
                          {p.user_id === me.userId && <Badge tone="neutral">You</Badge>}
                        </span>
                        <span className="block truncate text-xs text-muted">{p.email ?? "No email on record"}</span>
                        <span className="mt-1.5 flex flex-wrap gap-1.5">
                          {p.role === "staff" ? (
                            p.permissions.length ? (
                              p.permissions.map((k) => (
                                <span key={k} className="rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-medium text-brand">
                                  {label[k] ?? k}
                                </span>
                              ))
                            ) : (
                              <span className="text-xs text-warn">No sections switched on</span>
                            )
                          ) : (
                            <span className="rounded-full bg-ok/12 px-2 py-0.5 text-[11px] font-medium text-ok">Everything</span>
                          )}
                        </span>
                      </span>
                      <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}
    </>
  );
}
