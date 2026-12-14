import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Topmeup — Easy top-ups, made simple",
  description: "Buy airtime, data, electricity and digital vouchers in a few simple steps.",
  applicationName: "Topmeup",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-ZA">
      <body>{children}</body>
    </html>
  );
}
