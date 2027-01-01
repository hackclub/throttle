import {
  DAY_ENDS_HOUR,
  DAY_MINUTES,
  FREEZE_FROM,
  RESOLUTION_MIN_DAYS,
  RESOLUTION_PERCENT,
  STREAK_BONUSES,
} from "@/lib/streaks";
import { FUEL_PER_HOUR, TIERS } from "@/lib/tiers";

// What the help bot can answer in #throttle-help. The AI only picks one of these
// by id and never writes anything itself. Each id is also a shortcut: a helper
// typing ?end in a thread posts that answer.
//
// To add one, copy an entry. Keep the text short and only say what's true on the
// site, because people will plan around it. If a rule changes, change it in
// src/content/docs too. Leave out anything that needs a person to decide.
// Written the way Shadow talks: lowercase, short, no em dashes.

export type HelpAnswer = {
  /** Lowercase letters only, since it's typed as a shortcut. */
  id: string;
  /** Shown above the answer. */
  question: string;
  /** Tells the AI when this one fits, and when it doesn't. Makers never see it. */
  when: string;
  /** Slack formatting: *bold*, no markdown links. */
  text: string;
  /** Page on the site with the rest. */
  page?: string;
};

export const HELP_ANSWERS: HelpAnswer[] = [
  {
    id: "end",
    question: "When does Throttle end?",
    when: "Asks when Throttle ends, how long it runs, what the deadline is, or if it will be extended.",
    text: "*February 28, 2027* for now! it might get extended, we'll let you know in late February",
    page: "/docs/faq",
  },
  {
    id: "grant",
    question: "How does the funding work?",
    when: "Asks how the grant or funding works, if it's per hour or by BOM, what the rates are, or what the grant limit is. Not for when a BOM costs more than the grant, and not for a grant that hasn't arrived.",
    text: `you get what your project costs, up to your approved design hours × your tier rate. that's *$${TIERS[1].rate.toFixed(2)}* an hour for Tier 1, *$${TIERS[2].rate.toFixed(2)}* for Tier 2 and *$${TIERS[3].rate.toFixed(2)}* for Tier 3. so 10 approved hours on Tier 2 is up to $${(10 * TIERS[2].rate).toFixed(2)}. you put in the cost when you submit for Design Review, and there's no limit on the total`,
    page: "/docs/tiers",
  },
  {
    id: "over",
    question: "What if my parts cost more than my grant?",
    when: "Asks what happens if the BOM or the parts cost more than the hours pay for, or how to cover the rest.",
    text: "your grant can't be more than your approved design hours × your tier rate. you can put more design work into it before you submit, make your BOM cheaper, or cover the rest another way. log a few more hours than you need, in case some don't get approved",
    page: "/docs/bom",
  },
  {
    id: "leftover",
    question: "What happens to hours my grant doesn't use?",
    when: "Asks what happens to leftover money or hours when the project costs less than the grant could be, or how to get only fuel and no grant.",
    text: `they turn into fuel for the shop, ${FUEL_PER_HOUR} for every hour. for example, you have 10 approved hours on Tier 2 and your parts cost $22. you get a $22 grant ( thats 4 hours ) and the other 6 hours turn into ${6 * FUEL_PER_HOUR} fuel. if your cost is $0, all of them turn into fuel. you get it once your Build Review is approved, and streak and resolution bonuses count on it too`,
    page: "/docs/tiers",
  },
  {
    id: "fuel",
    question: "How do I earn fuel?",
    when: "Asks how much fuel an hour is worth, how to earn fuel, or when fuel is added.",
    text: `you get *${FUEL_PER_HOUR} fuel* for every approved build hour, and for design hours your grant didn't use. it's the same for every tier, and you get it once your Build Review is approved`,
    page: "/docs/tiers",
  },
  {
    id: "hours",
    question: "What counts as design hours?",
    when: "Asks what work counts towards hours, such as research, sketches, CAD, planning or watching tutorials, or how long one journal entry should be. Not for how many hours a certain project will get.",
    text: "sketching, CAD, picking parts, sims, wiring diagrams and firmware all count. research counts too if you write down what you found and what you picked because of it, but hours of just watching videos won't. write an entry with a photo every time you work on it",
    page: "/docs/journaling",
  },
  {
    id: "streak",
    question: "How do streaks work?",
    when: "Asks how streaks work, what counts as a streak day, when a day ends, or what the streak bonus is. Not for a streak that looks wrong or got lost by a bug, and not for a question only about the freeze.",
    text: `a day counts when you journal *${DAY_MINUTES} minutes or more*, and it ends at ${DAY_ENDS_HOUR}am your time. Hackatime time doesn't count. your best streak while working on an aircraft adds extra fuel to its Build Review, unused design hours included: ${STREAK_BONUSES.map((b) => `+${b.percent}% at ${b.days} days`).join(", ")}. only the highest one counts`,
    page: "/docs/streaks",
  },
  {
    id: "freeze",
    question: "What does the streak freeze do?",
    when: "Asks about the freeze, what happens if they miss a day, or how to get another freeze.",
    text: `you get *one freeze ever*. it uses itself when you miss a single day and your streak is ${FREEZE_FROM} days or more. that day doesn't add to your streak. it can't save two missed days in a row`,
    page: "/docs/streaks",
  },
  {
    id: "resolution",
    question: "What is a resolution?",
    when: "Asks what a resolution is, how to make, change or keep one, or what you get for keeping it.",
    text: `you say you'll journal on N days by *February 28, 2027*, at least ${RESOLUTION_MIN_DAYS}. only days from the day you make it count, and they don't have to be in a row. you can raise it until it's kept, but only lower it on the day you made it. keep it for *+${RESOLUTION_PERCENT}% fuel* on Build Reviews ( unused design hours count too ), including ones approved after you made it. make one in your hangar`,
    page: "/docs/streaks",
  },
  {
    id: "lapse",
    question: "Do I have to use Lapse?",
    when: "Asks if Lapse or a timelapse is required, or what to do if they can't record. Not for Lapse being broken or failing to connect.",
    text: "nope, a detailed journal with photos is fine! Lapse does make your hours easier to approve, so use it when you can. if you're working on paper, you can point a camera at your desk",
    page: "/docs/journaling",
  },
  {
    id: "tier",
    question: "Which tier is my project?",
    when: "Asks which tier their project is or what the tiers mean.",
    text: "you pick it yourself. *Tier 1* is for beginner builds like a foamboard glider, *Tier 2* is for things like a custom RC plane or a small quad, and *Tier 3* is for advanced stuff like your own flight controller PCB or an autonomous system. if it doesn't match, a reviewer just moves it up or down at Design Review",
    page: "/docs/tiers",
  },
  {
    id: "radio",
    question: "Can my radio go in the BOM?",
    when: "Asks if a radio, transmitter or controller such as the RadioMaster Pocket can go in the BOM. Not for goggles, chargers, printers or other tools.",
    text: "yup, the radio you need to fly it can go in your BOM",
    page: "/docs/bom",
  },
  {
    id: "review",
    question: "How long do reviews take?",
    when: "Asks how long reviews take, or when their project will be reviewed.",
    text: "we aim for under a week, but reviewers are volunteers so it can take longer. i'll DM you when yours is done! if it's been over 2 weeks, tell us here in case something broke",
    page: "/docs/submitting",
  },
  {
    id: "start",
    question: "I'm new, where do I start?",
    when: "Says they're new or a beginner, or asks where to start, what to build first, or for a guide or tutorial.",
    text: "start with something small, like a foamboard glider on Tier 1, you don't need any experience. sign in, create your aircraft, and write a journal entry every time you work on it. the link below has every step, and theres a flight controller guide on the site if you want to make a PCB",
    page: "/docs/how-it-works",
  },
  {
    id: "flies",
    question: "Does my idea count?",
    when: "Asks if a certain kind of project is allowed in Throttle and it clearly flies, such as a drone, plane, glider, helicopter, blimp or rocket. Not for ground vehicles, gimbals, ground stations, accessories or anything unclear.",
    text: "if it flies and you designed it, it counts! so drones, RC planes, gliders, helicopters, blimps, ornithopters and low-power rockets are all fine. ready-to-fly kits, weapons, payload drops and anything that carries a person don't count",
    page: "/docs/faq",
  },
  {
    id: "remix",
    question: "Can I use an open-source design or a kit?",
    when: "Asks about using someone else's design, an open-source frame, a tutorial or a kit.",
    text: "yup, you can take inspiration from open-source designs and tutorials, just credit them and make it your own. buying motors, ESCs and flight controllers is fine too. a kit you only put together doesn't count",
    page: "/docs/submitting",
  },
  {
    id: "submit",
    question: "What do I need to submit?",
    when: "Asks what to submit, what to ship, or what the repo needs.",
    text: "for Design Review you need atleast one design entry, a public GitHub repo, a description and a cover image. please have your CAD files, a BOM and a README in the repo, and a wiring diagram if it has electronics. for Build Review you need a video of it flying, a final photo and what you learned",
    page: "/docs/submitting",
  },
  {
    id: "money",
    question: "How do I get the money?",
    when: "Asks how the grant is paid, if they have to pay first, or what an HCB card is. Not for a card that got declined or hasn't arrived.",
    text: "once your design is approved you get an HCB card by email to buy your parts, so you don't have to pay upfront. i'll DM you when it's sent!",
    page: "/docs/faq",
  },
  {
    id: "shop",
    question: "Can I use the shop before I build?",
    when: "Asks if they can spend fuel before they finish building.",
    text: "yup, you can spend fuel whenever you have some. you get it when a Build Review is approved, so your first project has to fly first",
    page: "/shop",
  },
  {
    id: "double",
    question: "Can I submit to another program too?",
    when: "Asks about submitting the same project to another Hack Club program or combining grants.",
    text: "no sorry, a project can only be funded once across all Hack Club programs",
    page: "/docs/faq",
  },
];

export function getHelpAnswer(id: string): HelpAnswer | undefined {
  return HELP_ANSWERS.find((a) => a.id === id);
}
