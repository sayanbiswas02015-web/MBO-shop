import type { Metadata } from "next";
import { Manrope, Outfit } from "next/font/google";
import "./globals.css";
import { StoreProvider } from "@/context/StoreContext";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import FloatingWidgets from "@/components/FloatingWidgets";

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
  weight: ["500", "600", "700", "800"],
});

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "THE MYSTERY & BEAUTY OF THE OCEAN (MBO) | A World of Underwater Wonders",
  description:
    "Retail & Wholesale Aquarium Shop in Kanchrapara, West Bengal offering healthy farm-conditioned ornamental fish, dwarf shrimp, snails, crayfish, aquatic plants, fish food & supplies across India with chargeable insulated live packaging.",
  icons: {
    icon: "/images/mbo-logo.jpg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${outfit.variable} ${manrope.variable}`}
      suppressHydrationWarning
    >
      <body
        className="min-h-screen bg-white text-[#111111] antialiased"
        suppressHydrationWarning
      >
        <StoreProvider>
          <div className="flex min-h-screen flex-col">
            <Header />
            <main className="flex-1">{children}</main>
            <Footer />
            <FloatingWidgets />
          </div>
        </StoreProvider>
      </body>
    </html>
  );
}
