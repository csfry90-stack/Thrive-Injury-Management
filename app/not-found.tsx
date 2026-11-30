import Link from "next/link";

export default function NotFound() {
  return (
    <div className="login">
      <div className="panel stack" style={{ maxWidth: 420 }}>
        <h1>Page not found</h1>
        <p className="muted" style={{ margin: 0 }}>This page doesn't exist, or you don't have access to it.</p>
        <Link className="btn primary" href="/" style={{ alignSelf: "flex-start" }}>Go to the start</Link>
      </div>
    </div>
  );
}
