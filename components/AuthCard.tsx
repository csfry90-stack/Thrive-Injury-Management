import { Brand } from "./Brand";

export function AuthCard({ title, intro, children }: { title: string; intro?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="login">
      <div className="panel stack" style={{ padding: 28, width: "100%", maxWidth: 420 }}>
        <Brand tagline />
        <div>
          <h1>{title}</h1>
          {intro ? <p className="muted" style={{ margin: "4px 0 0" }}>{intro}</p> : null}
        </div>
        {children}
      </div>
    </div>
  );
}
