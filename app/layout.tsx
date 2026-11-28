import "@fontsource-variable/figtree";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Larkspur Robotics Help Center (demo)",
  description:
    "A support assistant demo: answers from help articles with sources, and hands off to a person when it can't help.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
