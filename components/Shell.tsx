import { Brand } from "./Brand";
import { NavLinks, type NavItem } from "./NavLinks";

export function Shell({
  items,
  who,
  whoSub,
  children,
}: {
  items: NavItem[];
  who: string;
  whoSub: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <div className="shell">
        <aside className="rail" aria-label="Sections">
          <Brand />
          <nav style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <NavLinks items={items} />
          </nav>
          <div className="who">
            <div className="label">Signed in as</div>
            <b>{who}</b>
            <div className="muted">{whoSub}</div>
            <form action="/auth/signout" method="post" className="signout">
              <button className="btn link">Sign out</button>
            </form>
          </div>
        </aside>
        <main>
          <div className="wrap">{children}</div>
        </main>
      </div>
      <nav className="tabbar" aria-label="Sections">
        <NavLinks items={items} />
      </nav>
    </>
  );
}
