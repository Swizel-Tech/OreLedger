"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const items = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/companies", label: "Companies" },
];

export function AdminNav({ waiting, unread }: { waiting: number; unread: number }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Mineralserv admin" className="flex gap-1">
      {items.map((item) => {
        const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
        const count = item.href === "/admin/companies" ? waiting + unread : 0;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn("rounded-full px-3.5 py-1.5 text-sm font-medium transition", active ? "bg-brand text-brand-ink" : "text-muted hover:bg-brand/10 hover:text-ink")}
          >
            {item.label}
            {count > 0 && <span className={cn("ml-1.5 rounded-full px-1.5 text-xs font-semibold", active ? "bg-white/25" : "bg-warn/20 text-warn")}>{count}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
