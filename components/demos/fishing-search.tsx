import { type Catch, FishingSearch } from "@/components/ui/fishing-search";
import type { DemoProps } from "@/components/demos";
import type { Play } from "@/lib/hand";

const DISHES: Catch[] = [
  { id: "masala-dosa", title: "Masala dosa", detail: "Crisp, with potato inside" },
  { id: "samosa", title: "Samosa", detail: "Two, with green chutney" },
  { id: "chole-bhature", title: "Chole bhature", detail: "Come hungry" },
  { id: "pani-puri", title: "Pani puri", detail: "Six, one after the other" },
  { id: "vada-pav", title: "Vada pav", detail: "With a fried chilli" },
  { id: "misal-pav", title: "Misal pav", detail: "Very hot" },
  { id: "pav-bhaji", title: "Pav bhaji", detail: "Extra butter" },
  { id: "aloo-paratha", title: "Aloo paratha", detail: "With white butter" },
  { id: "litti-chokha", title: "Litti chokha", detail: "Straight from the coals" },
  { id: "poha", title: "Poha", detail: "Before ten in the morning" },
  { id: "idli-sambar", title: "Idli sambar", detail: "Soft as a pillow" },
  { id: "rajma-chawal", title: "Rajma chawal", detail: "Sundays only" },
  { id: "dal-makhani", title: "Dal makhani", detail: "Cooked all night" },
  { id: "momos", title: "Momos", detail: "Steamed, with red chutney" },
  { id: "kulfi", title: "Kulfi", detail: "Pistachio" },
  { id: "jalebi", title: "Jalebi", detail: "Still warm" },
  { id: "gulab-jamun", title: "Gulab jamun", detail: "Just one more" },
  { id: "masala-chai", title: "Masala chai", detail: "In a small glass" },
];

export function FishingSearchDemo({ values, paused, pretend }: DemoProps) {
  return (
    <div className={pretend ? "paper desk small" : "paper desk"}>
      <FishingSearch
        label={String(values.label)}
        items={DISHES}
        defaultQuery={pretend ? "" : "pa"}
        emptyHint={String(values.emptyHint)}
        paused={paused}
        style={{ margin: "0 auto", fontFamily: "var(--display)" }}
      />
    </div>
  );
}

/** Finds a dish and lands it, then looks for a pizza and gets a boot. */
export const playFishingSearch: Play = async (hand) => {
  await hand.move(0.4, 0.2, 1300);
  await hand.press(120);
  await hand.wait(300);
  await hand.type("pav", 260);
  await hand.wait(1100);
  await hand.move(0.45, 0.5, 900);
  await hand.wait(700);
  await hand.press(120);
  await hand.move(0.3, 0.72, 900);
  await hand.wait(2600);
  hand.tap("button");
  await hand.wait(700);
  await hand.type("pizza", 200);
  await hand.wait(3400);
  hand.tap("button");
  await hand.wait(1500);
};
