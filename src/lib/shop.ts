// What the shop sells. A photo from a new shop also needs that shop's folder
// listed in next.config.ts.
//
// Fuel price = (real price + 8% + shipping) × 2.2222, rounded up to the next 5.
// Grants are at face value. That keeps an hour of fuel worth $4.50 of prize
// whatever someone picks. Things that cost us nothing are priced by hand.

export type ShopPicture =
  /** A photo on white, from the product's maker or shop. */
  | { kind: "photo"; src: string; /** For a background that's more grey than white. */ brighten?: boolean }
  /** A photo with its own background, which fills the frame. `zoom` crops in: [scale, x, y]. */
  | { kind: "scene"; src: string; zoom?: [scale: number, x: string, y: string] }
  /** Our own art, for things without a product photo. */
  | { kind: "art"; src: string; sticker?: boolean }
  /** Lettering, painted like the side of a plane. */
  | { kind: "tail"; text: string };

export type ShopItem = {
  /** Saved in people's browsers as their goal, so don't rename these. */
  id: string;
  name: string;
  blurb: string;
  fuel: number;
  picture: ShopPicture;
  /** Something to know before picking it. */
  note?: string;
  /** Gets a double-width card. */
  wide?: boolean;
  /** A grant people can stack, in dollars. Listed at its smallest. */
  grant?: number;
  /** Sent on Slack or by email, so we don't ask for an address. */
  digital?: boolean;
  /** Something we have to know to send it. Asked, and required, when ordering. */
  ask?: string;
};

export type ShopSection = {
  id: string;
  gate: string;
  name: string;
  items: ShopItem[];
};

export const GRANT_STEP = 5;
export const GRANT_MAX = 1000;

/** $4.50 of grant for every 10 fuel, to the nearest fuel. */
const grantFuel = (dollars: number) => Math.round((dollars * 100) / 45);

/** The nearest amount we sell. */
export function snapGrant(dollars: number): number {
  const stacked = Math.round((dollars || 0) / GRANT_STEP) * GRANT_STEP;
  return Math.min(Math.max(stacked, GRANT_STEP), GRANT_MAX);
}

/** The same grant at another size, with the amount in its name. */
export function stackGrant(item: ShopItem, dollars: number): ShopItem {
  const grant = snapGrant(dollars);
  return { ...item, grant, name: `$${grant} ${item.name.toLowerCase()}`, fuel: grantFuel(grant) };
}

const shopify = (path: string): ShopPicture => ({
  kind: "photo",
  src: `https://cdn.shopify.com/s/files/1/${path}`,
});
const dji = (file: string): ShopPicture => ({
  kind: "photo",
  src: `https://se-cdn.djiits.com/tpc/uploads/spu/cover/${file}@ultra.png`,
});

const museum = (path: string): ShopPicture => ({
  kind: "photo",
  src: `https://cdn11.bigcommerce.com/s-s0bffw770m/images/stencil/1280x1280/products/${path}`,
});

/** From Wikimedia Commons, rawpixel, Flickr and NASA. Only add public domain or CC0 pictures here. */
const meme = (name: string): ShopPicture => ({ kind: "scene", src: `/memes/${name}.webp` });

export const SHOP: ShopSection[] = [
  {
    id: "snack-cart",
    gate: "A",
    name: "Snack cart",
    items: [
      {
        id: "tail-number",
        digital: true,
        ask: "What should it say?",
        name: "Custom tail number",
        blurb: "Your own registration, painted on your project page.",
        fuel: 10,
        picture: { kind: "tail", text: "TH-007" },
      },
      {
        id: "name-a-cloud",
        digital: true,
        ask: "What should we call it?",
        name: "Name a cloud",
        blurb: "One of the clouds on our home page is yours for a month.",
        fuel: 5,
        picture: { kind: "art", src: "/art/cloud-a.webp" },
      },
      {
        id: "call-sign",
        digital: true,
        name: "A call sign",
        blurb: "Pilots don't get to pick their own, so the team picks yours.",
        fuel: 5,
        picture: meme("duck"),
      },
      {
        id: "stickers",
        name: "Throttle sticker pack",
        blurb: "For your laptop, your toolbox or your wings.",
        fuel: 10,
        picture: { kind: "art", src: "/art/build-and-fly.png", sticker: true },
      },
      {
        id: "paper-plane",
        name: "One paper plane",
        blurb: "Folded by the team, flown once, then mailed to you.",
        fuel: 5,
        picture: { kind: "art", src: "/art/journal-the-design.png" },
      },
      {
        id: "window-seat",
        digital: true,
        name: "Window seat, 14A",
        blurb: "A seat on the Throttle jet. There is no jet.",
        fuel: 5,
        picture: meme("window-cat"),
      },
      {
        id: "excuse-note",
        digital: true,
        ask: "Who should we write it to?",
        name: "An excuse note",
        blurb: "“Sorry they're late, they were building a plane.” Signed, the Throttle team.",
        note: "Results may vary.",
        fuel: 5,
        picture: meme("ducreux"),
      },
      {
        id: "pigeon",
        digital: true,
        name: "One government drone",
        blurb: "It's a photo of a pigeon. Birds aren't real.",
        fuel: 5,
        picture: meme("pigeon"),
      },
      {
        id: "cat",
        digital: true,
        name: "Cat",
        blurb: "Cat does meow.",
        fuel: 5,
        picture: meme("cat"),
      },
      {
        id: "touch-grass",
        digital: true,
        name: "Touched grass",
        blurb: "We touch grass so you don't have to, and send a photo as proof.",
        fuel: 5,
        picture: meme("goat"),
      },
      {
        id: "bad-portrait",
        digital: true,
        ask: "Which aircraft should we draw?",
        name: "A terrible portrait",
        blurb: "Your aircraft in MS Paint, drawn by the team in one minute.",
        fuel: 10,
        picture: meme("rhino"),
      },
      {
        id: "remove-before-flight",
        name: "Remove Before Flight tag",
        blurb: "For your keys, your bag or your plane.",
        fuel: 20,
        picture: { kind: "tail", text: "REMOVE\nBEFORE\nFLIGHT" },
      },
    ],
  },
  {
    id: "carry-on",
    gate: "B",
    name: "Carry-on",
    items: [
      {
        id: "hardware-grant",
        digital: true,
        name: "Hardware grant",
        blurb: "For parts, spares or tools. Stack it as high as your fuel goes.",
        note: "Goes on your grant card.",
        grant: GRANT_STEP,
        fuel: grantFuel(GRANT_STEP),
        picture: { kind: "art", src: "/art/get-parts.png" },
        wide: true,
      },
      {
        id: "drone-grant",
        digital: true,
        name: "Drone grant",
        blurb: "For any drone you like, FPV or camera. Stack it the same way.",
        note: "Goes on your grant card.",
        grant: GRANT_STEP,
        fuel: grantFuel(GRANT_STEP),
        picture: { kind: "art", src: "/art/build-and-fly.png" },
        wide: true,
      },
      {
        id: "solder-practice",
        name: "Solder practice board",
        blurb: "Mess this one up instead of your flight controller.",
        fuel: 20,
        picture: shopify("1285/4651/files/lumenier-practice-soldering-board-tool-1157041723.jpg"),
      },
      {
        id: "gliders",
        name: "Four fighter gliders",
        blurb: "Foam planes with spinning propellers. Throw them at your friends.",
        fuel: 30,
        picture: museum("12982/19038/22225__74190.1598390161.jpg"),
      },
      {
        id: "red-button",
        name: "Big red button",
        blurb: "10 cm across, and it lights up. You decide what it does.",
        fuel: 35,
        picture: { kind: "scene", src: "https://cdn-shop.adafruit.com/970x728/1185-06.jpg" },
      },
      {
        id: "lipo-bag",
        name: "LiPo-safe bag",
        blurb: "Somewhere safe to charge and store your packs.",
        fuel: 35,
        picture: shopify("0723/6871/7869/files/Lipobag_front_web__51335.1424123482.1280.1280.jpg"),
      },
      {
        id: "logbook",
        name: "Pilot's logbook",
        blurb: "A real one, for writing down every flight from your first.",
        fuel: 45,
        picture: {
          kind: "photo",
          src: "https://cdn11.bigcommerce.com/s-m5qljysoqy/products/3747/images/5699/SP-30_1__08937.1743522462.1280.1280.jpg",
        },
      },
      {
        id: "liftoff",
        digital: true,
        ask: "What's the link to your Steam profile?",
        name: "Liftoff FPV simulator",
        blurb: "Crash as much as you like before you fly the real one. On Steam.",
        fuel: 50,
        picture: {
          kind: "photo",
          src: "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/410340/header.jpg",
        },
      },
      {
        id: "calipers",
        name: "Digital calipers",
        blurb: "Measure the part before you model it.",
        fuel: 50,
        picture: { kind: "scene", src: "https://cdn-shop.adafruit.com/970x728/3720-00.jpg" },
      },
      {
        id: "aviator-duck",
        name: "Aviator rubber duck",
        blurb: "Explain the bug to a duck in goggles and a flight jacket.",
        fuel: 50,
        picture: museum("12807/16659/21233__15347__76435__12883.1581948749.jpg"),
      },
      {
        id: "pla",
        ask: "Which color?",
        name: "PLA filament, 1 kg",
        blurb: "A spool of Bambu Lab PLA Basic.",
        fuel: 75,
        picture: {
          kind: "scene",
          src: "https://store.bblcdn.com/s7/default/d9169957dc2f414dbbf555a00afa7ac8/In_the_Box_3.jpg",
          zoom: [1.82, "0%", "28%"], // just the spool, not the refill next to it
        },
      },
      {
        id: "tiny-trainer",
        name: "Flite Test Tiny Trainer",
        blurb: "A foamboard plane that's easy to learn on.",
        note: "Airframe only, add your own electronics.",
        fuel: 90,
        picture: shopify(
          "0723/6871/7869/files/FT-Mighty-Mini-Tiny-Trainer-5.5.23__13489.1683294394.1280.1280.jpg",
        ),
      },
      {
        id: "pinecil",
        name: "Pinecil V2",
        blurb: "A pocket soldering iron that runs off USB-C.",
        fuel: 90,
        picture: { kind: "photo", src: "https://pine64.com/wp-content/uploads/2020/11/Pinecilv2-4.jpg" },
      },
      {
        id: "admin-abuse",
        digital: true,
        ask: "What do you want to say in the ping?",
        name: "Admin abuse",
        blurb: "You get to channel ping #throttle once. Admin aboooooos.",
        fuel: 100,
        picture: meme("monkey"),
      },
    ],
  },
  {
    id: "checked-bag",
    gate: "C",
    name: "Checked bag",
    items: [
      {
        id: "meteor75-pro",
        name: "BETAFPV Meteor75 Pro",
        blurb: "A tiny brushless FPV drone you can fly around your living room.",
        note: "Controller and goggles not included.",
        fuel: 295,
        picture: shopify("1778/6615/files/Meteor75_Pro_Brushless_Whoop_Quadcopter_2022.jpg"),
        wide: true,
      },
      {
        id: "t-beam",
        name: "LilyGO T-Beam",
        blurb: "LoRa radio and GPS on one board, for finding a plane that flew off.",
        note: "Battery not included.",
        fuel: 100,
        picture: shopify("0617/7190/7253/files/Q408-LILYGO-T-Beam_6.jpg"),
      },
      {
        id: "model-kit",
        ask: "Which one: the MiG-29, F-35B, 747 or A380?",
        name: "Model plane kit",
        blurb: "Pick a MiG-29, an F-35B, a 747 or an A380, and build it yourself.",
        note: "For the shelf. This one doesn't fly.",
        fuel: 125,
        picture: shopify("0565/3066/5546/files/63808_01.jpg"),
      },
      {
        id: "lego-artemis",
        name: "LEGO Artemis rocket",
        blurb: "NASA's moon rocket on its launch tower, 70 cm tall.",
        fuel: 175,
        picture: { kind: "photo", src: "https://img.bricklink.com/ItemImage/ON/0/42221-1.png" },
      },
      {
        id: "isdt-405ac",
        name: "iSDT 405AC charger",
        blurb: "Plugs into the wall and charges 1S to 4S packs.",
        fuel: 180,
        picture: shopify(
          "1285/4651/files/isdt-405ac-60w-5a-1-4s-ac-dc-smart-charger-xt60-charger-1157042418.jpg",
        ),
      },
      {
        id: "dps-150",
        name: "FNIRSI DPS-150 power supply",
        blurb: "Up to 30 V and 5 A, for testing electronics on your desk.",
        note: "Runs off a USB-C charger, not included.",
        fuel: 195,
        picture: shopify(
          "0694/8310/2426/files/fnirsi-dps-150-mini-dc-adjustable-cnc-programmable-regulated-switching-power-supplypower-performancefnirsifnirsi-7382012.jpg",
        ),
      },
      {
        id: "speedybee-stack",
        name: "SpeedyBee F405 V4 stack",
        blurb: "Flight controller and 55A ESC for your own quad.",
        fuel: 200,
        picture: shopify("0322/0783/1175/files/f455stack.jpg"),
      },
      {
        id: "radiomaster-pocket",
        name: "RadioMaster Pocket",
        blurb: "A small controller that works with simulators too.",
        fuel: 200,
        picture: shopify("0701/8066/7584/files/POCKET-1000x1000-Charcoal-1.jpg"),
      },
      {
        id: "arduino-kit",
        name: "Arduino Starter Kit",
        blurb: "An Uno R4, a breadboard, parts and a book of 13 projects.",
        fuel: 255,
        picture: shopify("0506/1689/3647/files/K000007_R4_02.unbox.jpg"),
      },
      {
        id: "microscope",
        name: "TOMLOV DM9 microscope",
        blurb: "A 7-inch screen for soldering the really small parts.",
        fuel: 260,
        picture: shopify("0661/4856/5211/files/TOMLOVDM97DigitalMicroscope.jpg"),
      },
      {
        id: "raspberry-pi-5",
        name: "Raspberry Pi 5, 4 GB",
        blurb: "A small computer for cameras and onboard code.",
        note: "Board only.",
        fuel: 285,
        picture: shopify("0195/1344/2404/files/raspberry-pi-5-board-main.jpg"),
      },
      {
        id: "dji-o4",
        name: "DJI O4 Air Unit",
        blurb: "HD video for the FPV drone you're building.",
        fuel: 360,
        picture: dji("46d6ae0d3fd11d0f5d06751336ed022c"),
      },
      {
        id: "hota-d6",
        name: "HOTA D6 Pro charger",
        blurb: "Charges two packs at once.",
        fuel: 390,
        picture: shopify(
          "1285/4651/files/hota-d6-pro-325w-15a-1-6s-dual-channel-ac-dc-smart-charger-w-wireless-charging-xt60-charger-1157042422.jpg",
        ),
      },
      {
        id: "radiomaster-boxer",
        name: "RadioMaster Boxer",
        blurb: "A bigger controller with full-size sticks.",
        fuel: 405,
        picture: shopify("0701/8066/7584/files/BOXER-001.jpg"),
      },
      {
        id: "ie-200",
        name: "Sennheiser IE 200",
        blurb: "Earphones for the long-haul flights.",
        fuel: 410,
        picture: shopify(
          "0781/7248/7963/files/Sennheiser_IE_200_Audiophile_In_Ear_Headphones_Main_Image.jpg",
        ),
      },
    ],
  },
  {
    id: "first-class",
    gate: "D",
    name: "First class",
    items: [
      {
        id: "aquila16",
        name: "Aquila16 FPV kit",
        blurb: "Drone, goggles and controller in one box. Charge it and go fly.",
        fuel: 565,
        picture: {
          kind: "photo",
          src: "https://cdn.shopify.com/s/files/1/1778/6615/files/2_c5a03a80-8b0d-4d31-bb76-0393be2c3796.jpg",
          brighten: true,
        },
        wide: true,
      },
      {
        id: "dji-neo",
        name: "DJI Neo",
        blurb: "A camera drone that takes off from your palm.",
        fuel: 515,
        picture: dji("09f59fd6bcc743daa5b8eb82cb6e55e6"),
      },
      {
        id: "lego-concorde",
        name: "LEGO Concorde",
        blurb: "2,083 pieces, with a nose that droops.",
        fuel: 515,
        picture: { kind: "photo", src: "https://img.bricklink.com/ItemImage/ON/0/10318-1.png" },
      },
      {
        id: "a1-mini",
        name: "Bambu Lab A1 mini",
        blurb: "A 3D printer, for every airframe after this one.",
        fuel: 585,
        picture: {
          kind: "scene",
          src: "https://store.bblcdn.com/s7/default/062e0a7dc31a4393b26943f599d2db8c/A1_mini.jpg",
        },
      },
      {
        id: "goggles-n3",
        name: "DJI Goggles N3",
        blurb: "Pairs with the O4 Air Unit, so you see what your drone sees.",
        fuel: 585,
        picture: dji("df8fc8c1a353b2c2504b8f39cee68e1e"),
      },
      {
        id: "aquila16-hd",
        name: "Aquila16 HD FPV kit",
        blurb: "Drone, controller and goggles, with 1080p video.",
        fuel: 830,
        picture: shopify("1778/6615/files/Aquila16_HD_FPV_Kit_front_view.jpg"),
        wide: true,
      },
      {
        id: "a1-mini-combo",
        name: "Bambu Lab A1 mini Combo",
        blurb: "The A1 mini with an AMS lite, so it prints in four colors.",
        fuel: 850,
        picture: {
          kind: "scene",
          src: "https://store.bblcdn.com/s7/default/234c8ca9dced4d9888c545cbe8b2007c/A1_mini_C.jpg",
        },
      },
      {
        id: "avata-2",
        name: "DJI Avata 2 with goggles",
        blurb: "The big one: DJI's FPV drone, goggles and controller.",
        fuel: 1535,
        picture: dji("7820c86b51011167f9a8221353e20518"),
        wide: true,
      },
      {
        id: "macbook-neo",
        ask: "Which color and keyboard layout?",
        name: "MacBook Neo",
        blurb: "A laptop for CAD, code and ground control.",
        note: "256 GB.",
        fuel: 1725,
        picture: {
          kind: "photo",
          // next.config.ts allows this exact address, so change both together.
          src: "https://store.storeimages.cdn-apple.com/1/as-images.apple.com/is/macbook-neo-color-unselect-202603-gallery-1?wid=1200&hei=630&fmt=jpeg&qlt=95",
          brighten: true,
        },
      },
    ],
  },
  {
    // The dream shelf. Real prices, by the same rule, from list prices and public contracts.
    id: "oversized-baggage",
    gate: "E",
    name: "Oversized baggage",
    items: [
      {
        id: "hot-air-balloon",
        ask: "What color?",
        name: "A hot air balloon",
        blurb: "Steering not included. It never is.",
        fuel: 168_000,
        picture: meme("balloon"),
      },
      {
        id: "ejection-seat",
        name: "An ejection seat",
        blurb: "The fastest way out of a group project. Single use.",
        fuel: 480_000,
        picture: meme("ejection-seat"),
      },
      {
        id: "actual-airplane",
        ask: "Where should we park it?",
        name: "An actual airplane",
        blurb: "A whole Cessna 172, already built. That's cheating, but okay.",
        fuel: 1_200_000,
        picture: meme("cessna"),
      },
      {
        id: "jet-engine",
        name: "One jet engine",
        blurb: "The big one off a Boeing 777. Boeing 777 sold separately.",
        fuel: 66_000_000,
        picture: meme("jet-engine"),
      },
      {
        id: "rocket-launch",
        digital: true,
        ask: "What are we launching?",
        name: "A rocket launch",
        blurb: "One Falcon 9, one time. Bring your own satellite.",
        fuel: 177_600_000,
        picture: meme("rocket"),
      },
      {
        id: "private-jet",
        ask: "Where should we park it?",
        name: "A private jet",
        blurb: "Buy this and there finally is a Throttle jet.",
        fuel: 189_600_000,
        picture: meme("private-jet"),
      },
    ],
  },
];

/** How a goal is saved: the item's id, plus the size if it's a grant ("drone-grant:50"). */
export const goalKey = (item: ShopItem) => (item.grant ? `${item.id}:${item.grant}` : item.id);

export function findShopItem(key: string | null | undefined): ShopItem | undefined {
  const [id, dollars] = (key ?? "").split(":");
  const item = SHOP.flatMap((s) => s.items).find((i) => i.id === id);
  return item?.grant ? stackGrant(item, Number(dollars)) : item;
}
