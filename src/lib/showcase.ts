// Real builds shown in the "Built by teens" section on the landing page.
// Add a new entry to the end of the array. Every entry credits its builder:
// the card shows "By <builder>, <country>" and the name goes into the alt text.

export type ShowcaseItem = {
  title: string;
  builder: string;
  country?: string;
  blurb: string;
  media:
    | { kind: "video"; src: string; poster: string }
    | { kind: "image"; src: string; alt: string };
  extraImage?: { src: string; alt: string; caption: string };
  link?: { href: string; label: string };
};

export const SHOWCASE: ShowcaseItem[] = [
  {
    title: "Foam biplane",
    builder: "Mantra",
    country: "India",
    blurb:
      "A homemade foam RC biplane. It gets hand-launched on a school field, climbs out and flies laps over the trees.",
    media: {
      kind: "video",
      src: "/showcase/foam-biplane.mp4",
      poster: "/showcase/foam-biplane.jpg",
    },
  },
  {
    title: "Merlyn435 FPV drone",
    builder: "Anson",
    blurb:
      "A 20 mm 3-in-1 flight controller (AT32F435 MCU, with the ELRS receiver and OSD built in) and a matching 20 mm ESC, designed from scratch and built into a 3-inch quad. The first test flight was on a 3S battery. The clip is a flyby from that flight, with the FPV view in the corner.",
    media: {
      kind: "video",
      src: "/showcase/merlyn435-flight.mp4",
      poster: "/showcase/merlyn435-flight.jpg",
    },
    link: {
      href: "https://github.com/YeetTheAnson/Merlyn435-Flight-Stack",
      label: "GitHub",
    },
  },
  {
    title: "DIY FPV drone",
    builder: "David Toman",
    blurb:
      "Built at a hackathon as a robotics project, with a bunch of 3D-printed parts. A few solder joints came apart along the way and had to be redone. It flies.",
    media: {
      kind: "image",
      src: "/showcase/diy-fpv-drone.jpg",
      alt: "Homemade FPV quad on a workbench with 3D-printed orange parts",
    },
    link: { href: "https://github.com/David35k/drone", label: "GitHub" },
  },
];

/** "By Mantra, India", or "By Anson" when there's no country. */
export function creditLine(item: Pick<ShowcaseItem, "builder" | "country">): string {
  return item.country ? `By ${item.builder}, ${item.country}` : `By ${item.builder}`;
}
