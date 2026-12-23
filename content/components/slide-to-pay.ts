import type { ComponentEntry } from "@/lib/components";
import { htmlText, jsxAttribute } from "@/lib/usage";

const AMOUNT = "₹499";
const LABEL = "Slide to pay";
const HEADING = "To pay";
const SYMBOL = "₹";

export const slideToPay: ComponentEntry = {
  slug: "slide-to-pay",
  name: "Slide to pay",
  description:
    "A payment slider with a coin in a paper bill. Punch the coin out, slide it into the slot, and a receipt prints when the payment goes through.",
  teaser: "Punch the coin out of the bill, slide it in, and get a receipt.",
  keywords: "button payment checkout swipe confirm money buy shop range",
  kind: "swipe to pay button",
  group: "shops",
  about:
    "A slide-to-confirm control for the last step of a checkout. People drag a coin across to pay, so a stray tap can’t do it, and a receipt shows that the payment went through.",
  fits: [
    { where: "Checkout pages", how: "Use it in place of the last “Pay now” button." },
    { where: "Food, taxi and delivery apps", how: "Confirm an order with one thumb." },
    { where: "Wallet and money apps", how: "Confirm a transfer or a bill before the money moves." },
    {
      where: "Tips and donations",
      how: "Make giving a small amount feel like dropping in a coin.",
    },
  ],
  controls: [
    { key: "amount", label: "Amount", type: "text", value: AMOUNT, maxLength: 12 },
    { key: "label", label: "Words on the track", type: "text", value: LABEL, maxLength: 18 },
    { key: "heading", label: "Heading on the bill", type: "text", value: HEADING, maxLength: 12 },
    { key: "symbol", label: "Symbol on the coin", type: "text", value: SYMBOL, maxLength: 1 },
  ],
  props: [
    {
      name: "amount",
      required: true,
      description:
        "What is being paid, ready to read, such as ₹499. A new amount prints a new bill.",
    },
    {
      name: "onPay",
      description:
        "Takes the payment. Return a promise, and the coin rolls under the track until it’s done. Return false or throw if the payment failed.",
    },
    { name: "label", default: LABEL, description: "The words on the track, before the amount." },
    { name: "heading", default: HEADING, description: "The heading on the bill." },
    { name: "symbol", default: SYMBOL, description: "What is stamped on the coin." },
    {
      name: "resetAfter",
      description:
        "Prints a new bill this many milliseconds after paying. Leave it out to stay paid.",
    },
    { name: "disabled", default: "false", description: "Turns the slider off." },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the outer element. React only." },
    {
      name: "style",
      description: "Styles for the outer element. Font size scales all of it. React only.",
    },
  ],
  notes: [
    "It only shows the payment. Take the money yourself in onPay, and confirm it on your server.",
    "If the payment fails, the slot gives the coin back, the track says so, and people can try again.",
    "Letting go early rolls the coin back, so nobody pays by accident.",
    "It’s 440 pixels wide with text of 18 pixels. In a narrower space, make the font size smaller too, so the words still fit.",
    "The track follows the colour of the text: it’s dark when the text is light, and light when the text is dark.",
    "With a keyboard, hold Enter or Space to roll the coin, or move it with the arrow keys. Escape sends it back. Screen readers hear whether the payment went through.",
    "With reduced motion turned on, the bill is already printed, nothing moves by itself, and the receipt appears at once.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `import { SlideToPay } from "@/components/ui/slide-to-pay";

<SlideToPay
  amount=${jsxAttribute(String(v.amount))}${v.label === LABEL ? "" : `\n  label=${jsxAttribute(String(v.label))}`}${v.heading === HEADING ? "" : `\n  heading=${jsxAttribute(String(v.heading))}`}${v.symbol === SYMBOL ? "" : `\n  symbol=${jsxAttribute(String(v.symbol))}`}
  onPay={async () => {
    // Take the payment here. Return false if it failed.
    await new Promise((done) => setTimeout(done, 1500));
  }}
/>`,
    html: (v, source) => `<div id="slide-to-pay">
  <canvas aria-hidden="true"></canvas>
  <div role="slider" tabindex="0" aria-label="${htmlText(`${v.label} ${v.amount}`)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-valuetext="Hold Enter, or press the right arrow, to pay"></div>
  <span role="status"></span>
</div>

<style>
  #slide-to-pay { position: relative; width: 24.4444em; max-width: 100%; height: 8.7778em; margin: 24px; font: 18px/1 sans-serif; user-select: none; -webkit-user-select: none }
  #slide-to-pay > canvas { position: absolute; max-width: none; pointer-events: none }
  #slide-to-pay > [role="slider"] { position: absolute; left: 1.3889em; bottom: 0.5em; width: 3.6667em; height: 3.6667em; border-radius: 50%; outline: none; touch-action: pan-y; -webkit-tap-highlight-color: transparent }
  #slide-to-pay > [role="status"] { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
</style>

<script type="module">
${source}

mountSlideToPay(document.getElementById("slide-to-pay"), {
  amount: ${JSON.stringify(v.amount)},${v.label === LABEL ? "" : `\n  label: ${JSON.stringify(v.label)},`}${v.heading === HEADING ? "" : `\n  heading: ${JSON.stringify(v.heading)},`}${v.symbol === SYMBOL ? "" : `\n  symbol: ${JSON.stringify(v.symbol)},`}
  onPay: async () => {
    // Take the payment here. Return false if it failed.
    await new Promise((done) => setTimeout(done, 1500));
  },
});
</script>`,
  },
};
