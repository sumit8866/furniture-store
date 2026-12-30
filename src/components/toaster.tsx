"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Toast = { message: string; link?: { href: string; label: string } };

export function toast(message: string, link?: Toast["link"]) {
  window.dispatchEvent(new CustomEvent<Toast>("store-toast", { detail: { message, link } }));
}

export function Toaster() {
  const [shown, setShown] = useState<Toast | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const show = (event: Event) => {
      setShown((event as CustomEvent<Toast>).detail);
      setOpen(true);
      clearTimeout(timer);
      timer = setTimeout(() => setOpen(false), 5000);
    };
    window.addEventListener("store-toast", show);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("store-toast", show);
    };
  }, []);
  return (
    <div className="toast" role="status" data-open={open}>
      {shown?.message}
      {shown?.link && <Link href={shown.link.href} onClick={() => setOpen(false)}>{shown.link.label}</Link>}
    </div>
  );
}
