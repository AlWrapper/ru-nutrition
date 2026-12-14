"use client";

import { use } from "react";
import { browser } from "react-dom";
import { useIndex } from "@/lib/client-data";
import { TIMEZONE } from "@/lib/dates";

export function formatUpdated(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    timeZone: TIMEZONE,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

export function LastUpdated() {
  use(browser("Shows the data's last-updated time in the reader's locale."));
  const index = useIndex();
  if (index.state !== "ready" || !index.data) return <p>Data last updated: …</p>;
  return (
    <p>
      Data last updated: <time dateTime={index.data.lastUpdated}>{formatUpdated(index.data.lastUpdated)}</time>
    </p>
  );
}
