/**
 * The demo catalogue, shared by the seed script.
 *
 * Every product carries three gallery views with alt text that describes what the
 * render actually shows. Images live in public/images/products/<slug>-<n>.webp and
 * are produced by scripts/render-products.py, so the catalogue text and the artwork
 * stay in step: change a product here, re-run the renderer and the seeder.
 */

export interface CatalogView {
  url: string;
  alt: string;
}

export interface CatalogProduct {
  slug: string;
  name: string;
  category: "desk-accessories" | "writing-tools" | "paper-goods" | "lighting";
  description: string;
  priceCentavos: number;
  stock: number;
  isActive: boolean;
  views: CatalogView[];
}

function views(slug: string, alts: [string, string, string]): CatalogView[] {
  return alts.map((alt, index) => ({
    url: `/images/products/${slug}-${index + 1}.webp`,
    alt,
  }));
}

export const CATEGORIES = [
  { name: "Desk Accessories", slug: "desk-accessories" },
  { name: "Writing Tools", slug: "writing-tools" },
  { name: "Paper Goods", slug: "paper-goods" },
  { name: "Lighting", slug: "lighting" },
] as const;

export const PRODUCTS: CatalogProduct[] = [
  {
    slug: "mono-aluminium-laptop-stand",
    name: "Mono Aluminium Laptop Stand",
    category: "desk-accessories",
    description:
      "Anodised aluminium bent into a fourteen degree riser, folding flat for travel and rubber-footed so it stays where you put it.",
    priceCentavos: 249_900,
    stock: 14,
    isActive: true,
    views: views("mono-aluminium-laptop-stand", [
      "Anodised aluminium laptop stand in profile, raising a pale grey laptop off the desk",
      "Close view of the folded hinge, the rubber feet and the brushed edge",
      "The stand in use beside a notebook and a cup of coffee",
    ]),
  },
  {
    slug: "walnut-monitor-riser",
    name: "Walnut Monitor Riser",
    category: "desk-accessories",
    description:
      "Solid walnut platform with a recessed channel for cables underneath, lifting a 27 inch display to eye level.",
    priceCentavos: 385_000,
    stock: 0,
    isActive: true,
    views: views("walnut-monitor-riser", [
      "Walnut monitor riser with a recessed cable channel and four short legs",
      "Detail of the cable channel cut into the walnut platform",
      "A monitor standing on the riser with the cable routed underneath",
    ]),
  },
  {
    slug: "felt-desk-mat-charcoal",
    name: "Felt Desk Mat in Charcoal",
    category: "desk-accessories",
    description:
      "Dense merino blend felt over a cork backing, cut wide enough for a full keyboard and a mouse.",
    priceCentavos: 129_000,
    stock: 22,
    isActive: true,
    views: views("felt-desk-mat-charcoal", [
      "Charcoal felt desk mat with a cork edge showing along the bottom",
      "Close view of the felt surface and the stitched border",
      "The mat under a keyboard and a mouse on a wooden desk",
    ]),
  },
  {
    slug: "cable-keeper-set",
    name: "Cable Keeper Set",
    category: "desk-accessories",
    description:
      "Six machined clips on 3M adhesive, each one holding a charging cable exactly where you last left it.",
    priceCentavos: 45_000,
    stock: 40,
    isActive: true,
    views: views("cable-keeper-set", [
      "Six charcoal cable clips holding a beige charging cable in a row",
      "Close view of one clip with the cable seated in the opening",
      "A cable running along the back of a desk through the clips",
    ]),
  },
  {
    slug: "contour-mechanical-pencil",
    name: "Contour Mechanical Pencil",
    category: "writing-tools",
    description:
      "0.5 millimetre drafting pencil in brushed brass with a knurled grip, a metal clip and a replaceable eraser.",
    priceCentavos: 32_000,
    stock: 35,
    isActive: true,
    views: views("contour-mechanical-pencil", [
      "Brass mechanical pencil lying at an angle on warm paper",
      "Close view of the knurled grip and the graphite tip",
      "The pencil beside a dot-grid notebook and a loose sheet of paper",
    ]),
  },
  {
    slug: "graphite-rollerball-pen",
    name: "Graphite Rollerball Pen",
    category: "writing-tools",
    description:
      "Matte graphite barrel with 0.5 millimetre liquid ink, refillable, weighted to sit balanced in the hand.",
    priceCentavos: 12_000,
    stock: 30,
    isActive: true,
    views: views("graphite-rollerball-pen", [
      "Graphite rollerball pen with a matte barrel and a brass tip",
      "Close view of the cap, the metal clip and the barrel seam",
      "The pen resting on an open notebook with handwriting",
    ]),
  },
  {
    slug: "a5-dot-grid-notebook",
    name: "A5 Dot-Grid Notebook",
    category: "paper-goods",
    description:
      "Ninety-two dot-grid pages in a thread-bound linen cover with a ribbon marker, opening flat at any spread.",
    priceCentavos: 39_500,
    stock: 28,
    isActive: true,
    views: views("a5-dot-grid-notebook", [
      "Charcoal linen notebook closed with a ribbon marker showing",
      "Close view of the page block, the stitched spine and the ribbon",
      "The notebook open flat showing a spread of dot-grid pages",
    ]),
  },
  {
    slug: "weekly-desk-pad",
    name: "Weekly Desk Pad",
    category: "paper-goods",
    description:
      "Fifty undated weekly sheets with a tear-off edge, printed on 100 gsm uncoated stock over a rigid backing board.",
    priceCentavos: 26_000,
    stock: 18,
    isActive: true,
    views: views("weekly-desk-pad", [
      "Weekly desk pad in cream paper with a charcoal header band",
      "Close view of the printed day columns and the tear-off edge",
      "The pad beside a pen on a wooden desk",
    ]),
  },
  {
    slug: "sticky-note-trio",
    name: "Sticky Note Trio",
    category: "paper-goods",
    description:
      "Three low-tack pads in charcoal, stone and chalk, lifting without tearing the page underneath.",
    priceCentavos: 8_550,
    stock: 50,
    isActive: true,
    views: views("sticky-note-trio", [
      "Three sticky note pads stacked and offset in charcoal, stone and chalk",
      "Close view of the pad edges and the exposed adhesive strip",
      "The notes stuck to the edge of a notebook page",
    ]),
  },
  {
    slug: "brass-task-lamp",
    name: "Brass Task Lamp",
    category: "lighting",
    description:
      "Articulated brass arm with a warm 2700K dimmable head on a weighted walnut base, reaching over a keyboard without a clamp.",
    priceCentavos: 475_000,
    stock: 4,
    isActive: true,
    views: views("brass-task-lamp", [
      "Brass task lamp with an articulated arm and a walnut base, lit",
      "Close view of the brass joint, the tension screw and the shade",
      "The lamp lighting a desk with a notebook and a keyboard",
    ]),
  },
  {
    slug: "clip-on-reading-light",
    name: "Clip-On Reading Light",
    category: "lighting",
    description:
      "USB-C rechargeable clip light with three brightness levels and a forty hour run time.",
    priceCentavos: 89_000,
    stock: 9,
    isActive: true,
    views: views("clip-on-reading-light", [
      "Charcoal clip-on reading light with a short gooseneck and a flat head",
      "Close view of the clamp, the charging port and the power button",
      "The light clipped to a book, lighting the page",
    ]),
  },
  {
    slug: "oak-pen-tray",
    name: "Oak Pen Tray",
    category: "writing-tools",
    description:
      "Solid white oak tray with two pen channels and a notch for a notebook. Discontinued in 2025.",
    priceCentavos: 72_000,
    stock: 0,
    isActive: false,
    views: views("oak-pen-tray", [
      "White oak pen tray with two carved channels",
      "Close view of the rounded channel and the bevelled rim",
      "Two pens resting in the tray beside a notebook",
    ]),
  },
  {
    slug: "oak-desk-organiser",
    name: "Oak Desk Organiser",
    category: "desk-accessories",
    description:
      "White oak base with four compartments sized for pens, a phone, a stack of cards and a pair of glasses.",
    priceCentavos: 189_000,
    stock: 11,
    isActive: true,
    views: views("oak-desk-organiser", [
      "White oak desk organiser with four compartments and brass corner pins",
      "Close view of the compartment dividers and the oiled oak grain",
      "The organiser holding pens, glasses and cards on a desk",
    ]),
  },
  {
    slug: "brass-desk-weight",
    name: "Brass Desk Weight",
    category: "desk-accessories",
    description:
      "Solid brass cylinder, heavy enough to hold a loose stack of invoices or a sketch pad flat against the desk.",
    priceCentavos: 64_000,
    stock: 26,
    isActive: true,
    views: views("brass-desk-weight", [
      "Solid brass desk weight, a squat cylinder with a brushed top",
      "Close view of the turned edge and the brushed brass surface",
      "The weight holding down a sheet of paper beside a pencil",
    ]),
  },
  {
    slug: "cork-coaster-set",
    name: "Cork Coaster Set",
    category: "desk-accessories",
    description:
      "Four cork coasters cut from a single block and left unsealed, so they darken honestly with use.",
    priceCentavos: 38_000,
    stock: 34,
    isActive: true,
    views: views("cork-coaster-set", [
      "Four cork coasters stacked and slightly fanned",
      "Close view of the cut cork edge and the stamped mark",
      "A coaster under a cup of coffee on a wooden desk",
    ]),
  },
  {
    slug: "felt-keyboard-rest",
    name: "Felt Keyboard Rest",
    category: "desk-accessories",
    description:
      "A felt-covered bar that lifts the wrists level with a low profile keyboard and stays put on the desk.",
    priceCentavos: 95_000,
    stock: 15,
    isActive: true,
    views: views("felt-keyboard-rest", [
      "Charcoal felt keyboard rest, a long low bar with rounded ends",
      "Close view of the felt wrap over the padded core",
      "The rest in front of a slim keyboard",
    ]),
  },
  {
    slug: "brass-fountain-pen",
    name: "Brass Fountain Pen",
    category: "writing-tools",
    description:
      "Brass barrel and cap with a medium steel nib and a converter, taking cartridges when you travel.",
    priceCentavos: 165_000,
    stock: 12,
    isActive: true,
    views: views("brass-fountain-pen", [
      "Brass fountain pen with the cap posted, nib showing",
      "Close view of the steel nib, the feed and the brass section",
      "The pen writing a line in an open notebook",
    ]),
  },
  {
    slug: "brass-letter-opener",
    name: "Brass Letter Opener",
    category: "writing-tools",
    description:
      "A single tapered brass blade, polished to a soft sheen and balanced in the palm.",
    priceCentavos: 58_000,
    stock: 21,
    isActive: true,
    views: views("brass-letter-opener", [
      "Brass letter opener lying diagonally on warm paper",
      "Close view of the tapered blade and the rounded handle",
      "The opener slipping under the flap of an envelope",
    ]),
  },
  {
    slug: "ink-bottle-amber",
    name: "Amber Ink Bottle",
    category: "writing-tools",
    description:
      "Thirty millilitres of amber glass under a brass lid, filled with a warm black ink that dries matte.",
    priceCentavos: 42_000,
    stock: 24,
    isActive: true,
    views: views("ink-bottle-amber", [
      "Amber glass ink bottle with a brass lid and a paper label",
      "Close view of the glass shoulder and the brass cap",
      "The bottle open beside a fountain pen and a sheet of paper",
    ]),
  },
  {
    slug: "brass-pencil-sharpener",
    name: "Brass Pencil Sharpener",
    category: "writing-tools",
    description:
      "Solid brass block with a carbon steel blade, taking an 8 millimetre pencil to a long point.",
    priceCentavos: 35_000,
    stock: 39,
    isActive: true,
    views: views("brass-pencil-sharpener", [
      "Solid brass pencil sharpener, a small block with a steel blade",
      "Close view of the sharpening hole and the blade screw",
      "A pencil sharpened over the block with shavings beside it",
    ]),
  },
  {
    slug: "wax-seal-kit",
    name: "Wax Seal Kit",
    category: "paper-goods",
    description:
      "Brass seal stamp with a turned wooden handle, a stick of sealing wax and two spare wicks.",
    priceCentavos: 110_000,
    stock: 8,
    isActive: true,
    views: views("wax-seal-kit", [
      "Brass wax seal stamp with a wooden handle beside a stick of wax",
      "Close view of the engraved brass seal face",
      "A sealed envelope with a wax stamp on the flap",
    ]),
  },
  {
    slug: "kraft-envelope-set",
    name: "Kraft Envelope Set",
    category: "paper-goods",
    description:
      "Twelve recycled kraft envelopes with a gummed flap, sized for an A5 card or a folded letter.",
    priceCentavos: 34_000,
    stock: 30,
    isActive: true,
    views: views("kraft-envelope-set", [
      "A stack of kraft envelopes with one turned over to show the flap",
      "Close view of the gummed flap and the recycled paper texture",
      "An addressed envelope beside a pen on a desk",
    ]),
  },
  {
    slug: "index-card-set",
    name: "Index Card Set",
    category: "paper-goods",
    description:
      "Fifty ruled index cards in a kraft band, cut to a size that still fits a shirt pocket.",
    priceCentavos: 29_500,
    stock: 25,
    isActive: true,
    views: views("index-card-set", [
      "A banded stack of ruled index cards with one card standing out",
      "Close view of the ruled lines and the kraft band",
      "Three cards on a desk with a pencil",
    ]),
  },
  {
    slug: "brass-bookmark-set",
    name: "Brass Bookmark Set",
    category: "paper-goods",
    description:
      "Three thin brass bookmarks, each one polished and stamped with a single line.",
    priceCentavos: 32_000,
    stock: 33,
    isActive: true,
    views: views("brass-bookmark-set", [
      "Three thin brass bookmarks fanned out on warm paper",
      "Close view of the stamped line and the rolled edge",
      "A bookmark holding a page in an open book",
    ]),
  },
  {
    slug: "brass-lantern",
    name: "Brass Lantern",
    category: "lighting",
    description:
      "A brass carry lantern with a glass chimney and a wooden handle, sized for a dinner table or a reading chair.",
    priceCentavos: 245_000,
    stock: 6,
    isActive: true,
    views: views("brass-lantern", [
      "Brass carry lantern with a glass chimney, lit",
      "Close view of the brass frame, the glass and the wooden handle",
      "The lantern on a dinner table beside two plates",
    ]),
  },
  {
    slug: "amber-table-bulb",
    name: "Amber Table Bulb",
    category: "lighting",
    description:
      "An amber glass bulb on an E27 base, rated 2200K so it reads like candlelight in a pendant or a lamp.",
    priceCentavos: 79_000,
    stock: 17,
    isActive: true,
    views: views("amber-table-bulb", [
      "Amber glass table bulb on a brass E27 base",
      "Close view of the filament glowing inside the amber glass",
      "The bulb lit in a simple pendant above a table",
    ]),
  },
  {
    slug: "oak-candle-holder",
    name: "Oak Candle Holder",
    category: "lighting",
    description:
      "White oak block with three brass cups, holding taper candles at an even height across a table.",
    priceCentavos: 88_000,
    stock: 13,
    isActive: true,
    views: views("oak-candle-holder", [
      "White oak candle holder with three brass cups and three taper candles",
      "Close view of a brass cup set into the oak block",
      "The holder lit on a table beside a glass of water",
    ]),
  },
];
