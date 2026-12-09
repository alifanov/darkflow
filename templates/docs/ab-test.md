# A/B tests — top of the funnel

How an agent runs a hypothesis with `Method: A/B` (`docs/agent-workflow.md` → *Hypotheses:
fields, measurement, verdict*). Only where there is traffic: a landing page or the signup step.
Lower in the funnel there is too little data to split — use `before/after`, one bet at a time.

## 1. Flag with a split by visitor

- **Name:** `ab_<hypothesis id>`, e.g. `ab_h042`. Two variants: `A` (current) and `B` (the change).
- **Assignment:** on the first visit pick `A`/`B` at random (50/50) and store it in a first-party
  cookie of the same name, `Max-Age` ≥ the measurement window. The same visitor always sees the
  same variant. Never assign by time, by device or by any other attribute — that is not a split.
- **Server side when the stack allows** (Next.js middleware, an edge function, the server
  template): no flash of the wrong variant, and the variant is known before the first event.
  Client-only sites: assign in an inline script in `<head>`, before the analytics snippet.
- **Bots and the owner** are excluded the same way they are for analytics — no special code.

```ts
// Next.js middleware — the whole mechanism (ponytail: one test per page, no framework)
const name = "ab_h042";
const variant = req.cookies.get(name)?.value ?? (Math.random() < 0.5 ? "A" : "B");
const res = NextResponse.next();
if (!req.cookies.has(name)) res.cookies.set(name, variant, { maxAge: 60 * 60 * 24 * 30, path: "/" });
```

## 2. The variant on every analytics event

Attach the variant as an event property so the funnel can be split by it:

- OpenPanel: `op.setGlobalProperties({ ab_h042: variant })` right after init — every later event
  carries it, the exposure (`screen_view` of the page) and the conversion alike.
- Other tools: the equivalent "super property" / global property. If the tool has none, add the
  property to the exposure event and to the conversion event explicitly.

Check before starting the window: open the page twice in clean sessions, confirm both variants
appear and the events carry the property (`~/.darkflow/openpanel` export of the last hour).

## 3. Verdict

- On the `until` date only — **no peeking**: stopping as soon as B looks ahead picks noise.
- Conversion = conversion events / exposure events, **per variant**, each variant over its
  minimum data (100 visits/signups per variant by default).
- B clearly better → `confirmed`, B ships to everyone. Otherwise → `refuted`, A stays.
- **Either way, clean up in the same task:** remove the losing variant, the flag, the cookie and
  the global property. A finished test leaves no code behind.

## Limits

- One test per page at a time; tests on different pages may run together.
- Little traffic catches only large effects — test a different offer or layout, not a button colour.
- Payment is never A/B-tested on price here: price changes go through the human (gate «Money»).
