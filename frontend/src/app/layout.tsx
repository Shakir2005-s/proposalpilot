import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "ProposalPilot",
  description: "Evaluate jobs and draft freelance proposals.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col">
        <div className="min-h-screen">
          <header className="p-4 border-b">
            <div className="max-w-4xl mx-auto">
              <Link href="/" className="text-lg font-bold">ProposalPilot</Link>
            </div>
          </header>
          <main className="max-w-4xl mx-auto">{children}</main>
        </div>
      </body>
    </html>
  );
}
