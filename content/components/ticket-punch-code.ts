import type { ComponentEntry } from "@/lib/components";
import { jsxAttribute } from "@/lib/usage";

const TITLE = "YOUR CODE";
const LENGTH = 6;

const VERIFY = `// Ask your server. Return true if the code is right.
    const answer = await fetch("/api/verify", { method: "POST", body: code });
    if (answer.status >= 500) throw new Error("Could not check the code");
    return answer.ok;`;

export const ticketPunchCode: ComponentEntry = {
  slug: "ticket-punch-code",
  name: "Ticket punch code",
  description:
    "An input for one-time codes. A press punches each digit out of a paper ticket. The right code tears off the stub, and a wrong one jams the press.",
  teaser: "Punch your code into a ticket. The right one tears off the stub.",
  keywords: "otp pin passcode verification verify login sign in 2fa two-factor sms auth form field",
  kind: "OTP input",
  group: "accounts",
  about:
    "A one-time password field for the step where people type the code you sent them. It takes 4 to 8 digits, accepts a pasted code, and shows clearly whether the code was right or wrong.",
  fits: [
    { where: "Sign-in and sign-up screens", how: "Check a code sent by text message or email." },
    { where: "Two-factor authentication", how: "Ask for the code from an authenticator app." },
    {
      where: "Ticket, cinema and event apps",
      how: "Let people in with a booking code, on a real-looking ticket.",
    },
    { where: "Banking and payment apps", how: "Ask for a code or PIN before something important." },
  ],
  controls: [
    { key: "title", label: "Words on the ticket", type: "text", value: TITLE, maxLength: 24 },
    { key: "length", label: "Digits", type: "range", value: LENGTH, min: 4, max: 8, step: 1 },
  ],
  props: [
    {
      name: "onVerify",
      required: true,
      description:
        "Gets the code once every digit is in. Return true, or a promise of true, to let them in. Throw if it couldn’t be checked.",
    },
    { name: "onSuccess", description: "Called with the code when the stub tears off." },
    {
      name: "length",
      default: String(LENGTH),
      description: "How many digits the code has. A new length starts again.",
    },
    { name: "title", default: TITLE, description: "Printed on the ticket." },
    {
      name: "label",
      default: "One-time code",
      description: "What screen readers call the input. React only.",
    },
    {
      name: "hint",
      default: "Enter the code we sent you.",
      description: "The line under the ticket, before anything has happened.",
    },
    {
      name: "wrongMessage",
      default: "That code didn’t work. Try again.",
      description: "The line under the ticket after a wrong code.",
    },
    {
      name: "successMessage",
      default: "You’re in.",
      description: "The line under the ticket after the right code.",
    },
    {
      name: "autoFocus",
      default: "false",
      description: "Puts the cursor in the input straight away. React only.",
    },
    {
      name: "resetAfter",
      description:
        "Puts in a new ticket this many milliseconds after success. Leave it out to stay open.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the outer element. React only." },
    { name: "style", description: "Styles for the outer element. React only." },
  ],
  notes: [
    "It doesn’t send or check codes. Do both on your server, and limit how often people can try.",
    "It’s one real input, so pasting works, and phones can offer the code from a message.",
    "Backspace puts the last piece of paper back into its hole.",
    "After a wrong code the pieces go back, the input is empty again, and people can retry.",
    "It takes digits only, and looks best with 4 to 8 of them.",
    "The drawing is 600 pixels wide and shrinks to fit. The digits use the font of the element around them.",
    "The press and the bed follow the colour of the text: they’re grey when the text is light, and blue when it’s dark.",
    "Screen readers hear when the code is being checked, and whether it worked.",
    "With reduced motion turned on, the pieces, the stub and the colours change at once instead of flying about.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `import { TicketPunchCode } from "@/components/ui/ticket-punch-code";

<TicketPunchCode${v.length === LENGTH ? "" : `\n  length={${v.length}}`}${v.title === TITLE ? "" : `\n  title=${jsxAttribute(String(v.title))}`}
  onVerify={async (code) => {
    ${VERIFY}
  }}
/>`,
    html: (v, source) => `<div id="ticket-punch-code">
  <div>
    <canvas aria-hidden="true"></canvas>
    <input type="text" inputmode="numeric" autocomplete="one-time-code" aria-label="One-time code" aria-describedby="ticket-punch-code-status" />
  </div>
  <p id="ticket-punch-code-status" role="status">Enter the code we sent you.</p>
</div>

<style>
  #ticket-punch-code { width: 600px; max-width: 100%; font: 600 17px/1.6 sans-serif; text-align: center }
  #ticket-punch-code > div { position: relative; aspect-ratio: 600 / 292 }
  #ticket-punch-code canvas { position: absolute; left: 0; top: 0; width: 100%; height: 100% }
  #ticket-punch-code input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; padding: 0; border: 0; font-size: 16px; opacity: 0; cursor: text }
  #ticket-punch-code p { min-height: 1.6em; margin: 8px 0 0 }
</style>

<script type="module">
${source}

mountTicketPunchCode(document.getElementById("ticket-punch-code"), {${v.length === LENGTH ? "" : `\n  length: ${v.length},`}${v.title === TITLE ? "" : `\n  title: ${JSON.stringify(v.title)},`}
  onVerify: async (code) => {
    ${VERIFY}
  },
});
</script>`,
  },
};
