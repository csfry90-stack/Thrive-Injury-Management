"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="login">
      <div className="panel stack" style={{ maxWidth: 420 }}>
        <h1>Something went wrong</h1>
        <p className="muted" style={{ margin: 0 }}>The page didn't load. Try again, and if it keeps happening contact Thrive.</p>
        <div className="form-actions">
          <button className="btn primary" onClick={() => reset()}>Try again</button>
          <a className="btn" href="/">Go to the start</a>
        </div>
      </div>
    </div>
  );
}
