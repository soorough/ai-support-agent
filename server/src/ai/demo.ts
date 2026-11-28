import type { AiClient } from "./types.js";

/**
 * Offline assistant, used when no OPENROUTER_API_KEY is configured (e.g. a fresh
 * `docker compose up`). It answers common questions from the same knowledge base
 * as the system prompt and hands everything else to the team. It never talks
 * about configuration: that's logged for developers at startup, not shown to users.
 */
interface Topic {
  keywords: RegExp;
  answer: string;
}

const TOPICS: Topic[] = [
  {
    keywords: /\b(price|pricing|cost|plans?|packages?|starter|growth|scale|how much|fees?|retainer)\b/i,
    answer: `Here are our monthly retainers (billed in advance, plus GST):

- **Starter** — ₹25,000/month: one channel (e.g. social media *or* SEO), a monthly report and email support.
- **Growth** — ₹60,000/month: up to three channels, bi-weekly reports and a dedicated account manager.
- **Scale** — custom pricing: full-funnel strategy, paid ads management, weekly calls and priority support.

There's a 3-month minimum, then plans run month-to-month. Want me to set up a free strategy call to find the right fit?`,
  },
  {
    keywords: /\b(services?|offer|do you do|seo|social|ads?|ppc|content|website|web design|influencer)\b/i,
    answer: `Virallens is a full-service digital marketing agency. We offer:

- **SEO** — audits, on-page optimisation, content strategy, local SEO and link earning.
- **Social media marketing** — strategy, content calendars, design, posting and community management.
- **Paid ads** — Google, Meta and LinkedIn campaigns with weekly optimisation.
- **Content marketing** — blogs, case studies, newsletters and short-form video scripts.
- **Web design & development** — conversion-focused landing pages and websites.
- **Influencer marketing** — creator discovery, outreach and campaign management.

Which of these are you most interested in?`,
  },
  {
    keywords: /\b(onboard|onboarding|get started|getting started|kick-?off|sign up|start working|proposal)\b/i,
    answer: `Getting started is simple:

1. **Free 30-minute strategy call** to understand your goals.
2. **Proposal and agreement** within 2 business days.
3. **Kick-off** — we request access to your ad accounts, analytics and social profiles.
4. **First strategy and content calendar** within 7–10 business days of kick-off.

Would you like the team to send you a link to book the strategy call?`,
  },
  {
    keywords: /\b(refunds?|cancel|cancellation|money back|notice|contract|minimum|commitment)\b/i,
    answer: `Here's how cancellations and refunds work:

- There's a **3-month minimum commitment**. After that, plans are month-to-month and can be cancelled with **30 days' written notice**.
- Retainer fees for work already delivered are **non-refundable**.
- If we haven't started any work, cancelling within **7 days of payment** gets you a **full refund**.

For anything specific to your account, your account manager or support@virallens.example can help.`,
  },
  {
    keywords: /\b(invoices?|billing|bill|pay|payment|upi|card|gst|tax)\b/i,
    answer: `Invoices go out on the **1st of each month** and are due within **7 days**. We accept bank transfer, UPI and cards, and GST is added to all invoices.

To change plans, just ask your account manager — upgrades apply from the next billing cycle.`,
  },
  {
    keywords: /\b(reports?|reporting|dashboard|analytics|results|metrics|roas)\b/i,
    answer: `You get a live dashboard plus a PDF summary — **monthly** on Starter, **bi-weekly** on Growth and **weekly** on Scale. Reports cover reach, engagement, traffic, leads and conversions, plus ad spend and ROAS where relevant.`,
  },
  {
    keywords: /\b(contact|human|person|agent|call|email|phone|hours|talk|speak|support)\b/i,
    answer: `You can reach the team at **support@virallens.example** — we reply within one business day, Monday to Friday, 10:00–19:00 IST.

If you'd like a strategy call, just say so and the team will email you a scheduling link.`,
  },
  {
    keywords: /\b(guarantee|guaranteed|promise|rank #?1|10x)\b/i,
    answer: `We can't guarantee specific results like a #1 ranking or a set number of followers — they depend on your market, competition, budget and platform changes. What we do promise is a data-driven strategy, transparent reporting and steady optimisation. A free strategy call is the best way to see what's realistic for you.`,
  },
  {
    keywords: /^\s*(hi|hello|hey|namaste|good (morning|afternoon|evening))\b/i,
    answer: `Hi! I'm Virallens Assist. I can help with our services, pricing, onboarding, reporting and billing. What would you like to know?`,
  },
];

const FALLBACK = `That's a great question, but it's one I can't answer well right now. The team can help: email **support@virallens.example** (we reply within one business day), or ask me to set up a free strategy call.

In the meantime, I can tell you about our services, pricing, onboarding, reporting or billing.`;

export function createDemoClient(): AiClient {
  return {
    async reply(messages) {
      const question = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
      // Guarantees are checked first so "guarantee #1 on Google" doesn't match SEO services.
      const ordered = [TOPICS[7]!, ...TOPICS.filter((_, i) => i !== 7)];
      return ordered.find((t) => t.keywords.test(question))?.answer ?? FALLBACK;
    },
  };
}
