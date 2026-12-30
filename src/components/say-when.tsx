"use client";

import { useEffect, useRef } from "react";
import { toast } from "./toaster";

/** Shows a short message when a number on the page goes up, for example after a return was asked for. It stays on the page when the form is gone. */
export function SayWhen({ count, text }: { count: number; text: string }) {
  const seen = useRef(count);
  useEffect(() => {
    if (count > seen.current) toast(text);
    seen.current = count;
  }, [count, text]);
  return null;
}
