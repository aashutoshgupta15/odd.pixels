import type { ComponentEntry } from "@/lib/components";
import { htmlText, jsxAttribute } from "@/lib/usage";

const RETRY = "Try now";

export const tinCanNotice: ComponentEntry = {
  slug: "tin-can-notice",
  name: "Tin can notice",
  description:
    "A notice for when the connection drops. The string between two tin cans writes “offline”. Back online, it snaps tight, and the changes that waited slide along it.",
  teaser: "The string between two tin cans writes “offline”, then snaps tight.",
  keywords:
    "offline online connection network internet lost reconnect retry toast banner alert status sync wifi",
  kind: "offline notification",
  group: "waiting",
  about:
    "A “no internet connection” message for web apps. It appears when the connection drops, says how many changes are waiting to be saved, and leaves once everything has been sent.",
  fits: [
    { where: "Chat and messaging apps", how: "Tell people their messages will go out later." },
    {
      where: "Notes and document editors",
      how: "Say that the work is safe while there’s no connection.",
    },
    {
      where: "Apps used on the move",
      how: "Cover trains, lifts and weak signal in travel or delivery apps.",
    },
    { where: "Forms and field work", how: "Show how many entries are still waiting to be sent." },
  ],
  controls: [
    {
      key: "pending",
      label: "Changes that wait",
      type: "range",
      value: 3,
      min: 0,
      max: 8,
      step: 1,
    },
    { key: "retryLabel", label: "Button", type: "text", value: RETRY, maxLength: 20 },
  ],
  props: [
    {
      name: "pending",
      default: "0",
      description:
        "How many changes wait to be sent. Once online, the notice stays until this is 0. In HTML, set data-pending.",
    },
    {
      name: "online",
      description:
        "Leave it out to follow the browser, or set it if you watch the connection yourself. In HTML, set data-online to true or false.",
    },
    {
      name: "check",
      description:
        "Asks your own server. Return true, or a promise of true, if it answers. Without it, only the browser is asked.",
    },
    {
      name: "onChange",
      description: "Called with true or false when the connection comes or goes.",
    },
    {
      name: "onRetry",
      description:
        "What the button does, instead of looking for the connection again. Return a promise to show that it’s trying.",
    },
    { name: "retryLabel", default: RETRY, description: "The words on the button." },
    {
      name: "offlineText",
      description: "Gets the number of changes that wait, and returns the words under the cans.",
    },
    {
      name: "onlineText",
      description:
        "Gets the number of changes and whether they’re all sent, and returns the words once online.",
    },
    {
      name: "stay",
      default: "3200",
      description:
        "How long it stays once everything is sent, in milliseconds. Infinity keeps it there.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the outer element. React only." },
    { name: "style", description: "Styles for the outer element. React only." },
  ],
  notes: [
    "It only shows the notice. Keep the changes people make while offline, and send them yourself.",
    "While the connection is there it takes no room. Put it where it can be seen, such as fixed to the bottom of the window.",
    "A browser can say it’s online when nothing gets through, so give it a check. It’s asked at the start, when the browser notices a change, and every 5 seconds while offline.",
    "At most five notes hang on the string. The words always give the real number.",
    "Move over the string to pluck it.",
    "The string always writes “offline”, so translate the words under it with offlineText and onlineText.",
    "It’s up to 600 pixels wide, and shrinks to fit. The labels on the cans use the font of the element around them.",
    "Screen readers hear when the connection goes, and when it’s back.",
    "With reduced motion turned on, the word and the straight string are simply there.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `import { TinCanNotice } from "@/components/ui/tin-can-notice";

<TinCanNotice
  pending={unsent.length}${v.retryLabel === RETRY ? "" : `\n  retryLabel=${jsxAttribute(String(v.retryLabel))}`}
  // Any small file on your server will do.
  check={async () => (await fetch("/ping", { cache: "no-store" })).ok}
  style={{ position: "fixed", bottom: 24, left: 0, right: 0, margin: "0 auto" }}
/>`,
    html: (v, source) => `<section id="tin-can-notice" aria-label="Connection" data-pending="0">
  <span role="status"></span>
  <div data-card>
    <canvas aria-hidden="true"></canvas>
    <p data-words aria-hidden="true"></p>
    <button type="button">${htmlText(String(v.retryLabel))}</button>
  </div>
</section>

<style>
  #tin-can-notice { position: fixed; bottom: 24px; left: 0; right: 0; width: 600px; max-width: 100%; margin: 0 auto; font: 500 17px/1.4 sans-serif; letter-spacing: -0.01em; text-align: center }
  #tin-can-notice [role="status"] { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
  #tin-can-notice [data-card] { display: none; box-sizing: border-box; padding: 12px 12px 20px; border-radius: 26px; background: #2447E0; box-shadow: 0 18px 40px -16px rgba(10, 26, 122, 0.8); color: #FFF }
  #tin-can-notice canvas { display: block; width: 100%; aspect-ratio: 640 / 204 }
  #tin-can-notice p { margin: 4px 12px 0; text-wrap: balance }
  #tin-can-notice button { min-height: 44px; margin: 12px auto 0; padding: 0 16px; border: 0; border-radius: 12px; background: #FFD43B; color: #131F6B; font: inherit; font-size: 16px; font-weight: 700; cursor: pointer }
</style>

<script type="module">
${source}

const notice = document.getElementById("tin-can-notice");
mountTinCanNotice(notice, {${v.retryLabel === RETRY ? "" : `\n  retryLabel: ${JSON.stringify(v.retryLabel).replaceAll("<", "\\u003c")},`}
  // Any small file on your server will do.
  check: async () => (await fetch("/ping", { cache: "no-store" })).ok,
});

// Call this when a change has to wait, and when it has been sent.
function setPending(changes) {
  notice.dataset.pending = changes;
}
</script>`,
  },
};
