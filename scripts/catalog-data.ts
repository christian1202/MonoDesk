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
  {
    slug: "oak-letter-tray",
    name: "Oak Letter Tray",
    category: "desk-accessories",
    description:
      "White oak tray with a raised lip, wide enough for A4 paper and deep enough that the post stops sliding off.",
    priceCentavos: 195_000,
    stock: 16,
    isActive: true,
    views: views("oak-letter-tray", [
      "White oak letter tray holding a folded letter",
      "Close view of the raised oak lip and the stopped corner",
      "The tray on a desk beside a notebook and a cup of coffee",
    ]),
  },
  {
    slug: "brass-valet-tray",
    name: "Brass Valet Tray",
    category: "desk-accessories",
    description:
      "A shallow brass tray with folded corners for keys, a watch and whatever else empties out of a pocket at the end of the day.",
    priceCentavos: 148_000,
    stock: 18,
    isActive: true,
    views: views("brass-valet-tray", [
      "Shallow brass valet tray with folded corners holding two pens",
      "Close view of the folded brass edge and the brushed base",
      "The tray on a desk beside a notebook and a cup of coffee",
    ]),
  },
  {
    slug: "walnut-pen-rest",
    name: "Walnut Pen Rest",
    category: "desk-accessories",
    description:
      "A low walnut trough finished with hard wax oil, keeping two working pens where your hand already is.",
    priceCentavos: 86_000,
    stock: 24,
    isActive: true,
    views: views("walnut-pen-rest", [
      "Walnut pen rest with two pens laid across it",
      "Close view of the milled trough and the waxed edge",
      "The rest on a desk beside a closed notebook",
    ]),
  },
  {
    slug: "felt-mouse-pad-graphite",
    name: "Felt Mouse Pad, Graphite",
    category: "desk-accessories",
    description:
      "Pressed wool felt with a woven face and a cork-backed base, so the mouse tracks quietly and the pad stays flat.",
    priceCentavos: 68_000,
    stock: 30,
    isActive: true,
    views: views("felt-mouse-pad-graphite", [
      "Graphite wool felt mouse pad seen from above",
      "Close view of the woven felt face and the stitched edge",
      "The pad under a mouse on a desk",
    ]),
  },
  {
    slug: "cork-mouse-pad",
    name: "Cork Mouse Pad",
    category: "desk-accessories",
    description:
      "Cork granulate pressed into a mat with a speckled face and a soft edge, warm under the wrist and quiet under the mouse.",
    priceCentavos: 52_000,
    stock: 36,
    isActive: true,
    views: views("cork-mouse-pad", [
      "Cork mouse pad with a speckled face seen from above",
      "Close view of the pressed cork edge and the speckle",
      "The pad under a mouse on a desk beside a cup",
    ]),
  },
  {
    slug: "leather-desk-blotter",
    name: "Leather Desk Blotter",
    category: "desk-accessories",
    description:
      "A stitched leather writing surface that rolls away for travel and gives a fountain pen something honest to press against.",
    priceCentavos: 285_000,
    stock: 9,
    isActive: true,
    views: views("leather-desk-blotter", [
      "Dark leather desk blotter with stitched edges",
      "Close view of the stitching and the rolled corner",
      "The blotter under a notebook on a desk",
    ]),
  },
  {
    slug: "alu-laptop-riser-broad",
    name: "Broad Aluminium Laptop Riser",
    category: "desk-accessories",
    description:
      "A wider welded aluminium riser that takes a fifteen inch machine without overhang, folded from one sheet and rubber-footed.",
    priceCentavos: 315_000,
    stock: 7,
    isActive: true,
    views: views("alu-laptop-riser-broad", [
      "Broad anodised aluminium laptop riser in profile",
      "Close view of the folded seam and the rubber feet",
      "The riser holding a pale laptop on a desk",
    ]),
  },
  {
    slug: "oak-document-stand",
    name: "Oak Document Stand",
    category: "desk-accessories",
    description:
      "A solid oak wedge with a brass lip that holds a page at reading angle without a clamp.",
    priceCentavos: 135_000,
    stock: 19,
    isActive: true,
    views: views("oak-document-stand", [
      "Oak document stand holding a ruled sheet at reading angle",
      "Close view of the brass lip and the oak wedge",
      "The stand holding a page on a desk beside a cup",
    ]),
  },
  {
    slug: "brass-pen-cup",
    name: "Brass Pen Cup",
    category: "desk-accessories",
    description:
      "A turned brass cup weighted low so it will not tip, holding pens short enough to reach without looking.",
    priceCentavos: 72_000,
    stock: 28,
    isActive: true,
    views: views("brass-pen-cup", [
      "Turned brass pen cup holding three pens",
      "Close view of the rolled rim and the weighted base",
      "The cup on a desk beside a notebook",
    ]),
  },
  {
    slug: "chalk-ceramic-pencil-cup",
    name: "Chalk Ceramic Pencil Cup",
    category: "desk-accessories",
    description:
      "Unglazed ceramic thrown in small batches, chalk pale and slightly porous, with pencils standing straight in it.",
    priceCentavos: 58_000,
    stock: 33,
    isActive: true,
    views: views("chalk-ceramic-pencil-cup", [
      "Chalk white ceramic pencil cup holding three pencils",
      "Close view of the unglazed rim and the speckled body",
      "The cup on a desk beside a closed notebook",
    ]),
  },
  {
    slug: "walnut-cable-box",
    name: "Walnut Cable Box",
    category: "desk-accessories",
    description:
      "A walnut box with a slot in the lid, so a charger and a lead live inside it and only the cable comes out.",
    priceCentavos: 118_000,
    stock: 21,
    isActive: true,
    views: views("walnut-cable-box", [
      "Walnut cable box with a slot cut into the top face",
      "Close view of the routed slot and the lid seam",
      "The box on a desk with a cable running out of it",
    ]),
  },
  {
    slug: "felt-drawer-organiser",
    name: "Felt Drawer Organiser",
    category: "desk-accessories",
    description:
      "Pressed felt dividers that drop into a wide drawer and give pens, cards and clips a place each.",
    priceCentavos: 89_000,
    stock: 26,
    isActive: true,
    views: views("felt-drawer-organiser", [
      "Charcoal felt drawer organiser with three compartments holding pens, a card and clips",
      "Close view of the felt dividers and the stitched base",
      "The organiser in a desk drawer",
    ]),
  },
  {
    slug: "brass-paperweight",
    name: "Brass Paperweight",
    category: "desk-accessories",
    description:
      "A solid brass disc with a brushed face, heavy enough to hold a page open on a breezy desk.",
    priceCentavos: 54_000,
    stock: 31,
    isActive: true,
    views: views("brass-paperweight", [
      "Solid brass disc paperweight resting on a sheet",
      "Close view of the brushed face and the chamfered edge",
      "The weight holding a page open on a desk",
    ]),
  },
  {
    slug: "stone-paperweight",
    name: "Stone Paperweight",
    category: "desk-accessories",
    description:
      "A square block of honed stone with softened corners, the one thing on the desk that never moves by accident.",
    priceCentavos: 48_000,
    stock: 22,
    isActive: true,
    views: views("stone-paperweight", [
      "Square honed stone paperweight on a pale surface",
      "Close view of the softened corner and the honed face",
      "The weight holding a page open on a desk",
    ]),
  },
  {
    slug: "brass-desk-clips",
    name: "Brass Desk Clips",
    category: "desk-accessories",
    description:
      "Three folded brass clips that hold paper without creasing it, sized to stay visible in a drawer.",
    priceCentavos: 42_000,
    stock: 40,
    isActive: true,
    views: views("brass-desk-clips", [
      "Three folded brass desk clips standing in a row",
      "Close view of one clip and its folded spring",
      "The clips holding pages on a desk",
    ]),
  },
  {
    slug: "charcoal-binder-clips",
    name: "Charcoal Binder Clips",
    category: "desk-accessories",
    description:
      "Powder-coated steel clips in a matte charcoal, five to a set, for the pages that will not stay put.",
    priceCentavos: 26_000,
    stock: 45,
    isActive: true,
    views: views("charcoal-binder-clips", [
      "Five matte charcoal binder clips in a row",
      "Close view of one clip and the coated handle",
      "The clips holding a manuscript stack on a desk",
    ]),
  },
  {
    slug: "oak-monitor-plinth",
    name: "Oak Monitor Plinth",
    category: "desk-accessories",
    description:
      "A low oak plinth that lifts a display eighty millimetres and hides the cables in the gap underneath it.",
    priceCentavos: 265_000,
    stock: 6,
    isActive: true,
    views: views("oak-monitor-plinth", [
      "Oak monitor plinth with a recessed cable channel",
      "Close view of the oak edge and the cable channel",
      "A monitor standing on the plinth on a desk",
    ]),
  },
  {
    slug: "brass-desk-clock",
    name: "Brass Desk Clock",
    category: "desk-accessories",
    description:
      "A quiet brass-cased clock with a chalk dial and no second hand, so it tells you the hour and stops fidgeting.",
    priceCentavos: 320_000,
    stock: 5,
    isActive: true,
    views: views("brass-desk-clock", [
      "Round brass desk clock with a pale dial and no second hand",
      "Close view of the brass bezel and the hour marks",
      "The clock standing on a desk beside a notebook",
    ]),
  },
  {
    slug: "alu-cable-organiser",
    name: "Aluminium Cable Organiser",
    category: "desk-accessories",
    description:
      "Three aluminium clips with a soft insert, holding charging leads at the back edge of the desk where they belong.",
    priceCentavos: 36_000,
    stock: 38,
    isActive: true,
    views: views("alu-cable-organiser", [
      "Three aluminium cable clips holding charging leads",
      "Close view of the soft insert and the machined edge",
      "The clips on a desk with two cables running through them",
    ]),
  },
  {
    slug: "walnut-desk-tidy",
    name: "Walnut Desk Tidy",
    category: "desk-accessories",
    description:
      "A walnut tray with two compartments, one for the things you use and one for the things you are about to put away.",
    priceCentavos: 158_000,
    stock: 13,
    isActive: true,
    views: views("walnut-desk-tidy", [
      "Walnut desk tidy with two compartments holding pens and a card",
      "Close view of the walnut divider and the oiled finish",
      "The tidy on a desk beside a cup",
    ]),
  },
  {
    slug: "steel-fountain-pen",
    name: "Steel Fountain Pen",
    category: "writing-tools",
    description:
      "Brushed steel barrel with a polished nib, a pocket clip and a converter, weighting the nib toward the paper.",
    priceCentavos: 145_000,
    stock: 14,
    isActive: true,
    views: views("steel-fountain-pen", [
      "Brushed steel fountain pen with a polished nib and a pocket clip",
      "Close view of the steel nib and the section",
      "The pen resting on a notebook on a desk",
    ]),
  },
  {
    slug: "walnut-ballpoint-pen",
    name: "Walnut Ballpoint Pen",
    category: "writing-tools",
    description:
      "A turned walnut barrel with a brass tip and a pocket clip, taking a standard refill when the ink runs out.",
    priceCentavos: 68_000,
    stock: 30,
    isActive: true,
    views: views("walnut-ballpoint-pen", [
      "Turned walnut ballpoint pen with a brass tip",
      "Close view of the brass tip and the pocket clip",
      "The pen resting beside a notebook on a desk",
    ]),
  },
  {
    slug: "brass-ruler-30cm",
    name: "Brass Ruler, 30 cm",
    category: "writing-tools",
    description:
      "A half-hard brass rule with etched marks and a bevelled edge, heavy enough to use as a straight edge while cutting.",
    priceCentavos: 62_000,
    stock: 24,
    isActive: true,
    views: views("brass-ruler-30cm", [
      "Brass ruler with etched centimetre marks lying on a pale surface",
      "Close view of the etched marks and the bevelled edge",
      "The ruler across a page on a desk",
    ]),
  },
  {
    slug: "alu-ruler-20cm",
    name: "Aluminium Ruler, 20 cm",
    category: "writing-tools",
    description:
      "An anodised aluminium rule with laser marks, light enough to keep in a notebook and straight enough to trust.",
    priceCentavos: 38_000,
    stock: 30,
    isActive: true,
    views: views("alu-ruler-20cm", [
      "Anodised aluminium ruler with laser marks lying on a pale surface",
      "Close view of the marked edge and the rounded end",
      "The ruler across a page on a desk",
    ]),
  },
  {
    slug: "charcoal-mechanical-pencil",
    name: "Charcoal Mechanical Pencil",
    category: "writing-tools",
    description:
      "Matte charcoal body with a knurled grip and a 0.5 mm lead, balanced so it sits back in the hand.",
    priceCentavos: 28_000,
    stock: 44,
    isActive: true,
    views: views("charcoal-mechanical-pencil", [
      "Matte charcoal mechanical pencil with a knurled grip and a 0.5 mm lead",
      "Close view of the knurled grip and the sharpened lead",
      "The pencil resting on a notebook on a desk",
    ]),
  },
  {
    slug: "graphite-pencil-set",
    name: "Graphite Pencil Set",
    category: "writing-tools",
    description:
      "Three lacquered pencils in soft, medium and hard graphite, sharpened and ready with a printed barrel.",
    priceCentavos: 34_000,
    stock: 36,
    isActive: true,
    views: views("graphite-pencil-set", [
      "Three dark lacquered pencils fanned on a pale surface",
      "Close view of the sharpened tips and the stamped barrel",
      "The pencils beside a notebook on a desk",
    ]),
  },
  {
    slug: "alu-pencil-extender",
    name: "Aluminium Pencil Extender",
    category: "writing-tools",
    description:
      "A knurled aluminium holder that grips a pencil down to the last inch, so nothing gets thrown away half used.",
    priceCentavos: 22_000,
    stock: 50,
    isActive: true,
    views: views("alu-pencil-extender", [
      "Aluminium pencil extender holding a short pencil",
      "Close view of the knurled collar and the gripped stub",
      "The extender on a notebook on a desk",
    ]),
  },
  {
    slug: "gum-eraser-block",
    name: "Gum Eraser Block",
    category: "writing-tools",
    description:
      "A slab of soft gum eraser that lifts graphite without polishing the paper, cut square so you can use the corner.",
    priceCentavos: 14_000,
    stock: 60,
    isActive: true,
    views: views("gum-eraser-block", [
      "Pale gum eraser block on a plain surface",
      "Close view of the cut corner and the matte face",
      "The eraser on a page on a desk",
    ]),
  },
  {
    slug: "indigo-ink-bottle",
    name: "Indigo Ink Bottle",
    category: "writing-tools",
    description:
      "Thirty millilitres of a deep indigo fountain pen ink in a glass bottle with a brass collar and a wide mouth.",
    priceCentavos: 56_000,
    stock: 27,
    isActive: true,
    views: views("indigo-ink-bottle", [
      "Glass ink bottle of deep indigo ink with a brass collar",
      "Close view of the brass collar and the label",
      "The bottle on a desk beside a fountain pen",
    ]),
  },
  {
    slug: "walnut-dip-pen",
    name: "Walnut Dip Pen",
    category: "writing-tools",
    description:
      "A turned walnut holder with a steel nib, for the letters worth the extra thirty seconds.",
    priceCentavos: 128_000,
    stock: 11,
    isActive: true,
    views: views("walnut-dip-pen", [
      "Turned walnut dip pen with a steel nib",
      "Close view of the nib and the ferrule",
      "The pen resting on a page on a desk",
    ]),
  },
  {
    slug: "walnut-pencil-sharpener",
    name: "Walnut Pencil Sharpener",
    category: "writing-tools",
    description:
      "A solid walnut block with a hardened steel blade set into the top face, cutting a long clean point.",
    priceCentavos: 48_000,
    stock: 29,
    isActive: true,
    views: views("walnut-pencil-sharpener", [
      "Solid walnut pencil sharpener with a dark blade opening in the top face",
      "Close view of the blade opening and the walnut edge",
      "The sharpener on a desk beside a pencil",
    ]),
  },
  {
    slug: "walnut-letter-opener",
    name: "Walnut Letter Opener",
    category: "writing-tools",
    description:
      "A walnut handle with a tempered blade, thin enough to open an envelope without tearing the letter inside.",
    priceCentavos: 54_000,
    stock: 23,
    isActive: true,
    views: views("walnut-letter-opener", [
      "Walnut letter opener with a slender blade",
      "Close view of the blade edge and the walnut handle",
      "The opener beside an opened letter on a desk",
    ]),
  },
  {
    slug: "calligraphy-brush",
    name: "Calligraphy Brush",
    category: "writing-tools",
    description:
      "A walnut-handled brush with a tapered bristle head, holding ink long enough for a full line.",
    priceCentavos: 42_000,
    stock: 25,
    isActive: true,
    views: views("calligraphy-brush", [
      "Walnut calligraphy brush with a dark tapered bristle head",
      "Close view of the bristles and the ferrule",
      "The brush resting on a page on a desk",
    ]),
  },
  {
    slug: "brass-wax-stamp",
    name: "Brass Wax Stamp",
    category: "writing-tools",
    description:
      "A turned brass stamp with a plain face, warmed and pressed into a wax seal for an envelope that matters.",
    priceCentavos: 98_000,
    stock: 17,
    isActive: true,
    views: views("brass-wax-stamp", [
      "Turned brass wax stamp standing on a red wax seal",
      "Close view of the stamp face and the wax seal",
      "The stamp beside a sealed envelope on a desk",
    ]),
  },
  {
    slug: "steel-nib-set",
    name: "Steel Nib Set",
    category: "writing-tools",
    description:
      "Six steel nibs in a shallow tin, from hairline to broad, for a dip pen and a letter that needs more than one voice.",
    priceCentavos: 112_000,
    stock: 12,
    isActive: true,
    views: views("steel-nib-set", [
      "Shallow tin of steel nibs",
      "Close view of the nibs in the tin",
      "The open tin on a desk beside a dip pen",
    ]),
  },
  {
    slug: "ink-cartridge-tin",
    name: "Ink Cartridge Tin",
    category: "writing-tools",
    description:
      "A brass tin of standard international cartridges in a warm black, sealed so they keep for years.",
    priceCentavos: 39_000,
    stock: 34,
    isActive: true,
    views: views("ink-cartridge-tin", [
      "Small brass tin of ink cartridges",
      "Close view of the tin lid and the pressed seam",
      "The tin on a desk beside a fountain pen",
    ]),
  },
  {
    slug: "a5-linen-notebook",
    name: "A5 Linen Notebook",
    category: "paper-goods",
    description:
      "A linen-bound A5 notebook with ninety-two dot-grid pages, a ribbon marker and an elastic band that stays tight.",
    priceCentavos: 52_000,
    stock: 26,
    isActive: true,
    views: views("a5-linen-notebook", [
      "Linen-bound A5 notebook with an elastic band and a ribbon marker",
      "Close view of the linen cover and the page block",
      "The notebook on a desk beside a cup",
    ]),
  },
  {
    slug: "a4-dot-grid-notebook",
    name: "A4 Dot-Grid Notebook",
    category: "paper-goods",
    description:
      "An A4 notebook with a charcoal cover and dot-grid pages, sized for a page of a plan rather than a list.",
    priceCentavos: 64_000,
    stock: 22,
    isActive: true,
    views: views("a4-dot-grid-notebook", [
      "Charcoal A4 notebook with dot-grid pages and an elastic band",
      "Close view of the dot grid and the charcoal cover",
      "The notebook open on a desk beside a pencil",
    ]),
  },
  {
    slug: "kraft-pocket-notebook",
    name: "Kraft Pocket Notebook",
    category: "paper-goods",
    description:
      "A small kraft notebook with a stitched spine and a ribbon marker, for the coat pocket that keeps losing lists.",
    priceCentavos: 24_000,
    stock: 48,
    isActive: true,
    views: views("kraft-pocket-notebook", [
      "Small kraft notebook with a stitched spine and a ribbon marker",
      "Close view of the stitched spine and the kraft cover",
      "The notebook on a desk beside a cup",
    ]),
  },
  {
    slug: "a4-sketchbook",
    name: "A4 Sketchbook",
    category: "paper-goods",
    description:
      "A pale A4 sketchbook with ruled guide lines under the cover, opening flat for a drawing that runs over the fold.",
    priceCentavos: 78_000,
    stock: 19,
    isActive: true,
    views: views("a4-sketchbook", [
      "Pale A4 sketchbook with a ruled band and an elastic band",
      "Close view of the exposed page block and the cover",
      "The sketchbook on a desk",
    ]),
  },
  {
    slug: "letter-writing-set",
    name: "Letter Writing Set",
    category: "paper-goods",
    description:
      "Ten sheets of cream laid paper and five envelopes, banded in brass, for the letters that still get posted.",
    priceCentavos: 46_000,
    stock: 28,
    isActive: true,
    views: views("letter-writing-set", [
      "Stack of cream writing paper banded in brass",
      "Close view of the paper edge and the brass band",
      "The stack on a desk beside a pen",
    ]),
  },
  {
    slug: "memo-cube-refill",
    name: "Memo Cube Refill",
    category: "paper-goods",
    description:
      "A cube of five hundred refill sheets with a ruled band, sized to fit the brass cube already on your desk.",
    priceCentavos: 32_000,
    stock: 35,
    isActive: true,
    views: views("memo-cube-refill", [
      "Cube of ruled memo sheets seen from above",
      "Close view of the ruled sheets and the cut edge",
      "The cube on a desk beside a cup",
    ]),
  },
  {
    slug: "brass-card-stand",
    name: "Brass Card Stand",
    category: "paper-goods",
    description:
      "A brass stand that holds a postcard or a business card at reading angle, with a lip that keeps it from sliding.",
    priceCentavos: 58_000,
    stock: 21,
    isActive: true,
    views: views("brass-card-stand", [
      "Brass card stand holding a small card at reading angle",
      "Close view of the lip and the brass base",
      "The stand on a desk beside a notebook",
    ]),
  },
  {
    slug: "cork-pin-board",
    name: "Cork Pin Board",
    category: "paper-goods",
    description:
      "A cork pin board with a soft frame that takes a pin without complaint and a surface that hides the holes.",
    priceCentavos: 132_000,
    stock: 14,
    isActive: true,
    views: views("cork-pin-board", [
      "Cork pin board with two pinned notes",
      "Close view of the cork face and the frame edge",
      "The board on a wall above a desk",
    ]),
  },
  {
    slug: "charcoal-pin-board",
    name: "Charcoal Pin Board",
    category: "paper-goods",
    description:
      "A charcoal board with a painted steel face, taking magnets as well as pins, for the things you need to see.",
    priceCentavos: 142_000,
    stock: 12,
    isActive: true,
    views: views("charcoal-pin-board", [
      "Charcoal pin board with two pinned notes",
      "Close view of the painted face and the frame",
      "The board on a wall above a desk",
    ]),
  },
  {
    slug: "kraft-storage-box",
    name: "Kraft Storage Box",
    category: "paper-goods",
    description:
      "A kraft box with a fitted lid and a double-wall base, sized for a year of receipts and old notebooks.",
    priceCentavos: 96_000,
    stock: 18,
    isActive: true,
    views: views("kraft-storage-box", [
      "Kraft storage box with a fitted lid",
      "Close view of the lid seam and the folded corner",
      "The box on a desk beside a notebook",
    ]),
  },
  {
    slug: "wax-seal-sticks",
    name: "Wax Seal Sticks",
    category: "paper-goods",
    description:
      "Three sticks of deep red sealing wax in a waxed box, enough for sixty seals and still in the drawer next year.",
    priceCentavos: 44_000,
    stock: 30,
    isActive: true,
    views: views("wax-seal-sticks", [
      "Three red sealing wax sticks lying on a waxed box",
      "Close view of the wax sticks and the box edge",
      "The open box on a desk beside a brass stamp",
    ]),
  },
  {
    slug: "brass-index-clips",
    name: "Brass Index Clips",
    category: "paper-goods",
    description:
      "Four brass clips with a folded spine, holding the pages of a manuscript that has outgrown a paperclip.",
    priceCentavos: 28_000,
    stock: 42,
    isActive: true,
    views: views("brass-index-clips", [
      "Four brass index clips standing in a row",
      "Close view of one clip and its folded spine",
      "The clips holding a manuscript stack on a desk",
    ]),
  },
  {
    slug: "kraft-document-folder",
    name: "Kraft Document Folder",
    category: "paper-goods",
    description:
      "A kraft folder with a fitted lid and a flat base, keeping a project's paper in one place until it is finished.",
    priceCentavos: 36_000,
    stock: 33,
    isActive: true,
    views: views("kraft-document-folder", [
      "Kraft document folder with a fitted lid",
      "Close view of the folded lid and the kraft face",
      "The folder on a desk beside a notebook",
    ]),
  },
  {
    slug: "oak-paper-tray",
    name: "Oak Paper Tray",
    category: "paper-goods",
    description:
      "A white oak tray that holds a week of A4 without bowing, with a lip low enough to see the top sheet.",
    priceCentavos: 168_000,
    stock: 10,
    isActive: true,
    views: views("oak-paper-tray", [
      "White oak paper tray holding a stack of paper",
      "Close view of the oak lip and the paper edge",
      "The tray on a desk beside a cup",
    ]),
  },
  {
    slug: "walnut-desk-lamp",
    name: "Walnut Desk Lamp",
    category: "lighting",
    description:
      "A walnut-based desk lamp with a brass cone shade and a warm 2700K bulb, focused where the page is.",
    priceCentavos: 395_000,
    stock: 6,
    isActive: true,
    views: views("walnut-desk-lamp", [
      "Walnut desk lamp with a brass cone shade and a warm glowing bulb",
      "Close view of the brass shade and the walnut base",
      "The lamp lit on a desk beside a notebook and a cup",
    ]),
  },
  {
    slug: "alu-task-lamp",
    name: "Aluminium Task Lamp",
    category: "lighting",
    description:
      "An anodised aluminium task lamp with a domed head and a weighted base, throwing a bright pool on one page.",
    priceCentavos: 285_000,
    stock: 9,
    isActive: true,
    views: views("alu-task-lamp", [
      "Anodised aluminium task lamp with a domed head",
      "Close view of the domed head and the joint",
      "The lamp lit on a desk beside a cup",
    ]),
  },
  {
    slug: "chalk-ceramic-lamp",
    name: "Chalk Ceramic Lamp",
    category: "lighting",
    description:
      "An unglazed ceramic lamp in chalk white with a linen flex and a small cone shade, warm without being dim.",
    priceCentavos: 245_000,
    stock: 8,
    isActive: true,
    views: views("chalk-ceramic-lamp", [
      "Chalk white ceramic desk lamp with a cone shade",
      "Close view of the unglazed shade and the flex",
      "The lamp lit on a desk beside a notebook",
    ]),
  },
  {
    slug: "brass-bedside-lamp",
    name: "Brass Bedside Lamp",
    category: "lighting",
    description:
      "A small brass lamp with a domed shade and a weighted base, sized for a bedside table rather than a desk.",
    priceCentavos: 365_000,
    stock: 7,
    isActive: true,
    views: views("brass-bedside-lamp", [
      "Small brass bedside lamp with a domed shade",
      "Close view of the domed shade and the brass base",
      "The lamp lit beside a cup on a table",
    ]),
  },
  {
    slug: "oak-lantern",
    name: "Oak Lantern",
    category: "lighting",
    description:
      "An oak-framed lantern with a glass chimney and a brass ring handle, for a candle that stays lit outdoors.",
    priceCentavos: 285_000,
    stock: 6,
    isActive: true,
    views: views("oak-lantern", [
      "Oak-framed lantern with a chimney candle and a ring handle",
      "Close view of the oak frame and the brass ring",
      "The lantern lit on a desk beside a cup",
    ]),
  },
  {
    slug: "brass-lantern-tall",
    name: "Tall Brass Lantern",
    category: "lighting",
    description:
      "A taller brass lantern with a glass chimney and a wooden handle, throwing a column of light across a table.",
    priceCentavos: 340_000,
    stock: 5,
    isActive: true,
    views: views("brass-lantern-tall", [
      "Tall brass lantern with a glass chimney and a heavy base",
      "Close view of the brass frame and the chimney",
      "The lantern lit on a table beside a cup",
    ]),
  },
  {
    slug: "amber-pendant-bulb",
    name: "Amber Pendant Bulb",
    category: "lighting",
    description:
      "A long amber glass bulb on an E27 base, rated 2200K, hanging low over a reading chair on a fabric flex.",
    priceCentavos: 68_000,
    stock: 24,
    isActive: true,
    views: views("amber-pendant-bulb", [
      "Long amber glass pendant bulb glowing warm",
      "Close view of the filament and the E27 base",
      "The bulb hanging over a desk",
    ]),
  },
  {
    slug: "globe-filament-bulb",
    name: "Globe Filament Bulb",
    category: "lighting",
    description:
      "A round filament bulb with an exposed spiral, dimmable down to a glow that still reads on paper.",
    priceCentavos: 64_000,
    stock: 26,
    isActive: true,
    views: views("globe-filament-bulb", [
      "Round glass filament bulb with a visible spiral filament",
      "Close view of the filament and the base",
      "The bulb fitted in a desk lamp",
    ]),
  },
  {
    slug: "brass-candle-stand",
    name: "Brass Candle Stand",
    category: "lighting",
    description:
      "A turned brass stand for one taper candle, with a drip cup that keeps the wax off the desk.",
    priceCentavos: 92_000,
    stock: 20,
    isActive: true,
    views: views("brass-candle-stand", [
      "Turned brass candle stand with one lit taper candle",
      "Close view of the drip cup and the brass stem",
      "The stand lit on a desk beside a cup",
    ]),
  },
  {
    slug: "cork-tealight-set",
    name: "Cork Tealight Set",
    category: "lighting",
    description:
      "Three cork holders for tealights, cut from one block, warm to the touch and cool enough to move while lit.",
    priceCentavos: 58_000,
    stock: 28,
    isActive: true,
    views: views("cork-tealight-set", [
      "Three cork tealight holders with lit candles",
      "Close view of the cork rim and the candle cup",
      "The holders lit on a desk beside a notebook",
    ]),
  },
  {
    slug: "brass-clip-light",
    name: "Brass Clip Light",
    category: "lighting",
    description:
      "A brass clip light with a flexible neck and three brightness levels, clamping to a shelf and pointing where you need it.",
    priceCentavos: 105_000,
    stock: 15,
    isActive: true,
    views: views("brass-clip-light", [
      "Brass clip light with a flexible neck on a shelf edge",
      "Close view of the clamp and the LED head",
      "The light lit on a desk beside a notebook",
    ]),
  },
];
