import type { SVGProps } from "react";

const paths = {
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5",
  desk: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  heart: "M12 20.5S3.5 15.4 3.5 9.3A4.8 4.8 0 0 1 12 6.6a4.8 4.8 0 0 1 8.5 2.7c0 6.1-8.5 11.2-8.5 11.2z",
  cart: "M3 4h2.5l2.3 11.2h10.4L20.5 7.5H6.3M9.5 20.2h.01M16.5 20.2h.01",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6L6 18",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  filter: "M4 7h16M7 12h10M10 17h4",
  pin: "M12 21s7-6.1 7-11.5a7 7 0 1 0-14 0C5 14.900 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z",
  share: "M12 15V4M8 7.500L12 3.500l4 4M5 12.500V20h14v-7.500",
  zoom: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  tag: "M3.500 12.500V4.500h8l9 9-8 8zM8 9h.01",
  box: "M3.500 7.500L12 3l8.500 4.500v9L12 21l-8.500-4.500zM3.500 7.500L12 12l8.500-4.500M12 12v9",
  trash: "M4.500 7h15M9.500 7V4.500h5V7M6.500 7l1 13h9l1-13",
  plus: "M12 5v14M5 12h14",
  check: "M5 12.500l4.500 4.500L19 7.500",
} as const;

export function Icon({ name, size = 22, ...rest }: { name: keyof typeof paths; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      <path d={paths[name]} />
    </svg>
  );
}

export function Logo() {
  return (
    <svg className="logo-mark" width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
      <path d="M3 15L17 3l14 12v16H3z" fill="#12343b" />
      <path d="M9 31c0-9 3-14 8-18 5 4 8 9 8 18M13.500 31c0-6 1.300-9.500 3.500-12.500 2.200 3 3.500 6.500 3.500 12.500" fill="none" stroke="#f0b429" strokeWidth="2.200" />
    </svg>
  );
}
