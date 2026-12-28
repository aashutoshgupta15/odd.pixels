import type { DemoProps } from "@/components/demos";
import { TightSchedule } from "@/components/ui/tight-schedule";
import type { Play } from "@/lib/hand";

const home = { id: "hotel", name: "Hotel", x: 90, y: 330 };
const stops = [
  { id: "museum", name: "Museum", x: 215, y: 85, stay: 90 },
  { id: "lake", name: "Lake", x: 470, y: 120, stay: 45 },
  { id: "lunch", name: "Lunch", x: 465, y: 305, stay: 60 },
  { id: "market", name: "Market", x: 320, y: 235, stay: 40 },
  { id: "tower", name: "Tower", x: 75, y: 165, stay: 30 },
  { id: "garden", name: "Garden", x: 340, y: 118, stay: 60 },
];
const route = ["museum", "lake", "lunch"];

export function TightScheduleDemo({ values, paused }: DemoProps) {
  const start = Number(values.start) * 60;
  return (
    <TightSchedule
      start={start}
      end={start + Number(values.hours) * 60}
      home={home}
      stops={stops}
      route={route}
      paused={paused}
      style={{ height: "100%", fontFamily: "var(--body)" }}
    />
  );
}

/** Pulls the band over the market, taps the tower, and then the garden is too much. */
export const playTightSchedule: Play = async (hand) => {
  let root!: HTMLElement;
  await hand.until((one) => {
    root = one;
    return !!one.style.getPropertyValue("--k");
  });
  /** From the board to fractions of the box. */
  const place = (x: number, y: number) => {
    const board = root.querySelector<HTMLElement>("[data-board]")!;
    const k = Number(root.style.getPropertyValue("--k"));
    return [
      (board.offsetLeft + board.clientWidth / 2 + (x - 280) * k) / root.clientWidth,
      (board.offsetTop + board.clientHeight / 2 + (y - 210) * k) / root.clientHeight,
    ] as const;
  };
  const tap = async (id: string, ms: number) => {
    const { x, y } = stops.find((stop) => stop.id === id)!;
    await hand.move(...place(x + 4, y + 6), ms);
    await hand.wait(150);
    await hand.press(110);
  };
  await hand.wait(1900);
  await hand.move(...place(478, 212), 1000);
  await hand.wait(250);
  await hand.drag(...place(326, 240), 1300);
  await hand.wait(2000);
  await tap("tower", 1000);
  await hand.wait(2300);
  await tap("garden", 1000);
  await hand.wait(700);
  await hand.move(...place(545, 60), 700);
  await hand.wait(3300);
  await tap("market", 900);
  await hand.wait(1000);
  await tap("tower", 900);
  await hand.wait(900);
  await hand.move(...place(560, 412), 900);
};
