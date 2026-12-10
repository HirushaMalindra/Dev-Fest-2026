import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ExportReady AI",
  description: "A document workspace for an internal document-readiness check.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <div className="flex-1">{children}</div>
        <footer className="border-t border-slate-200 bg-white px-5 py-3 text-center text-xs text-slate-700">
          internal document-readiness check
        </footer>
      </body>
    </html>
  );
}
