"use client";

import { useEffect } from "react";

export default function AdminError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div className="desk-message">
      <h1>This did not work</h1>
      <p>Something went wrong in the store software. Load the page again and check if your last change was saved.{error.digest && ` Error code: ${error.digest}.`}</p>
      <button type="button" className="button" onClick={() => window.location.reload()}>Load again</button>
    </div>
  );
}
