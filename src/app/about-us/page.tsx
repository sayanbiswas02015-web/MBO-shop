import React from "react";
import Link from "next/link";
import { ArrowUpRight, Fish, MapPin, ShieldCheck, Truck, User } from "lucide-react";
import FacebookIcon from "@/components/FacebookIcon";
import { HAPPY_CUSTOMERS } from "@/data/catalog";
import { STORE_INFO } from "@/data/policies";

export const metadata = {
  title: "About Us | THE MYSTERY & BEAUTY OF THE OCEAN (MBO)",
};

export default function AboutUsPage() {
  return (
    <div className="bg-white pb-16">
      <section className="relative overflow-hidden bg-[#0F172A] py-14 text-white">
        <img
          src="/images/banners/hero-1.jpg"
          alt="THE MYSTERY & BEAUTY OF THE OCEAN"
          className="absolute inset-0 h-full w-full object-cover opacity-30"
        />
        <div className="relative z-10 mx-auto max-w-[1400px] px-4">
          <span className="text-xs font-bold uppercase tracking-widest text-sky-300">
            Our Story &amp; Ethos
          </span>
          <h1 className="mt-2 font-[family-name:var(--font-outfit)] text-3xl font-extrabold sm:text-5xl">
            THE MYSTERY &amp; BEAUTY OF THE OCEAN (MBO)
          </h1>
          <p className="mt-2 text-lg italic text-[#FACC15]">&ldquo;{STORE_INFO.tagline}&rdquo;</p>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-200">
            Born in Kanchrapara, West Bengal, MBO is a dedicated Retail &amp; Wholesale Aquarium Destination built around ethical conditioning, crystal-clear water husbandry, and safe oxygenated Pan-India livestock transport.
          </p>
        </div>
      </section>

      {/* Verified Milestone Stats */}
      <section className="border-b border-slate-100 bg-[#F5F7FA] py-10">
        <div className="mx-auto grid max-w-[1400px] grid-cols-2 gap-4 px-4 md:grid-cols-4">
          {[
            { value: "12,500+", label: "Healthy Live Fish & Shrimp Delivered" },
            { value: "99.1%", label: "Insulated Live Arrival Success Rate" },
            { value: "27+", label: "Indian States & UTs Served" },
            { value: "48 Hrs", label: "Pre-Dispatch Quarantine Conditioning" },
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl border border-slate-200 bg-white p-5 text-center">
              <div className="font-[family-name:var(--font-outfit)] text-2xl font-extrabold text-[#1E3A8A] sm:text-3xl">
                {stat.value}
              </div>
              <p className="mt-1 text-xs font-semibold text-slate-600">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Mission & Store Visit */}
      <section className="mx-auto grid max-w-[1400px] grid-cols-1 gap-8 px-4 py-12 lg:grid-cols-2">
        <div className="space-y-4">
          <h2 className="font-[family-name:var(--font-outfit)] text-2xl font-extrabold text-[#0F172A]">
            Healthy, Ethically Sourced Aquatic Life
          </h2>
          <p className="text-sm leading-relaxed text-slate-700">
            Too many online fish stores ship unconditioned livestock in thin bags using slow, uninsulated surface couriers. At MBO, we believe aquatic animals deserve proper quarantine, pure medical oxygen, double-insulated boxes, and transparent <strong>chargeable Pan-India shipping</strong> calculated fairly by State and PIN code.
          </p>
          <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-4">
              <Fish className="h-5 w-5 text-[#1E3A8A]" />
              <h3 className="mt-2 text-sm font-bold text-[#111111]">Snail-Free Submerged Plants</h3>
              <p className="mt-1 text-xs text-slate-600">
                Anubias, Rotala &amp; Java Moss grown submerged for effortless transition in your scape.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 p-4">
              <Truck className="h-5 w-5 text-[#16A34A]" />
              <h3 className="mt-2 text-sm font-bold text-[#111111]">Mon–Thu Live Dispatch</h3>
              <p className="mt-1 text-xs text-slate-600">
                Dispatched Monday–Thursday so live parcels never stall in weekend transit hubs.
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-[#F5F7FA] p-6 sm:p-8">
          <h2 className="font-[family-name:var(--font-outfit)] text-xl font-extrabold text-[#0F172A]">
            Visit Our Kanchrapara Store &amp; Join Our Community
          </h2>
          <div className="mt-4 space-y-3 text-sm text-slate-700">
            <p className="flex items-center gap-2.5">
              <User className="h-4 w-4 shrink-0 text-[#1E3A8A]" />
              <span>
                <strong>Owner:</strong> {STORE_INFO.ownerName}
              </span>
            </p>
            <p className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A8A]" />
              <span>{STORE_INFO.address}</span>
            </p>
            <p className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#16A34A]" />
              <span>{STORE_INFO.hours}</span>
            </p>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href={STORE_INFO.facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-[#1E3A8A] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#0F172A]"
            >
              <FacebookIcon className="h-4 w-4" /> Join MBO Facebook Community
            </a>
            <a
              href={STORE_INFO.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-xs font-bold text-[#111111]"
            >
              Get Directions <ArrowUpRight className="h-4 w-4" />
            </a>
          </div>
        </div>
      </section>

      {/* Customer Reviews Grid */}
      <section id="reviews" className="mx-auto max-w-[1400px] px-4 pt-6">
        <h2 className="mb-6 font-[family-name:var(--font-outfit)] text-2xl font-extrabold text-[#0F172A]">
          All Happy Customer Reviews
        </h2>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {HAPPY_CUSTOMERS.map((t) => (
            <div key={t.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="font-bold text-[#111111]">&ldquo;{t.title}&rdquo;</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">{t.quote}</p>
              <div className="mt-4 flex justify-between border-t border-slate-100 pt-3 text-xs">
                <span className="font-bold">{t.author}</span>
                <span className="font-bold text-[#DC2626]">{t.city}</span>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-8 text-center">
          <Link
            href="/shop"
            className="inline-block rounded-lg bg-[#111111] px-6 py-3 text-xs font-bold text-white hover:bg-[#1E3A8A]"
          >
            Explore Our Store →
          </Link>
        </div>
      </section>
    </div>
  );
}
