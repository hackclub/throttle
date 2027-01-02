// What the shop sells. Admins can change most of it on the site (/admin/items), and what
// they saved there wins over this list: see applyEdits. A photo from a new shop also needs that shop's folder
// listed in next.config.ts.
//
// Fuel price = (what it sells for now + shipping) × 2.2222, to the nearest 5.
// Then small things are 5 to 15 fuel cheaper, and big things that often cost more
// outside the US are 5 to 10% dearer. An hour of fuel buys at most $5 of prize.
// Grants are at face value, $4.50 an hour. PC parts ($4 an hour) and AI ($3.33) cost more on
// purpose, and things that cost us nothing are priced by hand.

export type ShopPicture =
  /** A photo on white, from the product's maker or shop. */
  | {
      kind: "photo";
      src: string;
      /** For a background that's more grey than white. */
      brighten?: boolean;
      /** For an upload our image route can't fetch. */
      unoptimized?: boolean;
    }
  /** A photo with its own background, which fills the frame. `zoom` crops in: [scale, x, y]. */
  | { kind: "scene"; src: string; zoom?: [scale: number, x: string, y: string] }
  /** Our own art, for things without a product photo. */
  | { kind: "art"; src: string; sticker?: boolean }
  /** Lettering, painted like the side of a plane. */
  | { kind: "tail"; text: string };

/** One version of an item. Whatever it leaves out is the same as the item's. */
export type ShopOption = {
  /** Saved with goals and orders, like the item's id. */
  id: string;
  /** What its button says. */
  label: string;
} & Partial<Pick<ShopItem, "name" | "blurb" | "fuel" | "picture" | "note">>;

export type ShopItem = {
  /** Saved in people's browsers as their goals, so don't rename these. */
  id: string;
  name: string;
  blurb: string;
  fuel: number;
  picture: ShopPicture;
  /** Something to know before picking it. */
  note?: string;
  /** Gets a double-width card. */
  wide?: boolean;
  /** Versions to pick from. The first is the item as it's listed. */
  options?: ShopOption[];
  /** The version that was picked, unless it's the first. */
  option?: string;
  /** A grant people can stack, in dollars. Listed at its smallest, which is also the step. */
  grant?: number;
  /** Cents of grant for 1 fuel, when it isn't GRANT_RATE. */
  grantRate?: number;
  /** Sent on Slack or by email, so we don't ask for an address. */
  digital?: boolean;
  /** Something we have to know to send it. Asked, and required, when ordering. */
  ask?: string;
  /** What to look for when the name alone isn't clear enough. False if no shop sells it, so we don't search. */
  buy?: string | false;
};

export type ShopSection = {
  id: string;
  gate: string;
  name: string;
  items: ShopItem[];
};

const GRANT_STEP = 5;
export const GRANT_MAX = 1000;
/** Cents of grant for 1 fuel, so $4.50 for every 10. */
const GRANT_RATE = 45;
const PC_GRANT_STEP = 10;
const PC_GRANT_RATE = 40;
/** 15 fuel for every $5. */
const AI_GRANT_RATE = 100 / 3;

/** To the nearest fuel. */
const grantFuel = (dollars: number, rate = GRANT_RATE) => Math.round((dollars * 100) / rate);

/** The nearest amount we sell. */
export function snapGrant(dollars: number, step: number): number {
  const stacked = Math.round((dollars || 0) / step) * step;
  return Math.min(Math.max(stacked, step), GRANT_MAX);
}

/** A grant from the shop at another size, with the amount in its name. */
export function stackGrant(item: ShopItem, dollars: number): ShopItem {
  const grant = snapGrant(dollars, item.grant ?? GRANT_STEP);
  // "Hardware grant" gets a small h here, but "PC parts grant" keeps its capitals.
  const name = item.name.replace(/^[A-Z](?=[a-z])/, (letter) => letter.toLowerCase());
  return { ...item, grant, name: `$${grant} ${name}`, fuel: grantFuel(grant, item.grantRate) };
}

/** An item as one of its versions. Falls back to the first. */
export function pickOption(item: ShopItem, id: string | undefined): ShopItem {
  const at = item.options?.findIndex((o) => o.id === id) ?? -1;
  if (!item.options || at < 1) return item;
  const { id: option, ...changes } = item.options[at];
  return { ...item, ...changes, option };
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
        blurb: "we put your own tail number on your project page",
        fuel: 5,
        picture: { kind: "tail", text: "TH-007" },
      },
      {
        id: "name-a-cloud",
        digital: true,
        ask: "What should we call it?",
        name: "Name a cloud",
        blurb: "you get to name a cloud on our home page for a month",
        fuel: 5,
        picture: { kind: "art", src: "/art/cloud-a.webp" },
      },
      {
        id: "call-sign",
        digital: true,
        name: "A call sign",
        blurb: "we pick a call sign for you ( no you cant choose it )",
        fuel: 5,
        picture: meme("duck"),
      },
      {
        id: "stickers",
        buy: false,
        name: "Throttle sticker pack",
        blurb: "stick them on your laptop, your toolbox or your plane",
        fuel: 10,
        picture: { kind: "art", src: "/art/build-and-fly.png", sticker: true },
      },
      {
        id: "paper-plane",
        buy: false,
        name: "One paper plane",
        blurb: "we fold it, fly it once and mail it to you",
        fuel: 5,
        picture: { kind: "art", src: "/art/journal-the-design.png" },
      },
      {
        id: "window-seat",
        digital: true,
        name: "Window seat, 14A",
        blurb: "a window seat on the Throttle jet ( we dont have a jet )",
        fuel: 5,
        picture: meme("window-cat"),
      },
      {
        id: "excuse-note",
        digital: true,
        ask: "Who should we write it to?",
        name: "An excuse note",
        blurb: "a note from us saying sorry they're late, they were building a plane",
        note: "might not work tho",
        fuel: 5,
        picture: meme("ducreux"),
      },
      {
        id: "pigeon",
        digital: true,
        name: "One government drone",
        blurb: "its a photo of a pigeon, birds arent real",
        fuel: 5,
        picture: meme("pigeon"),
      },
      {
        id: "cat",
        digital: true,
        name: "Cat",
        blurb: "cat does meow",
        fuel: 5,
        picture: meme("cat"),
      },
      {
        id: "touch-grass",
        digital: true,
        name: "Touched grass",
        blurb: "we go touch grass for you and send you a photo",
        fuel: 5,
        picture: meme("goat"),
      },
      {
        id: "bad-portrait",
        digital: true,
        ask: "Which aircraft should we draw?",
        name: "A terrible portrait",
        blurb: "we draw your aircraft in MS Paint in 1 minute, its gonna be bad",
        fuel: 5,
        picture: meme("rhino"),
      },
      {
        id: "remove-before-flight",
        buy: "Remove Before Flight keychain tag",
        name: "Remove Before Flight tag",
        blurb: "put it on your keys, your bag or your plane",
        fuel: 15,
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
        blurb: "for parts, spares or tools, you can stack it $5 at a time",
        note: "goes on your grant card",
        grant: GRANT_STEP,
        fuel: grantFuel(GRANT_STEP),
        picture: { kind: "art", src: "/art/get-parts.png" },
        wide: true,
      },
      {
        id: "drone-grant",
        digital: true,
        name: "Drone grant",
        blurb: "for any drone you want, FPV or camera. you can stack this one too",
        note: "goes on your grant card",
        grant: GRANT_STEP,
        fuel: grantFuel(GRANT_STEP),
        picture: { kind: "art", src: "/art/build-and-fly.png" },
        wide: true,
      },
      {
        id: "pc-grant",
        digital: true,
        name: "PC parts grant",
        blurb: "for a GPU, RAM, a motherboard or any other PC part, you can stack it $10 at a time",
        note: "goes on your grant card",
        grant: PC_GRANT_STEP,
        grantRate: PC_GRANT_RATE,
        fuel: grantFuel(PC_GRANT_STEP, PC_GRANT_RATE),
        picture: {
          kind: "photo",
          src: "https://storage-asset.msi.com/global/picture/product/product_1736159752ecbe58fc0b17cab0844af3fc70a5b3f8.webp",
        },
        wide: true,
      },
      {
        id: "ai-grant",
        digital: true,
        name: "AI grant",
        blurb: "for Claude Pro, ChatGPT Plus or any other AI subscription, you can stack it $5 at a time",
        note: "goes on your grant card",
        grant: GRANT_STEP,
        grantRate: AI_GRANT_RATE,
        fuel: grantFuel(GRANT_STEP, AI_GRANT_RATE),
        picture: { kind: "art", src: "/art/ai-logo-fan.webp" },
        wide: true,
      },
      {
        id: "solder-practice",
        buy: "soldering practice kit PCB",
        name: "Solder practice board",
        blurb: "practice on this before you solder your flight controller",
        fuel: 15,
        picture: shopify("1285/4651/files/lumenier-practice-soldering-board-tool-1157041723.jpg"),
      },
      {
        id: "gliders",
        buy: "foam fighter jet gliders 4 pack",
        name: "Four fighter gliders",
        blurb: "4 foam planes with propellers that spin, just throw them",
        fuel: 25,
        picture: museum("12982/19038/22225__74190.1598390161.jpg"),
      },
      {
        id: "lipo-bag",
        buy: "fireproof LiPo safe charging bag",
        name: "LiPo-safe bag",
        blurb: "keep your lipos in this when you charge or store them",
        fuel: 30,
        picture: shopify("0723/6871/7869/files/Lipobag_front_web__51335.1424123482.1280.1280.jpg"),
      },
      {
        id: "red-button",
        buy: "100 mm illuminated dome arcade push button",
        name: "Big red button",
        blurb: "its 10 cm wide, it lights up and you decide what it does",
        fuel: 30,
        picture: { kind: "scene", src: "https://cdn-shop.adafruit.com/970x728/1185-06.jpg" },
      },
      {
        id: "liftoff",
        digital: true,
        ask: "What's the link to your Steam profile?",
        name: "Liftoff FPV simulator",
        blurb: "an FPV sim on Steam, crash in this before you crash your real drone",
        fuel: 35,
        picture: {
          kind: "photo",
          src: "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/410340/header.jpg",
        },
      },
      {
        id: "pla",
        buy: "Bambu Lab PLA Basic filament 1 kg spool",
        ask: "Which color?",
        name: "PLA filament, 1 kg",
        blurb: "1 spool of Bambu Lab PLA Basic",
        fuel: 40,
        picture: {
          kind: "scene",
          src: "https://store.bblcdn.com/s7/default/d9169957dc2f414dbbf555a00afa7ac8/In_the_Box_3.jpg",
          zoom: [1.82, "0%", "28%"], // just the spool, not the refill next to it
        },
      },
      {
        id: "logbook",
        name: "Pilot's logbook",
        blurb: "a real logbook to write down all your flights",
        fuel: 40,
        picture: {
          kind: "photo",
          src: "https://cdn11.bigcommerce.com/s-m5qljysoqy/products/3747/images/5699/SP-30_1__08937.1743522462.1280.1280.jpg",
        },
      },
      {
        id: "calipers",
        buy: "digital calipers 150 mm",
        name: "Digital calipers",
        blurb: "measure your parts before you CAD them",
        fuel: 40,
        picture: { kind: "scene", src: "https://cdn-shop.adafruit.com/970x728/3720-00.jpg" },
      },
      {
        id: "aviator-duck",
        buy: "aviator rubber duck with goggles and flight jacket",
        name: "Aviator rubber duck",
        blurb: "a duck with goggles and a flight jacket, you can explain your bugs to it",
        fuel: 40,
        picture: museum("12807/16659/21233__15347__76435__12883.1581948749.jpg"),
      },
      {
        id: "lw-pla",
        buy: "Polymaker LW-PLA filament 800 g",
        ask: "Which color: grey or orange?",
        name: "Lightweight PLA filament",
        blurb: "its already foamed, so your plane parts come out much lighter than normal PLA",
        note: "800 g of Polymaker LW-PLA, in grey or orange",
        fuel: 60,
        picture: shopify("0548/7299/7945/files/PA08007_PDT_Isometric_Top.png"),
      },
      {
        id: "tiny-trainer",
        name: "Flite Test Tiny Trainer",
        blurb: "a foamboard plane thats easy to learn on",
        note: "its just the airframe, you need your own electronics",
        fuel: 75,
        picture: shopify(
          "0723/6871/7869/files/FT-Mighty-Mini-Tiny-Trainer-5.5.23__13489.1683294394.1280.1280.jpg",
        ),
      },
      {
        id: "blahaj",
        buy: "IKEA BLÅHAJ shark soft toy",
        name: "Blåhaj",
        blurb: "the IKEA shark, it sits next to you while you CAD",
        note: "the big one, 1 meter long",
        fuel: 80,
        picture: { kind: "photo", src: "/art/blahaj.webp" },
        options: [
          { id: "big", label: "Big" },
          {
            id: "small",
            label: "Small",
            name: "Small Blåhaj",
            note: "the baby one, 55 cm long",
            fuel: 40,
            picture: {
              kind: "photo",
              src: "/art/blahaj-small.webp",
            },
          },
        ],
      },
      {
        id: "pinecil",
        name: "Pinecil V2",
        blurb: "a small soldering iron that runs on USB-C",
        fuel: 80,
        picture: { kind: "photo", src: "https://pine64.com/wp-content/uploads/2020/11/Pinecilv2-4.jpg" },
        wide: true,
      },
      {
        id: "admin-abuse",
        digital: true,
        ask: "What do you want to say in the ping?",
        name: "Admin abuse",
        blurb: "you get to channel ping #throttle once, admin aboooooos",
        fuel: 100,
        picture: meme("monkey"),
        wide: true,
      },
    ],
  },
  {
    id: "checked-bag",
    gate: "C",
    name: "Checked bag",
    items: [
      {
        id: "t-beam",
        name: "LilyGO T-Beam",
        blurb: "LoRa and GPS on one board, so you can find your plane if it flies away",
        note: "battery not included",
        fuel: 85,
        picture: shopify("0617/7190/7253/files/Q408-LILYGO-T-Beam_6.jpg"),
      },
      {
        id: "whoopstor-3",
        name: "VIFLY WhoopStor 3 charger",
        blurb: "charges six 1S packs at once, LiPo or LiHV",
        note: "runs on a USB-C charger ( not included )",
        fuel: 85,
        picture: shopify(
          "1285/4651/files/vifly-vifly-whoopstor-v3-1s-lipo-lihv-6-channel-dc-usb-c-whoop-charger-discharger-for-bt2-0-ph2-0-choose-your-color-white-charger-30751873335409.jpg",
        ),
      },
      {
        id: "goggles-sd-card",
        buy: "64 GB microSD card U3 V30",
        name: "64 GB memory card for goggles",
        blurb: "a microSD card to record your flights, it works with the DJI Goggles N3 and Walksnail Ascent",
        note: "too big for the Fat Shark ECHO, that one takes 32 GB max",
        fuel: 85,
        picture: shopify(
          "0587/1563/5868/files/kingston-canvas-go-plus-64-gb-class-10uhs-i-u3-v30-microsdxc-memory-card-sdcg464gb-4022530.jpg",
        ),
      },
      {
        id: "b6neo-plus",
        name: "SkyRC B6neo+ charger",
        blurb: "a tiny charger for 1S to 6S packs, LiPo or LiHV",
        note: "runs on a USB-C charger ( not included )",
        fuel: 100,
        picture: {
          kind: "photo",
          src: "https://www.skyrc.com/image/catalog/product/charger/b6neo-series/100211.png",
        },
      },
      {
        id: "model-kit",
        ask: "Which one: the MiG-29, F-35B, 747 or A380?",
        name: "Model plane kit",
        blurb: "pick a MiG-29, F-35B, 747 or A380 and build it",
        note: "its for your shelf, it doesnt fly",
        fuel: 105,
        picture: shopify("0565/3066/5546/files/63808_01.jpg"),
      },
      {
        id: "ascent-lite-plus",
        name: "Walksnail Ascent Lite+ VTX",
        blurb: "a tiny camera and video transmitter for your drone, it works with the Ascent goggles",
        note: "runs on 1S to 3S",
        fuel: 100,
        picture: shopify("0036/3921/4169/files/walksnailascenthdliteplus-MainImage_9.webp"),
      },
      {
        id: "lego-artemis",
        name: "LEGO Artemis rocket",
        blurb: "the NASA moon rocket with its launch tower, its 70 cm tall",
        fuel: 120,
        picture: { kind: "photo", src: "https://img.bricklink.com/ItemImage/ON/0/42221-1.png" },
      },
      {
        id: "arduino-kit",
        name: "Arduino Starter Kit",
        blurb: "comes with an Uno R4, a breadboard, parts and a book with 13 projects",
        fuel: 135,
        picture: shopify("0506/1689/3647/files/K000007_R4_02.unbox.jpg"),
      },
      {
        id: "isdt-405ac",
        name: "iSDT 405AC charger",
        blurb: "plugs into the wall and charges 1S to 4S packs",
        fuel: 130,
        picture: shopify(
          "1285/4651/files/isdt-405ac-60w-5a-1-4s-ac-dc-smart-charger-xt60-charger-1157042418.jpg",
        ),
      },
      {
        id: "dps-150",
        name: "FNIRSI DPS-150 power supply",
        blurb: "goes up to 30 V and 5 A, for testing your electronics",
        note: "runs on a USB-C charger ( not included )",
        fuel: 140,
        picture: shopify(
          "0694/8310/2426/files/fnirsi-dps-150-mini-dc-adjustable-cnc-programmable-regulated-switching-power-supplypower-performancefnirsifnirsi-7382012.jpg",
        ),
      },
      {
        id: "microscope",
        name: "TOMLOV DM9 microscope",
        blurb: "has a 7 inch screen, for soldering really small parts",
        fuel: 180,
        picture: shopify("0661/4856/5211/files/TOMLOVDM97DigitalMicroscope.jpg"),
      },
      {
        id: "speedybee-stack",
        name: "SpeedyBee F405 V4 stack",
        blurb: "a flight controller and 55A ESC for your own quad",
        fuel: 185,
        picture: shopify("0322/0783/1175/files/f455stack.jpg"),
      },
      {
        id: "radiomaster-pocket",
        name: "RadioMaster Pocket",
        blurb: "a small controller, it works with sims too",
        fuel: 195,
        picture: shopify("0701/8066/7584/files/POCKET-1000x1000-Charcoal-1.jpg"),
        wide: true,
      },
      {
        id: "corsair-rm750e",
        name: "Corsair RM750e PC power supply",
        blurb: "a 750 W one for your PC, you only plug in the cables you need",
        fuel: 200,
        picture: {
          kind: "photo",
          src: "https://assets.corsair.com/image/upload/c_pad,q_85,h_1280,w_1280,f_auto/products/rme-series-2025/Gallery/CP-9020295-NA_01.webp",
        },
      },
      {
        id: "dji-o4",
        name: "DJI O4 Air Unit",
        blurb: "HD video for the FPV drone you're building",
        fuel: 255,
        picture: dji("46d6ae0d3fd11d0f5d06751336ed022c"),
      },
      {
        id: "fat-shark-echo",
        name: "Fat Shark ECHO goggles",
        blurb: "cheap FPV goggles, they work with the Meteor75 Pro and other analog drones",
        note: "they dont work with DJI video",
        fuel: 255,
        picture: shopify("0123/4406/6148/files/Echo1_00106830-6b8e-40fa-bff5-6f048ace51cd.png"),
        wide: true,
      },
      {
        id: "meteor75-pro",
        name: "BETAFPV Meteor75 Pro",
        blurb: "a tiny brushless FPV drone you can fly inside your house",
        note: "you need your own controller and goggles",
        fuel: 260,
        picture: shopify("1778/6615/files/Meteor75_Pro_Brushless_Whoop_Quadcopter_2022.jpg"),
        wide: true,
      },
      {
        id: "raspberry-pi-5",
        buy: "Raspberry Pi 5 4 GB board",
        name: "Raspberry Pi 5, 4 GB",
        blurb: "a small computer for cameras or running code on your aircraft",
        note: "its just the board",
        fuel: 270,
        picture: shopify("0195/1344/2404/files/raspberry-pi-5-board-main.jpg"),
      },
      {
        id: "korad-ka3005d",
        name: "Korad KA3005D power supply",
        blurb: "a proper bench one, it plugs into the wall and does up to 30 V and 5 A",
        fuel: 260,
        picture: {
          kind: "photo",
          src: "https://cdn11.bigcommerce.com/s-46jufh/images/stencil/1280x1280/products/176968/4901026/371238932600__02755-500__28227.1795962486.jpg",
        },
      },
      {
        id: "ie-200",
        name: "Sennheiser IE 200",
        blurb: "earphones for long flights or long CAD sessions",
        fuel: 290,
        picture: shopify(
          "0781/7248/7963/files/Sennheiser_IE_200_Audiophile_In_Ear_Headphones_Main_Image.jpg",
        ),
      },
      {
        id: "ag01-gimbals",
        name: "RadioMaster AG01 gimbals",
        blurb: "a pair of metal gimbals, so the sticks on your controller feel smoother",
        note: "only for the RadioMaster Boxer or TX16S, and you fit them yourself",
        fuel: 310,
        picture: shopify("0701/8066/7584/files/03_bdc158bb-4e49-418d-8c8d-a8777a39bad3.jpg"),
        options: [
          { id: "boxer", label: "Boxer" },
          {
            // RadioMaster calls this size the AG01 Nano.
            id: "pocket",
            label: "Pocket",
            name: "RadioMaster AG01 Nano gimbals",
            note: "only for the RadioMaster Pocket, and you fit them yourself",
            fuel: 155,
            picture: shopify("0701/8066/7584/files/HP0157.AG01-Nano-SET-0.jpg"),
          },
        ],
      },
      {
        id: "hota-d6",
        name: "HOTA D6 Pro charger",
        blurb: "charges 2 packs at once",
        fuel: 360,
        picture: shopify(
          "1285/4651/files/hota-d6-pro-325w-15a-1-6s-dual-channel-ac-dc-smart-charger-w-wireless-charging-xt60-charger-1157042422.jpg",
        ),
      },
      {
        id: "walksnail-ascent",
        name: "Walksnail Ascent goggles",
        blurb: "1080p FPV goggles for a drone with Walksnail Ascent video",
        note: "they only work with Ascent, and you need your own battery",
        fuel: 390,
        picture: shopify("1285/4651/files/walksnail-ascent-goggles-goggle-1220797357.jpg"),
      },
      {
        id: "dji-o4-wide",
        name: "DJI O4 Wide Air Unit",
        blurb: "the O4 with a much wider lens, so you see more while flying",
        fuel: 400,
        picture: shopify("0627/5940/3778/files/2_58d756d2-c91a-4db8-b114-5640b0bec4a3.png"),
        wide: true,
      },
      {
        id: "radiomaster-boxer",
        name: "RadioMaster Boxer",
        blurb: "a bigger controller with full size sticks",
        fuel: 400,
        picture: shopify("0701/8066/7584/files/BOXER-001.jpg"),
        wide: true,
      },
      {
        id: "dji-fpv-controller",
        name: "DJI FPV Remote Controller 3",
        blurb: "a controller with real sticks for the DJI Neo, Avata 2 or a drone with an O4 Air Unit",
        note: "it only works with DJI, and you need DJI goggles too",
        fuel: 470,
        picture: shopify("0123/4406/6148/files/RemoteController3a.png"),
        wide: true,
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
        buy: "BETAFPV Aquila16 FPV kit",
        name: "Aquila16 FPV kit",
        blurb: "you get the drone, goggles and controller, just charge it and fly",
        fuel: 525,
        picture: {
          kind: "photo",
          src: "https://cdn.shopify.com/s/files/1/1778/6615/files/2_c5a03a80-8b0d-4d31-bb76-0393be2c3796.jpg",
          brighten: true,
        },
      },
      {
        id: "dji-neo",
        name: "DJI Neo",
        blurb: "a camera drone that takes off from your hand",
        fuel: 400,
        picture: dji("09f59fd6bcc743daa5b8eb82cb6e55e6"),
      },
      {
        id: "a1-mini",
        name: "Bambu Lab A1 mini",
        blurb: "a 3D printer, so you can print your own parts",
        fuel: 485,
        picture: {
          kind: "scene",
          src: "https://store.bblcdn.com/s7/default/062e0a7dc31a4393b26943f599d2db8c/A1_mini.jpg",
        },
      },
      {
        id: "lego-concorde",
        name: "LEGO Concorde",
        blurb: "its 2,083 pieces and the nose actually droops",
        fuel: 445,
        picture: { kind: "photo", src: "https://img.bricklink.com/ItemImage/ON/0/10318-1.png" },
      },
      {
        id: "goggles-n3",
        name: "DJI Goggles N3",
        blurb: "works with the O4 Air Unit, so you can see what your drone sees",
        fuel: 545,
        picture: dji("df8fc8c1a353b2c2504b8f39cee68e1e"),
      },
      {
        id: "dji-neo-fly-more",
        name: "DJI Neo Fly More Combo",
        blurb: "the Neo with a controller, 3 batteries and a charging hub",
        note: "you need your own phone for the screen",
        fuel: 575,
        picture: dji("9243947092552966e3b44f54bf763046"),
        options: [
          { id: "normal", label: "Normal" },
          {
            // DJI sells this one as the "Neo Motion Fly More Combo".
            id: "fpv",
            label: "FPV",
            name: "DJI Neo Fly More Combo, FPV",
            blurb: "the Neo with goggles, a motion controller, 3 batteries and a charging hub",
            note: "you steer by tilting your hand, no sticks",
            fuel: 880,
            picture: dji("716de4e51e57a6003f234e1fdecec5cc"),
          },
        ],
      },
      {
        id: "a1-mini-combo",
        name: "Bambu Lab A1 mini Combo",
        blurb: "the A1 mini with an AMS lite, so you can print in 4 colors",
        fuel: 730,
        picture: {
          kind: "scene",
          src: "https://store.bblcdn.com/s7/default/234c8ca9dced4d9888c545cbe8b2007c/A1_mini_C.jpg",
        },
      },
      {
        id: "aquila16-hd",
        buy: "BETAFPV Aquila16 HD FPV kit",
        name: "Aquila16 HD FPV kit",
        blurb: "you get the drone, goggles and controller, but with 1080p video",
        fuel: 785,
        picture: shopify("1778/6615/files/Aquila16_HD_FPV_Kit_front_view.jpg"),
      },
      {
        id: "osmo-pocket-3",
        name: "DJI Osmo Pocket 3",
        blurb: "a tiny camera on a gimbal, so you can film your flights from the ground",
        fuel: 1045,
        picture: dji("35d158a1f3d1a3a48ec4cf2220cfc426"),
      },
      {
        id: "avata-2",
        name: "DJI Avata 2 with goggles",
        blurb: "you get DJI's FPV drone, the goggles and the controller",
        fuel: 1450,
        picture: dji("7820c86b51011167f9a8221353e20518"),
      },
      {
        id: "p2s-combo",
        name: "Bambu Lab P2S Combo",
        blurb: "a bigger 3D printer thats fully enclosed, it comes with an AMS so you can print in 4 colors",
        note: "filament not included",
        fuel: 1550,
        picture: {
          kind: "scene",
          src: "https://store.bblcdn.com/s7/default/714a547594a340f985aa7f6b097c0d98/4.jpg",
        },
      },
      {
        id: "macbook-neo",
        ask: "Which color and keyboard layout?",
        name: "MacBook Neo",
        blurb: "a laptop for CAD and code",
        note: "256 GB",
        fuel: 1555,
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
        buy: false,
        ask: "What color?",
        name: "A hot air balloon",
        blurb: "you cant really steer it tho",
        fuel: 156_000,
        picture: meme("balloon"),
      },
      {
        id: "ejection-seat",
        buy: false,
        name: "An ejection seat",
        blurb: "use it to leave a group project ( only works once )",
        fuel: 444_000,
        picture: meme("ejection-seat"),
      },
      {
        id: "actual-airplane",
        buy: false,
        ask: "Where should we park it?",
        name: "An actual airplane",
        blurb: "a whole Cessna 172, kinda cheating since its already built",
        fuel: 1_110_000,
        picture: meme("cessna"),
      },
      {
        id: "jet-engine",
        buy: false,
        name: "One jet engine",
        blurb: "the big one from a Boeing 777, you need to find the rest of the plane",
        fuel: 61_100_000,
        picture: meme("jet-engine"),
      },
      {
        id: "rocket-launch",
        digital: true,
        ask: "What are we launching?",
        name: "A rocket launch",
        blurb: "1 Falcon 9 launch, you need your own satellite",
        fuel: 164_000_000,
        picture: meme("rocket"),
      },
      {
        id: "private-jet",
        buy: false,
        ask: "Where should we park it?",
        name: "A private jet",
        blurb: "if you buy this we finally have a Throttle jet",
        fuel: 176_000_000,
        picture: meme("private-jet"),
      },
      {
        id: "nuclear-reactor",
        buy: false,
        ask: "Where should we put it?",
        name: "A nuclear reactor",
        blurb: "charges all your LiPos at once, please dont lick the glowing part",
        fuel: 38_900_000_000,
        picture: meme("reactor"),
        wide: true,
      },
    ],
  },
];

/** How a goal is saved: the item's id, plus a grant's size or the version ("drone-grant:50"). */
export function goalKey(item: ShopItem): string {
  const pick = item.grant ?? item.option;
  return pick ? `${item.id}:${pick}` : item.id;
}

export function findShopItem(sections: ShopSection[], key: string | null | undefined): ShopItem | undefined {
  const [id, pick] = (key ?? "").split(":");
  const item = sections.flatMap((s) => s.items).find((i) => i.id === id);
  if (!item) return undefined;
  return item.grant ? stackGrant(item, Number(pick)) : pickOption(item, pick);
}

/** What an admin changed about an item or a version. Null is as listed above, "" is taken out. */
export type ShopEdit = {
  key: string;
  /** Set for items added on the site. */
  section: string | null;
  name: string | null;
  blurb: string | null;
  note: string | null;
  ask: string | null;
  fuel: number | null;
  picture: ShopPicture | null;
  digital: boolean;
  hidden: boolean;
};

const textEdits = (edit: ShopEdit) => ({
  ...(edit.name && { name: edit.name }),
  ...(edit.blurb && { blurb: edit.blurb }),
  ...(edit.note !== null && { note: edit.note || undefined }),
  ...(edit.picture && { picture: edit.picture }),
});

/** The shop with the admins' changes. Hidden things are left out, unless you ask for them. */
export function applyEdits(edits: ShopEdit[], { withHidden = false } = {}): ShopSection[] {
  const byKey = new Map(edits.map((edit) => [edit.key, edit]));
  const shown = (key: string) => withHidden || !byKey.get(key)?.hidden;

  const edited = (item: ShopItem): ShopItem => {
    const edit = byKey.get(item.id);
    const next: ShopItem = { ...item, ...(edit && textEdits(edit)) };
    if (edit && edit.ask !== null) next.ask = edit.ask || undefined;
    if (edit?.fuel) {
      next.fuel = edit.fuel;
      // Bigger grants follow the price of the smallest.
      if (item.grant) next.grantRate = (item.grant * 100) / edit.fuel;
    }
    if (item.options) {
      const options = item.options
        // The first version is the item itself.
        .filter((option, at) => at === 0 || shown(`${item.id}:${option.id}`))
        .map((option, at) => {
          const change = at > 0 && byKey.get(`${item.id}:${option.id}`);
          return change ? { ...option, ...textEdits(change), ...(change.fuel && { fuel: change.fuel }) } : option;
        });
      next.options = options.length > 1 ? options : undefined;
    }
    return next;
  };

  const known = new Set(SHOP.flatMap((s) => s.items.map((i) => i.id)));
  return SHOP.map((section) => {
    const added = edits.flatMap((edit): ShopItem[] => {
      const { key: id, name, blurb, note, ask, fuel, picture, digital } = edit;
      if (edit.section !== section.id || known.has(id) || !name || !fuel || !picture) return [];
      return [{ id, name, blurb: blurb ?? "", note: note || undefined, ask: ask || undefined, fuel, picture, digital }];
    }).sort((a, b) => a.fuel - b.fuel);
    return { ...section, items: [...section.items.map(edited), ...added].filter((item) => shown(item.id)) };
  });
}
