export interface InfoSection {
  heading: string;
  paragraphs?: string[];
  list?: string[];
}

export interface InfoArticle {
  eyebrow: string;
  title: string;
  intro: string;
  sections: InfoSection[];
}

export const INFO_ARTICLES: Record<string, InfoArticle> = {
  "shipping-returns": {
    eyebrow: "Support",
    title: "Shipping and returns",
    intro:
      "Every order leaves our Makati warehouse within two working days, packed in a recycled board box with a card care sheet.",
    sections: [
      {
        heading: "Delivery windows",
        list: [
          "Metro Manila: 1–2 working days after dispatch, PHP 120 flat, free over PHP 2,000.",
          "Provincial Luzon: 3–5 working days, PHP 220 flat.",
          "Visayas and Mindanao: 5–7 working days, PHP 260 flat.",
          "Pickup at Warehouse 8, Chino Roces: ready the next working day, no charge.",
        ],
      },
      {
        heading: "Tracking",
        paragraphs: [
          "Every order gets an ORD number on the confirmation page. Use Track an order with that number and the email from checkout to see the current status.",
        ],
      },
      {
        heading: "Returns",
        paragraphs: [
          "Unused pieces can come back within 30 days in their original packaging. We refund the item price; the original delivery fee is not refunded unless the item was faulty.",
          "Write to hello@monodesk.ph with your order number and a photo, and we will send a return label.",
        ],
      },
    ],
  },
  "product-care": {
    eyebrow: "Support",
    title: "Product care",
    intro: "These are working objects, not display pieces. A little care keeps them working for a decade.",
    sections: [
      {
        heading: "Anodised aluminium",
        paragraphs: [
          "Wipe with a soft damp cloth, then dry. Avoid abrasive pads and ammonia cleaners, which dull the anodised surface.",
        ],
      },
      {
        heading: "Walnut and oak",
        paragraphs: [
          "Dust with a dry cloth. Twice a year, work a thin coat of furniture wax along the grain. Keep the piece out of standing water and direct afternoon sun.",
        ],
      },
      {
        heading: "Brass",
        paragraphs: [
          "Brass darkens with handling, which is intended. If you prefer the bright finish, polish with a brass cloth; if you prefer the patina, leave it alone.",
        ],
      },
      {
        heading: "Paper goods",
        paragraphs: [
          "Store flat and dry. The dot-grid notebooks use 100 gsm uncoated stock, so fountain pen ink may shadow slightly through the page.",
        ],
      },
    ],
  },
  contact: {
    eyebrow: "Support",
    title: "Contact us",
    intro: "A small team answers every message, usually within one working day.",
    sections: [
      {
        heading: "Studio and warehouse",
        list: [
          "Unit 4B, Warehouse 8, 1188 Chino Roces Avenue, Makati City 1231",
          "Open Monday to Friday, 9:00–18:00, and Saturday 9:00–13:00",
          "Pickup orders: bring your ORD number and one ID",
        ],
      },
      {
        heading: "Write or call",
        list: ["hello@monodesk.ph", "+63 2 8555 0143", "For order-specific questions, include the ORD number."],
      },
      {
        heading: "Wholesale and press",
        paragraphs: [
          "Write to hello@monodesk.ph with the subject line Wholesale or Press. We keep a small number of trade accounts open each quarter.",
        ],
      },
    ],
  },
  "our-studio": {
    eyebrow: "Studio",
    title: "Our studio",
    intro:
      "MonoDesk began in 2019 as two people building one laptop stand in a Pasig workshop. The collection has grown to eighty-eight objects, and it is still on purpose.",
    sections: [
      {
        heading: "How we work",
        paragraphs: [
          "Every piece starts as a full-size mock-up in cardboard and pine. Nothing goes to a machinist until we have used the prototype for a fortnight.",
          "Production runs are small: forty to two hundred pieces, machined in Pasig and hand-finished in our Makati warehouse.",
        ],
      },
      {
        heading: "Why not more",
        paragraphs: [
          "A desk needs support, light, a writing surface, and something to write on. Every one of the eighty-eight objects answers one of those four jobs, and nothing is here to fill a shelf or rotate with the season.",
        ],
      },
    ],
  },
  materials: {
    eyebrow: "Studio",
    title: "Materials",
    intro: "Three materials, chosen for how they age rather than how they photograph.",
    sections: [
      {
        heading: "Anodised aluminium",
        paragraphs: [
          "6000-series sheet, bent and anodised in Pasig. Light enough to move daily, stiff enough to hold a laptop at fourteen degrees without flex.",
        ],
      },
      {
        heading: "Walnut and oak",
        paragraphs: [
          "Offcuts from a furniture shop in Pampanga, kiln-dried to 8% moisture and finished with hard wax oil. Grain and colour vary between pieces; that is the material, not a defect.",
        ],
      },
      {
        heading: "Brass",
        paragraphs: [
          "Solid, not plated. Lamp arms and pen grips are left unlacquered so they develop a patina where your hands fall.",
        ],
      },
    ],
  },
  sustainability: {
    eyebrow: "Studio",
    title: "Sustainability",
    intro: "The most sustainable desk object is the one you do not replace.",
    sections: [
      {
        heading: "Repair before replace",
        list: [
          "Spare clips, feet and lamp joints are stocked for every piece we have shipped.",
          "Send a photo and we will post the part, usually without a charge.",
          "Out-of-warranty repairs are done at cost in the Makati workshop.",
        ],
      },
      {
        heading: "Packaging",
        paragraphs: [
          "Boxes are recycled board, tape is paper, and the only plastic in a parcel is the small bag around lamp hardware — which we are phasing out this year.",
        ],
      },
    ],
  },
  careers: {
    eyebrow: "Studio",
    title: "Careers",
    intro: "We hire slowly and rarely, but we always read a good letter.",
    sections: [
      {
        heading: "Open roles",
        paragraphs: [
          "There are no open roles this quarter. When there are, they are listed here first, then on our Instagram.",
        ],
      },
      {
        heading: "Write anyway",
        paragraphs: [
          "If you machine, finish, photograph or write about objects well, send a short note and three examples to hello@monodesk.ph. We keep letters on file for a year.",
        ],
      },
    ],
  },
};
