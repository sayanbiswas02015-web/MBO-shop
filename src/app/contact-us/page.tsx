"use client";

import React, { useState } from "react";
import { ArrowUpRight, Clock, Mail, MapPin, MessageCircle, Phone, User } from "lucide-react";
import FacebookIcon from "@/components/FacebookIcon";
import { STORE_INFO } from "@/data/policies";
import { useStore } from "@/context/StoreContext";

export default function ContactUsPage() {
  const { addContactMessage, showToast } = useStore();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    addContactMessage({
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      message: message.trim(),
    });
    setSent(true);
    showToast("Message sent to MBO! We will reply shortly.");
  };

  return (
    <div className="bg-white pb-16">
      <div className="border-b border-slate-100 bg-[#F5F7FA]">
        <div className="mx-auto max-w-[1400px] px-4 py-8">
          <h1 className="font-[family-name:var(--font-outfit)] text-2xl font-extrabold text-[#0F172A] sm:text-3xl">
            Contact Us — MBO
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Reach our Kanchrapara aquarium store for species availability, tank compatibility, DOA claims, or wholesale inquiries.
          </p>
        </div>
      </div>

      <div className="mx-auto grid max-w-[1400px] grid-cols-1 gap-8 px-4 py-10 lg:grid-cols-12">
        {/* Direct Contact Details */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-[#F5F7FA] p-6 space-y-5">
            <div>
              <h2 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
                {STORE_INFO.brandFull}
              </h2>
              <p className="text-xs italic text-[#1E3A8A]">&ldquo;{STORE_INFO.tagline}&rdquo;</p>
            </div>

            <div className="space-y-4 text-sm">
              <div className="flex items-start gap-3">
                <User className="mt-0.5 h-5 w-5 shrink-0 text-[#1E3A8A]" />
                <div>
                  <div className="text-xs font-bold uppercase text-slate-400">Owner</div>
                  <p className="font-bold text-[#0F172A]">{STORE_INFO.ownerName}</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Phone className="mt-0.5 h-5 w-5 shrink-0 text-[#1E3A8A]" />
                <div>
                  <div className="text-xs font-bold uppercase text-slate-400">Phone / WhatsApp</div>
                  <a href={`tel:${STORE_INFO.phoneRaw}`} className="font-bold text-[#111111] hover:underline">
                    {STORE_INFO.phoneDisplay}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Mail className="mt-0.5 h-5 w-5 shrink-0 text-[#1E3A8A]" />
                <div>
                  <div className="text-xs font-bold uppercase text-slate-400">Email</div>
                  <a
                    href={`mailto:${STORE_INFO.email}`}
                    className="break-all font-semibold text-[#111111] hover:underline"
                  >
                    {STORE_INFO.email}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#1E3A8A]" />
                <div>
                  <div className="text-xs font-bold uppercase text-slate-400">Physical Store Address</div>
                  <p className="text-slate-700">{STORE_INFO.address}</p>
                  <a
                    href={STORE_INFO.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[#1E3A8A] hover:underline"
                  >
                    Get Directions <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#1E3A8A]" />
                <div>
                  <div className="text-xs font-bold uppercase text-slate-400">Business Hours</div>
                  <p className="text-xs font-medium text-slate-700">{STORE_INFO.hours}</p>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 pt-2">
              <a
                href={STORE_INFO.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 rounded-lg bg-[#16A34A] py-3 text-xs font-bold text-white hover:bg-[#15803D]"
              >
                <MessageCircle className="h-4 w-4" /> Chat on WhatsApp Now
              </a>
              <a
                href={STORE_INFO.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white py-3 text-xs font-bold text-[#0F172A] hover:bg-slate-100"
              >
                <FacebookIcon className="h-4 w-4 text-[#1E3A8A]" /> Visit MBO on Facebook
              </a>
            </div>
          </div>
        </div>

        {/* Contact Inquiry Form */}
        <div className="lg:col-span-7">
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8"
          >
            <h2 className="font-[family-name:var(--font-outfit)] text-xl font-extrabold text-[#0F172A]">
              Send Us a Message
            </h2>

            {sent && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-[#16A34A]">
                Thank you! Your inquiry has been received by MBO. For urgent live-fish queries, WhatsApp {STORE_INFO.phoneDisplay}.
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Your Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Email *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#0F172A]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Phone / WhatsApp</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit mobile number"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#0F172A]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Message *</label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Ask about species availability, shipping to your PIN code, or order support..."
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#0F172A]"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-[#111111] py-3.5 text-sm font-bold text-white transition hover:bg-[#1E3A8A]"
            >
              Send Message
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
