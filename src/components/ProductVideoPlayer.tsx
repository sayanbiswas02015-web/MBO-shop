"use client";

import React from "react";

export function parseYouTubeEmbedUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    let videoId = "";

    if (host === "youtu.be") {
      videoId = u.pathname.replace(/^\/+/, "").split("/")[0] || "";
    } else if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
      if (u.pathname === "/watch") {
        videoId = u.searchParams.get("v") || "";
      } else if (u.pathname.startsWith("/shorts/")) {
        videoId = u.pathname.split("/")[2] || "";
      } else if (u.pathname.startsWith("/embed/")) {
        videoId = u.pathname.split("/")[2] || "";
      }
    }

    if (!videoId || !/^[A-Za-z0-9_-]{6,20}$/.test(videoId)) return null;
    return `https://www.youtube.com/embed/${videoId}?rel=0`;
  } catch {
    return null;
  }
}

interface ProductVideoPlayerProps {
  url: string;
  title?: string;
  poster?: string;
  className?: string;
  autoPlay?: boolean;
}

export default function ProductVideoPlayer({
  url,
  title = "Product video",
  poster,
  className = "h-full w-full",
  autoPlay = false,
}: ProductVideoPlayerProps) {
  const ytEmbed = parseYouTubeEmbedUrl(url);

  if (ytEmbed) {
    return (
      <iframe
        src={autoPlay ? `${ytEmbed}&autoplay=1` : ytEmbed}
        title={title}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        className={`border-0 bg-black ${className}`}
      />
    );
  }

  return (
    <video
      src={url}
      poster={poster}
      controls
      playsInline
      autoPlay={autoPlay}
      preload="metadata"
      className={`bg-black object-contain ${className}`}
    >
      Your browser does not support embedded product videos.
    </video>
  );
}
