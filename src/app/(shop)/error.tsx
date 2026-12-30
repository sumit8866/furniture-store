"use client";

import { useEffect } from "react";

export default function ErrorPage({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div className="wrap message">
      <h1>This page did not load</h1>
      <p>Something went wrong on our side. Try again in a moment.{error.digest && ` If it keeps happening, tell support this code: ${error.digest}.`}</p>
      <button type="button" className="button" onClick={() => window.location.reload()}>Try again</button>
    </div>
  );
}
