import type { PeekItem } from "@/components/ui/peek-ball";

/** A picture of 1200 by 800, drawn in code. */
const draw = (shapes: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">${shapes}</svg>`,
  )}`;
const paint = (color: string) => `<rect width="1200" height="800" fill="${color}"/>`;
const circle = (x: number, y: number, r: number, color: string) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
const shape = (d: string, color: string) => `<path d="${d}" fill="${color}"/>`;
const line = (d: string, color: string, width: number) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const many = (count: number, one: (i: number) => string) =>
  Array.from({ length: count }, (_, i) => one(i)).join("");

/** Eight made-up projects. */
export const PROJECTS: PeekItem[] = [
  {
    title: "Mango",
    note: "Juice bar app",
    color: "#FFB300",
    image: draw(
      paint("#FFB300") +
        circle(600, 410, 380, "#FFC93D") +
        shape(
          "M430 250C560 130 800 190 850 380C895 555 760 680 600 670C420 660 320 540 345 410C355 345 385 290 430 250Z",
          "#FF6B1A",
        ) +
        shape(
          "M430 250C560 130 800 190 850 380C700 300 560 330 470 460C420 535 380 540 345 520C330 480 335 440 345 410C355 345 385 290 430 250Z",
          "#FF8F1F",
        ) +
        shape("M560 195C590 90 720 50 840 90C790 190 680 230 560 195Z", "#12803C") +
        line("M560 195C640 170 720 135 790 108", "#0B5C2A", 10) +
        circle(470, 340, 26, "#FFE08A"),
    ),
  },
  {
    title: "Night bus",
    note: "Late timetable",
    color: "#5B6CFF",
    image: draw(
      paint("#1A1B5E") +
        many(26, (i) => circle((i * 331) % 1200, (i * 97) % 380, 3 + (i % 3) * 2, "#AEB6FF")) +
        circle(900, 170, 80, "#FFE9A8") +
        paint("none") +
        shape("M0 610H1200V800H0Z", "#0F0F3D") +
        `<rect x="250" y="270" width="700" height="350" rx="60" fill="#5B6CFF"/>` +
        `<rect x="250" y="500" width="700" height="46" fill="#FF5C7A"/>` +
        many(
          4,
          (i) =>
            `<rect x="${300 + i * 155}" y="325" width="130" height="120" rx="22" fill="#FFE9A8"/>`,
        ) +
        circle(400, 620, 68, "#0A0A29") +
        circle(400, 620, 28, "#AEB6FF") +
        circle(800, 620, 68, "#0A0A29") +
        circle(800, 620, 28, "#AEB6FF"),
    ),
  },
  {
    title: "Kite day",
    note: "Festival poster",
    color: "#FF4F79",
    image: draw(
      paint("#FF8FA6") +
        shape("M0 560C250 480 420 640 700 570C900 520 1060 560 1200 510V800H0Z", "#FF6F8F") +
        shape("M600 90L850 340L600 700L350 340Z", "#FFF3E0") +
        shape("M600 90L850 340H600Z", "#FF2F5F") +
        shape("M600 340V700L350 340Z", "#3A1D6E") +
        shape("M600 340H850L600 700Z", "#FFC53D") +
        line("M600 700C640 760 560 770 600 830", "#3A1D6E", 10) +
        line("M600 90V700M350 340H850", "#3A1D6E", 8),
    ),
  },
  {
    title: "Slow tea",
    note: "Shop and journal",
    color: "#2FBF8F",
    image: draw(
      paint("#0F5C4A") +
        circle(600, 420, 350, "#177A62") +
        line("M520 250C480 200 560 170 520 110", "#BFF0DC", 20) +
        line("M620 250C580 200 660 170 620 110", "#BFF0DC", 20) +
        `<ellipse cx="590" cy="650" rx="330" ry="46" fill="#0A4437"/>` +
        line("M800 400C930 370 930 560 770 550", "#FFF6E5", 40) +
        shape("M340 320H840C840 520 760 640 590 640C420 640 340 520 340 320Z", "#FFF6E5") +
        `<ellipse cx="590" cy="320" rx="250" ry="52" fill="#E8D9BC"/>` +
        `<ellipse cx="590" cy="328" rx="214" ry="38" fill="#C7772E"/>` +
        shape("M540 450C590 400 680 420 690 500C630 540 550 520 540 450Z", "#2FBF8F"),
    ),
  },
  {
    title: "Moon post",
    note: "Letters to space",
    color: "#B98CFF",
    image: draw(
      paint("#2B1458") +
        circle(600, 400, 330, "#EADCFF") +
        circle(480, 260, 60, "#D2BBF5") +
        circle(770, 540, 84, "#D2BBF5") +
        circle(760, 240, 34, "#D2BBF5") +
        `<g transform="rotate(-10 600 420)"><rect x="380" y="290" width="440" height="280" rx="24" fill="#FF5A4F"/>` +
        shape("M392 300L600 460L808 300Z", "#FF8B70") +
        line("M392 302L600 462L808 302", "#2B1458", 12) +
        circle(600, 462, 40, "#FFD75E") +
        "</g>",
    ),
  },
  {
    title: "Tiny farm",
    note: "Balcony garden kit",
    color: "#8BD13F",
    image: draw(
      paint("#D9F2A6") +
        circle(860, 200, 100, "#FFCB3D") +
        shape("M0 640H1200V800H0Z", "#8BD13F") +
        line("M600 520V260", "#2C7A2E", 26) +
        shape("M600 380C470 390 380 320 370 200C500 190 590 260 600 380Z", "#3FA33F") +
        shape("M600 310C610 190 700 120 830 130C830 250 740 330 600 310Z", "#58BF45") +
        shape("M400 500H800L750 730H450Z", "#E2683C") +
        `<rect x="370" y="460" width="460" height="80" rx="16" fill="#F2834F"/>`,
    ),
  },
  {
    title: "Loud radio",
    note: "Web player",
    color: "#FF6A2B",
    image: draw(
      paint("#FFD9B8") +
        many(5, (i) => circle(600, 400, 560 - i * 70, i % 2 ? "#FFD9B8" : "#FFC394")) +
        line("M720 260L860 80", "#4A1A0C", 14) +
        `<rect x="290" y="240" width="620" height="380" rx="56" fill="#FF6A2B"/>` +
        circle(460, 430, 120, "#4A1A0C") +
        circle(460, 430, 78, "#FF9A5C") +
        circle(460, 430, 30, "#4A1A0C") +
        `<rect x="630" y="320" width="220" height="90" rx="20" fill="#FFF1DD"/>` +
        line("M770 330V400", "#E5262B", 10) +
        circle(680, 510, 44, "#4A1A0C") +
        circle(800, 510, 44, "#4A1A0C"),
    ),
  },
  {
    title: "Deep swim",
    note: "Pool finder",
    color: "#23B5E8",
    image: draw(
      paint("#23B5E8") +
        many(6, (i) =>
          line(
            `M-60 ${110 + i * 125}q100 -60 200 0t200 0t200 0t200 0t200 0t200 0t200 0`,
            i % 2 ? "#7FDCF7" : "#1293C9",
            30,
          ),
        ) +
        circle(600, 400, 250, "#FFFFFF") +
        `<circle cx="600" cy="400" r="190" fill="none" stroke="#FF4B4B" stroke-width="120" stroke-dasharray="149.2 149.2"/>` +
        circle(600, 400, 122, "#1293C9") +
        circle(560, 370, 26, "#7FDCF7"),
    ),
  },
];
