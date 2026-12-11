"use client";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "flex", minHeight: "100dvh", alignItems: "center", justifyContent: "center", margin: 0, textAlign: "center" }}>
        <div role="alert">
          <h1 style={{ fontSize: 20, margin: 0 }}>Something went wrong</h1>
          <p style={{ color: "#666", fontSize: 14 }}>The app hit an unexpected error.{error.digest ? ` Reference: ${error.digest}` : ""}</p>
          <button onClick={reset} style={{ padding: "8px 16px", fontSize: 14, cursor: "pointer" }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
