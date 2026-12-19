import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource/noto-sans-bengali/400.css";
import "@fontsource/noto-sans-bengali/600.css";
import "./globals.css";
import { AppShell } from "@/components/shared/app-shell";
import { Providers } from "@/components/shared/providers";

export const metadata: Metadata = {
  title: "ReThink · Same marks. Different mistakes.",
  description: "An adaptive fractions tutor that remembers why each student makes a mistake, verifies real understanding, and plans the next lesson around it. Memory by Geniffy.",
};
export const viewport: Viewport = { themeColor: "#eceef1", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
