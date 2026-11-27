import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DocuMind: AI answers from your documents",
  description:
    "Upload your manuals, policies and FAQs. DocuMind answers your team and customers instantly, with citations to the exact page.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
