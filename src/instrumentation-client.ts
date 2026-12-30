import { ROUTE_START } from "@/lib/route-start";

/** Next.js calls this when someone opens a link, sends a filter form, or goes back or forward. */
export function onRouterTransitionStart(url: string) {
  window.dispatchEvent(new CustomEvent<string>(ROUTE_START, { detail: url }));
}
