import { redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import type { NavItem } from "@/components/NavLinks";
import { getProfile } from "@/lib/auth";
import { pendingActions } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const p = await getProfile();
  if (!p) redirect("/");

  if (p.role === "thrive_admin") {
    const items: NavItem[] = [
      { href: "/admin", label: "Dashboard", icon: "dash", exact: true },
      { href: "/admin/cases", label: "All cases", icon: "allcases" },
      { href: "/admin/prevention", label: "Prevention", icon: "prevention" },
      { href: "/admin/employers", label: "Employers", icon: "employers" },
      { href: "/admin/templates", label: "Letters", icon: "letters" },
      { href: "/admin/cases/new", label: "New case", icon: "newcase" },
    ];
    return (
      <Shell items={items} who={p.full_name} whoSub="Thrive admin">
        {children}
      </Shell>
    );
  }

  const supabase = await createClient();
  const [{ data: employer }, pending] = await Promise.all([
    supabase.from("employers").select("name").eq("id", p.employer_id!).single(),
    pendingActions(),
  ]);
  const items: NavItem[] = [
    { href: "/cases", label: "Cases", icon: "cases" },
    { href: "/prevention", label: "Prevention", icon: "prevention" },
    { href: "/actions", label: "Actions", icon: "actions", badge: pending.length },
    { href: "/account", label: "Your account", icon: "account" },
  ];
  return (
    <Shell items={items} who={p.full_name} whoSub={employer?.name ?? ""}>
      {children}
    </Shell>
  );
}
