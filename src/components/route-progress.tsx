"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { ROUTE_START } from "@/lib/route-start";

/**
 * The thin bar at the top while the next page loads. It changes the element itself and not React state,
 * because React holds back state changes made during a page change until the new page is ready.
 */
export function RouteProgress() {
  const bar = useRef<HTMLDivElement>(null);
  const query = useSearchParams().toString();
  const page = usePathname() + (query && `?${query}`);
  const current = useRef(page);

  const finish = () => {
    if (bar.current?.dataset.state === "busy") bar.current.dataset.state = "done";
  };

  useEffect(() => {
    current.current = page;
    finish();
  }, [page]);

  useEffect(() => {
    const begin = (event: Event) => {
      const el = bar.current;
      const to = new URL((event as CustomEvent<string>).detail, window.location.href);
      const query = to.searchParams.toString();
      // The same page again, or a jump to a part of it, has nothing to wait for.
      if (!el || to.pathname + (query && `?${query}`) === current.current) return;
      el.dataset.state = "";
      void el.offsetWidth; // Puts the bar back at the start before it runs again.
      el.dataset.state = "busy";
    };
    window.addEventListener(ROUTE_START, begin);
    // When the server sends the visitor back to the page they are on, the address stays the same. This still fires.
    const history = (window as { navigation?: EventTarget }).navigation; // Missing in older browsers.
    history?.addEventListener("currententrychange", finish);
    return () => {
      window.removeEventListener(ROUTE_START, begin);
      history?.removeEventListener("currententrychange", finish);
    };
  }, []);

  return <div className="route-progress" ref={bar} aria-hidden="true" />;
}
