"use client";

import { useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Pencil, Search, UserPlus, X } from "lucide-react";
import { inputClass } from "@/components/ui";
import { patterns, hints } from "@/lib/validation";
import { cn } from "@/lib/utils";

export type ContactOption = { id: string; name: string; roles: string[]; phone?: string | null };

const roleNames: Record<string, string> = {
  customer: "Customer",
  supplier: "Supplier",
  buyer: "Buyer",
  investor: "Investor",
  staff: "Staff",
  other: "Other",
};

/**
 * Choose a contact, or type a new name. A name that is not on the list is added to
 * Customers & contacts with this role when the form is saved, so nobody has to leave
 * the form to add a supplier or customer who has just walked in.
 *
 * Sends three fields: `name` (the chosen contact's id, blank for a new one),
 * `name_new` (the new name) and `name_phone` (an optional phone number for a new one).
 */
export function ContactPicker({
  name,
  label,
  role,
  contacts,
  defaultId,
  required,
  error,
  hint,
  placeholder,
  newAs,
  tagExisting = true,
}: {
  name: string;
  label: string;
  /** The role a new contact gets, and the one shown first in the list. */
  role: keyof typeof roleNames;
  contacts: ContactOption[];
  defaultId?: string | null;
  required?: boolean;
  error?: string;
  hint?: string;
  placeholder?: string;
  /** How a new name is described, e.g. "contact". Defaults to the role. */
  newAs?: string;
  /** Whether a chosen contact is given the role. Off where the role says nothing (a general invoice). */
  tagExisting?: boolean;
}) {
  const start = contacts.find((c) => c.id === defaultId);
  const [text, setText] = useState(start?.name ?? "");
  const [chosen, setChosen] = useState<ContactOption | null>(start ?? null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  // After "Add a new …" is tapped: the box is cleared and asks for the new name.
  const [adding, setAdding] = useState(false);
  const listId = useId();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);

  // People with this role first, then everyone else, each alphabetically.
  const sorted = useMemo(
    () =>
      [...contacts].sort((a, b) => {
        const ar = a.roles.includes(role) ? 0 : 1;
        const br = b.roles.includes(role) ? 0 : 1;
        return ar - br || a.name.localeCompare(b.name);
      }),
    [contacts, role],
  );
  const query = text.trim().toLowerCase();
  const matches = (query ? sorted.filter((c) => c.name.toLowerCase().includes(query)) : sorted).slice(0, 50);
  const exact = query ? contacts.find((c) => c.name.trim().toLowerCase() === query) : undefined;
  const picked = chosen ?? exact ?? null;
  const isNew = !picked && query.length > 0;
  const roleName = newAs ?? roleNames[role].toLowerCase();

  const pick = (c: ContactOption) => {
    setChosen(c);
    setText(c.name);
    setOpen(false);
  };
  const clear = () => {
    setChosen(null);
    setText("");
    setAdding(false);
    setOpen(true);
    input.current?.focus();
  };
  const startAdding = () => {
    setChosen(null);
    setText("");
    setAdding(true);
    setOpen(false);
    input.current?.focus();
  };

  // Choices shown: the matches, then "Add …" for a new name.
  const options: ({ kind: "contact"; c: ContactOption } | { kind: "new" } | { kind: "start" })[] = [
    ...matches.map((c) => ({ kind: "contact" as const, c })),
    isNew ? { kind: "new" as const } : { kind: "start" as const },
  ];

  const onKey = (ev: React.KeyboardEvent<HTMLInputElement>) => {
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, options.length - 1));
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (ev.key === "Enter" && open && options.length > 0) {
      ev.preventDefault();
      const o = options[Math.min(active, options.length - 1)];
      if (o.kind === "contact") pick(o.c);
      else if (o.kind === "start") startAdding();
      else setOpen(false);
    } else if (ev.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className="relative text-sm font-medium">
      <label htmlFor={inputId}>
        {label}
        {required ? (
          <span className="ml-1 text-danger" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>

      <input type="hidden" name={name} value={picked?.id ?? ""} />
      <input type="hidden" name={`${name}_new`} value={isNew ? text.trim() : ""} />

      <div className="relative">
        <input
          ref={input}
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          required={required}
          maxLength={160}
          pattern={isNew ? patterns.name : undefined}
          title={isNew ? hints.name : undefined}
          value={text}
          placeholder={adding ? `New ${roleName}'s name` : (placeholder ?? `Type the ${roleName}'s name`)}
          onChange={(ev) => {
            setText(ev.target.value);
            setChosen(null);
            if (!ev.target.value) setAdding(false);
            setOpen(true);
            setActive(0);
          }}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={onKey}
          className={cn(inputClass, "pl-10 pr-16", picked && "font-semibold", adding && !text && "ring-2 ring-brand/40")}
        />
        {/* A search glass, or a pencil while a new name is being typed, so it is plain the box takes typing. */}
        <span className="pointer-events-none absolute left-3 top-1/2 mt-[3px] -translate-y-1/2 text-muted">
          {adding || isNew ? <Pencil className="size-4 text-brand" aria-hidden="true" /> : <Search className="size-4" aria-hidden="true" />}
        </span>
        <span className="absolute inset-y-0 right-2 mt-1.5 flex items-center gap-0.5">
          {text && (
            <button type="button" onClick={clear} aria-label="Clear" className="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink">
              <X className="size-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            aria-label="Show contacts"
            onMouseDown={(ev) => ev.preventDefault()}
            onClick={() => {
              setOpen((o) => !o);
              input.current?.focus();
            }}
            className="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"
          >
            <ChevronDown className="size-4" aria-hidden="true" />
          </button>
        </span>

        {open && options.length > 0 && (
          <ul
            id={listId}
            role="listbox"
            className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-xl shadow-ink/10"
          >
            {!query && (
              <li role="presentation" className="flex items-center gap-2 px-3 pb-1.5 pt-2 text-xs font-medium text-muted">
                <Search className="size-3.5 shrink-0" aria-hidden="true" />
                Type in the box to search, or to add someone new
              </li>
            )}
            {options.map((o, i) =>
              o.kind === "contact" ? (
                <li
                  key={o.c.id}
                  role="option"
                  aria-selected={picked?.id === o.c.id}
                  onMouseDown={(ev) => ev.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(o.c)}
                  className={cn("flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2.5", i === active && "bg-brand/10")}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{o.c.name}</span>
                    <span className="block truncate text-xs font-normal text-muted">
                      {o.c.roles.map((r) => roleNames[r] ?? r).join(", ") || "Contact"}
                      {o.c.phone ? ` · ${o.c.phone}` : ""}
                    </span>
                  </span>
                  {picked?.id === o.c.id && <Check className="size-4 shrink-0 text-brand" aria-hidden="true" />}
                </li>
              ) : o.kind === "start" ? (
                <li
                  key="start"
                  role="option"
                  aria-selected={false}
                  onMouseDown={(ev) => ev.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={startAdding}
                  className={cn(
                    // Pinned to the bottom of the list, so it stays in sight however many contacts there are.
                    "sticky -bottom-1 -mx-1 -mb-1 mt-1 flex cursor-pointer items-center gap-2.5 border-t border-line px-4 py-3 font-semibold text-brand",
                    i === active ? "bg-surface-2" : "bg-surface",
                  )}
                >
                  <UserPlus className="size-4 shrink-0" aria-hidden="true" />
                  {query ? `Not ${text.trim()}? Add a new ${roleName}` : `Add a new ${roleName}`}
                </li>
              ) : (
                <li
                  key="new"
                  role="option"
                  aria-selected={false}
                  onMouseDown={(ev) => ev.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => setOpen(false)}
                  className={cn("flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-brand", i === active && "bg-brand/10")}
                >
                  <UserPlus className="size-4 shrink-0" aria-hidden="true" />
                  <span>
                    Add <span className="font-semibold">“{text.trim()}”</span> as a new {roleName}
                  </span>
                </li>
              ),
            )}
          </ul>
        )}
      </div>

      {error ? (
        <span role="alert" className="mt-1.5 block text-xs font-normal text-danger">
          {error}
        </span>
      ) : adding && !text ? (
        <span className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-brand">
          <Pencil className="size-3.5" aria-hidden="true" />
          Type the new {roleName}&apos;s name in the box above.
        </span>
      ) : isNew ? (
        <div className="mt-2.5 rounded-xl border border-brand/25 bg-brand/[0.06] p-3">
          <p className="flex items-center gap-2 text-xs font-medium text-brand">
            <UserPlus className="size-4 shrink-0" aria-hidden="true" />
            New {roleName}. They are added to Customers &amp; contacts when you save.
          </p>
          <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
            <label className="block text-xs font-medium text-muted">
              Phone
              <input name={`${name}_phone`} type="tel" inputMode="tel" maxLength={20} pattern={patterns.phone} title={hints.phone} placeholder="e.g. 0803 123 4567" className={inputClass} />
            </label>
            <label className="block text-xs font-medium text-muted">
              Other phone
              <input name={`${name}_phone2`} type="tel" inputMode="tel" maxLength={20} pattern={patterns.phone} title={hints.phone} placeholder="Second line or WhatsApp" className={inputClass} />
            </label>
            <label className="block text-xs font-medium text-muted sm:col-span-2">
              Address or company
              <input name={`${name}_address`} maxLength={300} placeholder="e.g. Kano Metals, Sabon Gari" className={inputClass} />
            </label>
          </div>
          <p className="mt-2 text-xs text-muted">All optional. Saved with the {roleName} for next time; more can be added later under Customers &amp; contacts.</p>
        </div>
      ) : picked && !(tagExisting && !picked.roles.includes(role)) ? (
        <span className="mt-1.5 block text-xs font-normal text-muted">
          {picked.phone ? `Saved phone: ${picked.phone}. ` : "No phone saved yet. "}
          <a href={`/parties/${picked.id}`} target="_blank" rel="noreferrer" className="font-medium text-brand hover:underline">
            {picked.phone ? "See or change their details" : "Add their details"}
          </a>
        </span>
      ) : tagExisting && picked && !picked.roles.includes(role) ? (
        <span className="mt-1.5 block text-xs font-normal text-muted">
          {picked.name} will also be marked as a {roleName} in your contacts.
        </span>
      ) : hint ? (
        <span className="mt-1.5 block text-xs font-normal text-muted">{hint}</span>
      ) : null}
    </div>
  );
}
