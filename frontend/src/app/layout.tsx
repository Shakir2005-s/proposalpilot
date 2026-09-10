import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "ProposalPilot",
  description: "Evaluate jobs and draft freelance proposals.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-white text-gray-900">
        <header className="border-b border-gray-200">
          <div className="max-w-4xl mx-auto px-4 py-3 flex items-center gap-4">
            <Link href="/" className="text-lg font-bold tracking-tight">
              ProposalPilot
            </Link>
            <nav className="flex gap-4 text-sm text-gray-600">
              <Link href="/jobs" className="hover:text-gray-900 transition-colors">
                Jobs
              </Link>
              <Link href="/profile" className="hover:text-gray-900 transition-colors">
                Profile
              </Link>
            </nav>
          </div>
        </header>
        <main className="flex-1 max-w-4xl mx-auto w-full">
          {children}
        </main>
      </body>
    </html>
  );
}
