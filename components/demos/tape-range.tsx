import { TapeRange } from "@/components/ui/tape-range";
import type { DemoProps } from "@/components/demos";
import type { Play } from "@/lib/hand";

/** How many products a made-up shop has in each part of the price range, from cheap to dear. */
const SHELVES = [2, 4, 7, 11, 13, 10, 12, 8, 9, 6, 5, 7, 4, 3, 4, 2, 1, 2, 1, 1];

export function TapeRangeDemo({ values, pretend }: DemoProps) {
  const max = Number(values.max);
  const prices = SHELVES.flatMap((products, shelf) =>
    Array.from({ length: products }, (_, i) => ((shelf + (i + 0.5) / products) / 20) * max),
  );
  return (
    <div className={pretend ? "paper desk small" : "paper desk"}>
      <TapeRange
        // Starts again when the highest price changes.
        key={max}
        label={String(values.label)}
        max={max}
        step={50}
        defaultValue={pretend ? undefined : [max * 0.2, max * 0.7]}
        items={prices}
        summary={(count) => `${count} ${count === 1 ? "product" : "products"}`}
        format={(price) => `$${price.toLocaleString("en-US")}`}
        style={{ width: pretend ? 600 : 720, margin: "0 auto", fontFamily: "var(--display)" }}
      />
    </div>
  );
}

/** Rolls both ends in, slides the tape along, then lets it all shoot back. */
export const playTapeRange: Play = async (hand) => {
  await hand.wait(400);
  await hand.move(0.12, 0.63, 1300);
  await hand.wait(200);
  await hand.drag(0.32, 0.65, 1300);
  await hand.wait(300);
  await hand.move(0.88, 0.63, 1100);
  await hand.wait(150);
  await hand.drag(0.66, 0.65, 1200);
  await hand.wait(400);
  await hand.move(0.49, 0.64, 700);
  await hand.wait(150);
  await hand.drag(0.68, 0.62, 1100);
  await hand.drag(0.42, 0.64, 1300);
  await hand.wait(500);
  await hand.move(0.88, 0.14, 1000);
  await hand.wait(150);
  await hand.press(120);
  hand.tap("[data-reset]");
  await hand.wait(2200);
};
