import type { DemoProps } from "@/components/demos";
import { FlagFuseBox, type Flag } from "@/components/ui/flag-fuse-box";
import type { Play } from "@/lib/hand";
import { filled, placeOf } from "./parts";

const FLAGS: Flag[] = [
  { id: "login", name: "Login" },
  { id: "catalog", name: "Catalog" },
  { id: "cart", name: "Cart", needs: ["catalog"] },
  { id: "payments", name: "Payments", needs: ["login"] },
  { id: "checkout", name: "Checkout", needs: ["cart", "payments"] },
  { id: "orders", name: "Orders", needs: ["checkout"] },
  { id: "reviews", name: "Reviews", needs: ["login"] },
  { id: "gifts", name: "Gifts", needs: ["cart"] },
];

export function FlagFuseBoxDemo({ values, paused, pretend }: DemoProps) {
  return (
    <FlagFuseBox
      flags={FLAGS.slice(0, Number(values.flags))}
      sound={!pretend}
      paused={paused}
      style={filled}
    />
  );
}

/** Looks at a flag, switches it off, tries one that needs it, and brings them all back. */
export const playFlagFuseBox: Play = async (hand) => {
  let root!: HTMLElement;
  await hand.until((one) => {
    root = one;
    return one.dataset.ready === "";
  });
  const go = (flag: number, ms: number) =>
    hand.move(...placeOf(root, `[data-spots] button:nth-child(${flag})`, 0.5, 0.62), ms);
  await hand.wait(900);
  await go(2, 1100);
  await hand.wait(1700);
  await hand.press(110);
  await hand.wait(2400);
  await go(5, 900);
  await hand.wait(300);
  await hand.press(110);
  await hand.wait(1900);
  await go(2, 900);
  await hand.wait(200);
  await hand.press(110);
  await hand.wait(1700);
  await hand.move(0.9, 0.9, 800);
  await hand.wait(1500);
};
