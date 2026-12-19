"use client";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui", padding: 32, background: "#f7f8fa", color: "#172033" }}>
        <h1>ReThink could not load</h1>
        <p>Please try again.</p>
        <button onClick={reset} style={{ padding: "8px 14px", borderRadius: 10, background: "#315ce8", color: "#fff", border: 0 }}>Try again</button>
      </body>
    </html>
  );
}
