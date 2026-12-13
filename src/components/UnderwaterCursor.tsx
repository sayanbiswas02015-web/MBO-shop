"use client";

import { useEffect } from "react";

interface MarineCursorSpec {
  id: string;
  label: string;
  hotspotX: number;
  hotspotY: number;
  svg: string;
}

function buildCursorCss(spec: MarineCursorSpec, fallback: "auto" | "pointer" = "auto"): string {
  const encoded = encodeURIComponent(spec.svg.replace(/\s+/g, " ").trim());
  return `url("data:image/svg+xml,${encoded}") ${spec.hotspotX} ${spec.hotspotY}, ${fallback}`;
}

const MARINE_CURSORS: MarineCursorSpec[] = [
  {
    id: "clownfish",
    label: "Clownfish",
    hotspotX: 3,
    hotspotY: 16,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <path d="M23 16 L30 10 L29 16 L30 22 Z" fill="#F97316" stroke="#0F172A" stroke-width="1.3" stroke-linejoin="round"/>
      <ellipse cx="14" cy="16" rx="11" ry="7.5" fill="#F97316" stroke="#0F172A" stroke-width="1.4"/>
      <path d="M10 9.3 C11.5 13 11.5 19 10 22.7 L13.2 23.2 C14.5 19 14.5 13 13.2 8.8 Z" fill="#FFFFFF" stroke="#0F172A" stroke-width="0.9"/>
      <path d="M18 9.8 C19 13 19 19 18 22.2 L20.4 21.3 C21.2 18 21.2 14 20.4 10.7 Z" fill="#FFFFFF" stroke="#0F172A" stroke-width="0.9"/>
      <path d="M12 8.7 L16 4 L19 9.5 Z" fill="#EA580C" stroke="#0F172A" stroke-width="1.2" stroke-linejoin="round"/>
      <circle cx="7" cy="14.5" r="1.8" fill="#FFFFFF" stroke="#0F172A" stroke-width="0.9"/>
      <circle cx="6.7" cy="14.5" r="0.9" fill="#0F172A"/>
    </svg>`,
  },
  {
    id: "blue-tang",
    label: "Blue Tang",
    hotspotX: 3,
    hotspotY: 16,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <path d="M23 16 L30 10.5 L28 16 L30 21.5 Z" fill="#FACC15" stroke="#0F172A" stroke-width="1.3" stroke-linejoin="round"/>
      <ellipse cx="14.5" cy="16" rx="10.5" ry="7.5" fill="#0284C7" stroke="#0F172A" stroke-width="1.4"/>
      <path d="M10 12 C15 10.5 19 12.5 22 16 C18 17 13 15 10 12 Z" fill="#0F172A"/>
      <path d="M12 8.7 C15 5 19 6 21 9.5" fill="#0369A1" stroke="#0F172A" stroke-width="1.2"/>
      <circle cx="7.2" cy="14.5" r="1.7" fill="#FFFFFF" stroke="#0F172A" stroke-width="0.9"/>
      <circle cx="7" cy="14.5" r="0.85" fill="#0F172A"/>
    </svg>`,
  },
  {
    id: "dolphin",
    label: "Dolphin",
    hotspotX: 3,
    hotspotY: 14,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <path d="M3 16 C6 11 12 8 18 10 C22 11.5 25 15 27 20 L31 19 L28 24 L24 25 L24 21 C20 18 15 17 9 18 C6 18.5 3.5 18 3 16 Z" fill="#38BDF8" stroke="#0F172A" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M13 9.5 L16.5 4 L18.5 10" fill="#0284C7" stroke="#0F172A" stroke-width="1.3" stroke-linejoin="round"/>
      <path d="M9 17.5 C12 15.8 16 15.8 20 17.5" fill="none" stroke="#E0F2FE" stroke-width="1.8" stroke-linecap="round"/>
      <circle cx="7.5" cy="14" r="1.1" fill="#0F172A"/>
    </svg>`,
  },
  {
    id: "whale",
    label: "Blue Whale",
    hotspotX: 3,
    hotspotY: 17,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <path d="M14 9 C14 5.5 11.5 4.5 10.5 6 M16 9 C16 5.5 18.5 4.5 19.5 6" fill="none" stroke="#38BDF8" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M4 18 C4 12 9.5 9.5 16 10.5 C21.5 11.3 25 15 26.5 19 L30.5 16.5 L29.5 21 L31 24 L26 22.5 C22.5 24 14 25 8 23.5 C5 22.7 4 20.5 4 18 Z" fill="#1E3A8A" stroke="#0F172A" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M6.5 21 C10.5 23 16.5 23 20.5 21.5" fill="none" stroke="#BAE6FD" stroke-width="2" stroke-linecap="round"/>
      <circle cx="8" cy="17" r="1.2" fill="#FFFFFF"/>
      <circle cx="8" cy="17" r="0.6" fill="#0F172A"/>
    </svg>`,
  },
  {
    id: "octopus",
    label: "Octopus",
    hotspotX: 6,
    hotspotY: 6,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <circle cx="16" cy="12" r="8" fill="#A855F7" stroke="#0F172A" stroke-width="1.4"/>
      <path d="M10 18 C7 22 5 25 7 27 M13 19 C11.5 23 11 27 12.5 28 M16 19.5 L16 28 M19 19 C20.5 23 21 27 19.5 28 M22 18 C25 22 27 25 25 27" fill="none" stroke="#A855F7" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M10 18 C7 22 5 25 7 27 M13 19 C11.5 23 11 27 12.5 28 M16 19.5 L16 28 M19 19 C20.5 23 21 27 19.5 28 M22 18 C25 22 27 25 25 27" fill="none" stroke="#0F172A" stroke-width="0.9" stroke-linecap="round"/>
      <circle cx="13" cy="11.5" r="1.8" fill="#FFFFFF" stroke="#0F172A" stroke-width="0.8"/>
      <circle cx="19" cy="11.5" r="1.8" fill="#FFFFFF" stroke="#0F172A" stroke-width="0.8"/>
      <circle cx="13" cy="11.5" r="0.85" fill="#0F172A"/>
      <circle cx="19" cy="11.5" r="0.85" fill="#0F172A"/>
    </svg>`,
  },
  {
    id: "shrimp",
    label: "Red Cherry Shrimp",
    hotspotX: 4,
    hotspotY: 12,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <path d="M8 10 C4.5 7 3.5 5 2.5 3.5 M8 12 C4.5 11.5 3 10.5 2 9" fill="none" stroke="#DC2626" stroke-width="1.3" stroke-linecap="round"/>
      <path d="M8 11 C13 8 21 9 25 14 C27.5 17 27 22 23 25 L26 28 L20.5 27 L21 23 C22.5 20 21.5 16.5 17.5 15 C14.5 14 11 14.5 8.5 16 Z" fill="#EF4444" stroke="#0F172A" stroke-width="1.3" stroke-linejoin="round"/>
      <path d="M12 14.5 L11 19 M15 14.8 L14.5 19.5 M18 15.5 L18 20" stroke="#0F172A" stroke-width="1.1" stroke-linecap="round"/>
      <circle cx="9.8" cy="12" r="1.1" fill="#0F172A"/>
    </svg>`,
  },
  {
    id: "lobster",
    label: "Lobster",
    hotspotX: 5,
    hotspotY: 5,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <path d="M9 9 C5 6 4 3 7.5 3.5 C9.5 4 10 6.5 9.5 8.5 Z M23 9 C27 6 28 3 24.5 3.5 C22.5 4 22 6.5 22.5 8.5 Z" fill="#DC2626" stroke="#0F172A" stroke-width="1.2"/>
      <path d="M10 10 L13 13 M22 10 L19 13" stroke="#DC2626" stroke-width="2" stroke-linecap="round"/>
      <ellipse cx="16" cy="16" rx="4.2" ry="7.5" fill="#EF4444" stroke="#0F172A" stroke-width="1.4"/>
      <path d="M12.5 23 L10 28.5 L16 26.5 L22 28.5 L19.5 23 Z" fill="#DC2626" stroke="#0F172A" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M11.5 14 L7.5 13 M11.5 17 L7.5 17 M20.5 14 L24.5 13 M20.5 17 L24.5 17" stroke="#0F172A" stroke-width="1.2" stroke-linecap="round"/>
      <circle cx="14.5" cy="10.5" r="0.9" fill="#0F172A"/>
      <circle cx="17.5" cy="10.5" r="0.9" fill="#0F172A"/>
    </svg>`,
  },
  {
    id: "crab",
    label: "Ocean Crab",
    hotspotX: 6,
    hotspotY: 6,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <path d="M7 11 C4 7.5 5 4 8.5 5.5 C9.5 6 9.5 8.5 8.5 10 Z M25 11 C28 7.5 27 4 23.5 5.5 C22.5 6 22.5 8.5 23.5 10 Z" fill="#EA580C" stroke="#0F172A" stroke-width="1.2"/>
      <path d="M9 12 L12 14.5 M23 12 L20 14.5" stroke="#EA580C" stroke-width="2" stroke-linecap="round"/>
      <ellipse cx="16" cy="18" rx="8" ry="5.8" fill="#F97316" stroke="#0F172A" stroke-width="1.4"/>
      <path d="M8.5 17 L4 18 M8.5 20 L4.5 22 M9.5 22.5 L6.5 25.5 M23.5 17 L28 18 M23.5 20 L27.5 22 M22.5 22.5 L25.5 25.5" stroke="#0F172A" stroke-width="1.4" stroke-linecap="round"/>
      <circle cx="13" cy="13.5" r="1.4" fill="#FFFFFF" stroke="#0F172A" stroke-width="0.9"/>
      <circle cx="19" cy="13.5" r="1.4" fill="#FFFFFF" stroke="#0F172A" stroke-width="0.9"/>
      <circle cx="13" cy="13.5" r="0.7" fill="#0F172A"/>
      <circle cx="19" cy="13.5" r="0.7" fill="#0F172A"/>
    </svg>`,
  },
  {
    id: "sea-turtle",
    label: "Sea Turtle",
    hotspotX: 5,
    hotspotY: 6,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <circle cx="16" cy="6" r="3" fill="#22C55E" stroke="#0F172A" stroke-width="1.2"/>
      <path d="M9.5 12 C5 10 3.5 13 6 16 L10 15.5 Z M22.5 12 C27 10 28.5 13 26 16 L22 15.5 Z M11 22 L7.5 26.5 L11.5 25 Z M21 22 L24.5 26.5 L20.5 25 Z" fill="#22C55E" stroke="#0F172A" stroke-width="1.2" stroke-linejoin="round"/>
      <ellipse cx="16" cy="17" rx="6.5" ry="7.8" fill="#15803D" stroke="#0F172A" stroke-width="1.4"/>
      <path d="M16 10.5 L16 23.5 M11 16 L21 16" stroke="#86EFAC" stroke-width="1.1" opacity="0.85"/>
    </svg>`,
  },
  {
    id: "jellyfish",
    label: "Jellyfish",
    hotspotX: 8,
    hotspotY: 5,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <path d="M7 15 C7 8 11 4.5 16 4.5 C21 4.5 25 8 25 15 Z" fill="#22D3EE" stroke="#0F172A" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M11 11 C13 9 19 9 21 11" fill="none" stroke="#FFFFFF" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M10 15 C9 20 11 23 10 27.5 M14 15 C15 20 13 24 14 28 M18 15 C17 20 19 24 18 28 M22 15 C23 20 21 23 22 27.5" fill="none" stroke="#06B6D4" stroke-width="2" stroke-linecap="round"/>
      <path d="M10 15 C9 20 11 23 10 27.5 M14 15 C15 20 13 24 14 28 M18 15 C17 20 19 24 18 28 M22 15 C23 20 21 23 22 27.5" fill="none" stroke="#0F172A" stroke-width="0.7" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: "seahorse",
    label: "Seahorse",
    hotspotX: 5,
    hotspotY: 6,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <path d="M13 7 L9 8.5 L12.5 10.5 C11.5 13 13 15.5 15 17.5 C16.5 19 16 22 14.5 24 C13 26 15.5 28.5 18 27 C20 25.8 18.5 23.5 17 24 C19.5 21.5 20.5 17 18.5 13.5 C19.5 10.5 18.5 5 14.5 4.5 C12.5 4.2 12 6 13 7 Z" fill="#F59E0B" stroke="#0F172A" stroke-width="1.35" stroke-linejoin="round"/>
      <path d="M19 13 L23 14.5 L20 17 Z" fill="#FDE047" stroke="#0F172A" stroke-width="1.1" stroke-linejoin="round"/>
      <circle cx="15" cy="7.2" r="1" fill="#0F172A"/>
    </svg>`,
  },
  {
    id: "pufferfish",
    label: "Pufferfish",
    hotspotX: 5,
    hotspotY: 14,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <path d="M16 4 L17.5 7 M23 7 L21 9.5 M27 15 L24 15.5 M24 23 L21.5 20.5 M16 26 L16 23 M8.5 23 L10.5 20.5 M5 15 L8 15.5 M8.5 7 L10.5 9.5" stroke="#0F172A" stroke-width="1.4" stroke-linecap="round"/>
      <circle cx="16" cy="15.5" r="8" fill="#FACC15" stroke="#0F172A" stroke-width="1.4"/>
      <path d="M23.5 15.5 L29 12 L28.5 19 Z" fill="#EAB308" stroke="#0F172A" stroke-width="1.2" stroke-linejoin="round"/>
      <circle cx="12" cy="13.5" r="1.7" fill="#FFFFFF" stroke="#0F172A" stroke-width="0.9"/>
      <circle cx="11.7" cy="13.5" r="0.8" fill="#0F172A"/>
      <ellipse cx="14.5" cy="19" rx="3.2" ry="1.8" fill="#FEF08A"/>
    </svg>`,
  },
];

function pickRandomIndex(excludeIdx: number): number {
  if (MARINE_CURSORS.length <= 1) return 0;
  let next = Math.floor(Math.random() * MARINE_CURSORS.length);
  if (next === excludeIdx) {
    next = (next + 1 + Math.floor(Math.random() * (MARINE_CURSORS.length - 1))) % MARINE_CURSORS.length;
  }
  return next;
}

export default function UnderwaterCursor() {
  useEffect(() => {
    if (typeof document === "undefined") return;

    let currentIdx = Math.floor(Math.random() * MARINE_CURSORS.length);

    const applyCursor = (idx: number) => {
      const spec = MARINE_CURSORS[idx];
      const root = document.documentElement;
      root.style.setProperty("--mbo-cursor", buildCursorCss(spec, "auto"));
      root.style.setProperty("--mbo-cursor-pointer", buildCursorCss(spec, "pointer"));
      root.dataset.mboCursor = spec.id;
    };

    applyCursor(currentIdx);

    const timer = window.setInterval(() => {
      currentIdx = pickRandomIndex(currentIdx);
      applyCursor(currentIdx);
    }, 5000);

    return () => {
      window.clearInterval(timer);
      const root = document.documentElement;
      root.style.removeProperty("--mbo-cursor");
      root.style.removeProperty("--mbo-cursor-pointer");
      delete root.dataset.mboCursor;
    };
  }, []);

  return null;
}
