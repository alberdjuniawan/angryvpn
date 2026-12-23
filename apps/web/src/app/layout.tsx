import type { Metadata } from "next";
import "@fontsource/plus-jakarta-sans/400.css";
import "@fontsource/plus-jakarta-sans/500.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import "@fontsource/plus-jakarta-sans/800.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";
import { ClientMotionProvider } from "@/components/shared/ClientMotionProvider";
import { WorldSkyCanvas } from "@/components/sky/WorldSkyCanvas";
import "./globals.css";

export const metadata: Metadata = {
  title: "AngryVPN · Private VPN & Automatic Split Routing",
  description:
    "Fast private VPN with automatic route splitting, ad and tracker blocking, and flexible plans starting from a free 1 GB trial.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="scroll-smooth">
      <body className="bg-[#f8fafc] text-[#0f172a] antialiased selection:bg-[#1d4ed8]/20 selection:text-[#0f172a]">
        <ClientMotionProvider>
          <div className="relative flex min-h-dvh flex-col">
            <WorldSkyCanvas />
            <div className="relative z-10 flex min-h-dvh flex-col">{children}</div>
          </div>
        </ClientMotionProvider>
      </body>
    </html>
  );
}
