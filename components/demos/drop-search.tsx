"use client";

import { useMemo } from "react";
import type { DemoProps } from "@/components/demos";
import { type DropItem, DropSearch } from "@/components/ui/drop-search";
import type { Play } from "@/lib/hand";

interface City extends DropItem {
  zone: string;
}

const CITIES: City[] = [
  { label: "Tokyo", hint: "Japan", zone: "Asia/Tokyo" },
  { label: "Mumbai", hint: "India", zone: "Asia/Kolkata" },
  { label: "Lisbon", hint: "Portugal", zone: "Europe/Lisbon" },
  { label: "Cairo", hint: "Egypt", zone: "Africa/Cairo" },
  { label: "Toronto", hint: "Canada", zone: "America/Toronto" },
  { label: "Jaipur", hint: "India", zone: "Asia/Kolkata" },
  { label: "Oslo", hint: "Norway", zone: "Europe/Oslo" },
  { label: "São Paulo", hint: "Brazil", zone: "America/Sao_Paulo" },
  { label: "Seoul", hint: "South Korea", zone: "Asia/Seoul" },
  { label: "Nairobi", hint: "Kenya", zone: "Africa/Nairobi" },
  { label: "Paris", hint: "France", zone: "Europe/Paris" },
  { label: "Kolkata", hint: "India", zone: "Asia/Kolkata" },
  { label: "Lima", hint: "Peru", zone: "America/Lima" },
  { label: "Istanbul", hint: "Türkiye", zone: "Europe/Istanbul" },
  { label: "Sydney", hint: "Australia", zone: "Australia/Sydney" },
  { label: "Hanoi", hint: "Vietnam", zone: "Asia/Ho_Chi_Minh" },
  { label: "Madrid", hint: "Spain", zone: "Europe/Madrid" },
  { label: "Bengaluru", hint: "India", zone: "Asia/Kolkata" },
  { label: "Reykjavík", hint: "Iceland", zone: "Atlantic/Reykjavik" },
  { label: "Marrakesh", hint: "Morocco", zone: "Africa/Casablanca" },
  { label: "Rome", hint: "Italy", zone: "Europe/Rome" },
  { label: "Bangkok", hint: "Thailand", zone: "Asia/Bangkok" },
  { label: "New York", hint: "United States", zone: "America/New_York" },
  { label: "Delhi", hint: "India", zone: "Asia/Kolkata" },
  { label: "Accra", hint: "Ghana", zone: "Africa/Accra" },
  { label: "Vienna", hint: "Austria", zone: "Europe/Vienna" },
  { label: "Kyoto", hint: "Japan", zone: "Asia/Tokyo" },
  { label: "Bogotá", hint: "Colombia", zone: "America/Bogota" },
  { label: "Dubai", hint: "United Arab Emirates", zone: "Asia/Dubai" },
  { label: "Porto", hint: "Portugal", zone: "Europe/Lisbon" },
  { label: "Mexico City", hint: "Mexico", zone: "America/Mexico_City" },
  { label: "Berlin", hint: "Germany", zone: "Europe/Berlin" },
  { label: "Colombo", hint: "Sri Lanka", zone: "Asia/Colombo" },
  { label: "Auckland", hint: "New Zealand", zone: "Pacific/Auckland" },
  { label: "Havana", hint: "Cuba", zone: "America/Havana" },
  { label: "Singapore", hint: "Singapore", zone: "Asia/Singapore" },
  { label: "London", hint: "United Kingdom", zone: "Europe/London" },
  { label: "Varanasi", hint: "India", zone: "Asia/Kolkata" },
  { label: "Athens", hint: "Greece", zone: "Europe/Athens" },
  { label: "Cape Town", hint: "South Africa", zone: "Africa/Johannesburg" },
  { label: "Kathmandu", hint: "Nepal", zone: "Asia/Kathmandu" },
  { label: "Stockholm", hint: "Sweden", zone: "Europe/Stockholm" },
  { label: "Buenos Aires", hint: "Argentina", zone: "America/Argentina/Buenos_Aires" },
  { label: "Lagos", hint: "Nigeria", zone: "Africa/Lagos" },
];

const timeIn = (timeZone: string) =>
  new Date().toLocaleTimeString("en-US", { timeZone, hour: "numeric", minute: "2-digit" });

export function DropSearchDemo({ values, paused, pretend }: DemoProps) {
  const many = pretend ? 28 : Number(values.words);
  const items = useMemo(() => CITIES.slice(0, many), [many]);
  return (
    <DropSearch
      items={items}
      label={String(values.label)}
      page={(city) => `It’s ${timeIn(city.zone)} there now.`}
      paused={paused}
      style={{ height: "100%", border: "1px solid #212121", fontFamily: "var(--body)" }}
    />
  );
}

/** Looks around in the pool, finds Tokyo and opens it, then searches for a city that isn't there. */
export const playDropSearch: Play = async (hand) => {
  const back = () => hand.until((pool) => pool.dataset.state === "pool");
  await back();
  await hand.wait(900);
  await hand.move(0.25, 0.55, 1200);
  await hand.wait(900);
  await hand.move(0.7, 0.72, 1100);
  await hand.wait(1000);
  await hand.move(0.3, 0.13, 1000);
  await hand.press(120);
  await hand.wait(300);
  await hand.type("to", 420);
  await hand.wait(2200);
  await hand.type("ky", 300);
  await hand.wait(1700);
  hand.tap("[role=option]");
  await hand.until((pool) => pool.dataset.state === "open");
  await hand.wait(700);
  await hand.move(0.1, 0.12, 1000);
  await hand.wait(500);
  hand.tap("[data-back]");
  await back();
  hand.tap("[data-clear]");
  await hand.wait(900);
  await hand.type("moon", 260);
  await hand.wait(2000);
  hand.tap("[data-clear]");
};
