"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./Icon";

export type NavItem = { href: string; label: string; icon: IconName; badge?: number; exact?: boolean };

export function NavLinks({ items }: { items: NavItem[] }) {
  const path = usePathname();
  const current = (it: NavItem) => (it.exact ? path === it.href : path === it.href || path.startsWith(it.href + "/"));
  // The most specific match wins, so "New case" is not also marked as "All cases".
  const active = items.filter(current).sort((a, b) => b.href.length - a.href.length)[0];
  return (
    <>
      {items.map((it) => (
        <Link key={it.href} href={it.href} className="nav" aria-current={it === active ? "page" : undefined}>
          <Icon name={it.icon} />
          <span>{it.label}</span>
          {it.badge ? <span className="dot">{it.badge}</span> : null}
        </Link>
      ))}
    </>
  );
}
