import type { DrawingName } from "../src/art/draw";

/* Sample catalogue. Every name, price and description here is made up for the demo. */

export const BRANDS = [
  { slug: "ghar-and-grain", name: "Ghar & Grain", isOwn: true },
  { slug: "kaath-studio", name: "Kaath Studio", isOwn: false },
  { slug: "loom-and-leg", name: "Loom & Leg", isOwn: false },
  { slug: "mistri-works", name: "Mistri Works", isOwn: false },
  { slug: "plainfold", name: "Plainfold", isOwn: false },
];

type Tone = { name: string; hex: string; family: string };

export const FABRICS = {
  moss: { name: "Moss Green", hex: "#6f7f52", family: "Green" },
  teal: { name: "Lake Teal", hex: "#2f6f73", family: "Blue" },
  indigo: { name: "Indigo", hex: "#3d4d7a", family: "Blue" },
  mustard: { name: "Mustard", hex: "#d09a35", family: "Yellow" },
  brick: { name: "Brick", hex: "#b2583f", family: "Red" },
  oat: { name: "Oat", hex: "#d8cbb3", family: "Beige" },
  stone: { name: "Stone Grey", hex: "#8f9391", family: "Grey" },
  plum: { name: "Plum", hex: "#74455c", family: "Purple" },
  tan: { name: "Saddle Tan", hex: "#a8673c", family: "Brown" },
  ink: { name: "Ink Black", hex: "#33363b", family: "Black" },
} satisfies Record<string, Tone>;

export const FINISHES = {
  walnut: { name: "Walnut", hex: "#7a4a2f", family: "Brown" },
  teak: { name: "Teak", hex: "#ad7142", family: "Brown" },
  oak: { name: "Honey Oak", hex: "#cfa36e", family: "Beige" },
  wenge: { name: "Wenge", hex: "#46322a", family: "Black" },
  white: { name: "Frost White", hex: "#ece9e2", family: "White" },
  brass: { name: "Brass", hex: "#c9a14e", family: "Yellow" },
  black: { name: "Matt Black", hex: "#34373b", family: "Black" },
} satisfies Record<string, Tone>;

export type FabricKey = keyof typeof FABRICS;
export type FinishKey = keyof typeof FINISHES;

export type CategoryDef = {
  slug: string;
  name: string;
  singular: string;
  blurb: string;
  care?: string;
  filters: string[];
  tile?: string;
  children?: CategoryDef[];
};

const WOOD_CARE = "Dust with a dry, soft cloth. Wipe spills straight away. Keep out of direct sun and away from damp walls, and use coasters under hot or wet things.";
const FABRIC_CARE = "Vacuum weekly with a soft brush. Blot spills with a dry cloth, never rub. Wash covers that come off in cold water on a gentle cycle, and dry them in the shade. Keep out of strong sun to stop fading.";
export const LEATHERETTE_CARE = "Wipe with a damp, soft cloth, then dry it straight away. Do not use polish, spirit or bleach. Keep away from strong sun and heaters, which make the surface crack.";
const METAL_CARE = "Unplug before cleaning. Wipe with a dry, soft cloth. Do not use polish or water on the metal.";

export const CATEGORIES: CategoryDef[] = [
  {
    slug: "living-room", name: "Living Room", singular: "Living room", blurb: "Seating, tables and storage for the room everyone uses.", filters: ["material", "colour"],
    children: [
      { slug: "sofas", name: "Sofas", singular: "Sofa", blurb: "Two seaters for small flats, three seaters for most rooms, L-shapes for big families.", care: FABRIC_CARE, filters: ["seats", "upholstery", "colour", "material"], tile: "sofa/plain?c=6f7f52&w=7a4a2f&n=3" },
      { slug: "recliners", name: "Recliners", singular: "Recliner", blurb: "Manual and motorised recliners with padded footrests.", care: FABRIC_CARE, filters: ["seats", "mechanism", "upholstery", "colour"], tile: "sofa/plain?c=a8673c&w=46322a&n=1&m=r" },
      { slug: "lounge-chairs", name: "Lounge Chairs", singular: "Lounge chair", blurb: "One good chair for reading, tea and phone calls.", care: FABRIC_CARE, filters: ["upholstery", "colour", "material"], tile: "armchair/plain?c=d09a35&w=7a4a2f&m=wing" },
      { slug: "coffee-tables", name: "Coffee Tables", singular: "Coffee table", blurb: "Round, rectangular and nesting tables.", care: WOOD_CARE, filters: ["material", "finish"], tile: "coffee-table/plain?c=ad7142&w=7a4a2f&m=round" },
      { slug: "tv-units", name: "TV Units", singular: "TV unit", blurb: "Low units with space for set-top boxes and cables.", care: WOOD_CARE, filters: ["tv-size", "material", "finish", "drawers"], tile: "cabinet/plain?c=cfa36e&w=ad7142&m=d-o2-d.t&x=600&y=150" },
      { slug: "shoe-racks", name: "Shoe Racks", singular: "Shoe rack", blurb: "Closed cabinets and open racks for 9 to 36 pairs.", care: WOOD_CARE, filters: ["capacity", "storage", "doors", "material", "finish"], tile: "cabinet/plain?c=ece9e2&w=ad7142&m=l-l-l&x=460&y=320" },
      { slug: "bookshelves", name: "Bookshelves", singular: "Bookshelf", blurb: "Open shelves for books, plants and everything else.", care: WOOD_CARE, filters: ["shelves", "material", "finish"], tile: "cabinet/plain?c=7a4a2f&w=7a4a2f&m=o5-o5&x=360&y=490" },
    ],
  },
  {
    slug: "bedroom", name: "Bedroom", singular: "Bedroom", blurb: "Beds, wardrobes and drawers that keep the room calm.", filters: ["material", "colour"],
    children: [
      { slug: "beds", name: "Beds", singular: "Bed", blurb: "Single, queen and king beds, with or without storage.", care: WOOD_CARE, filters: ["bed-size", "storage", "material", "colour"], tile: "bed/plain?c=2f6f73&w=7a4a2f&n=2&m=uh" },
      { slug: "wardrobes", name: "Wardrobes", singular: "Wardrobe", blurb: "Two, three and four door wardrobes with hanging space.", care: WOOD_CARE, filters: ["doors", "drawers", "material", "finish"], tile: "cabinet/plain?c=cfa36e&w=ad7142&m=d-d-d.p&x=430&y=500" },
      { slug: "bedside-tables", name: "Bedside Tables", singular: "Bedside table", blurb: "Small tables for a lamp, a book and a glass of water.", care: WOOD_CARE, filters: ["drawers", "material", "finish"], tile: "cabinet/plain?c=ad7142&w=7a4a2f&m=r2&x=260&y=250" },
      { slug: "chest-of-drawers", name: "Chest of Drawers", singular: "Chest of drawers", blurb: "Deep drawers on smooth metal runners.", care: WOOD_CARE, filters: ["drawers", "material", "finish"], tile: "cabinet/plain?c=ece9e2&w=cfa36e&m=r4-r4&x=440&y=360" },
    ],
  },
  {
    slug: "dining-kitchen", name: "Dining & Kitchen", singular: "Dining", blurb: "Tables that fit your room and your guests.", filters: ["material", "finish"],
    children: [
      { slug: "dining-sets", name: "Dining Sets", singular: "Dining set", blurb: "Table and chairs together, for two to eight people.", care: WOOD_CARE, filters: ["seats", "material", "finish"], tile: "dining/plain?c=b2583f&w=7a4a2f&n=4&m=rect" },
      { slug: "sideboards", name: "Sideboards", singular: "Sideboard", blurb: "Crockery storage with doors, drawers and glass.", care: WOOD_CARE, filters: ["doors", "drawers", "material", "finish"], tile: "cabinet/plain?c=d9b985&w=7a4a2f&m=c-r3-c&x=560&y=280" },
    ],
  },
  {
    slug: "study", name: "Study", singular: "Study", blurb: "Desks and chairs for work, school and exams.", filters: ["material", "colour"],
    children: [
      { slug: "study-tables", name: "Study Tables", singular: "Study table", blurb: "Compact desks, some with drawers or shelves.", care: WOOD_CARE, filters: ["storage", "material", "finish"], tile: "desk/plain?c=ece9e2&w=ad7142&m=rs" },
      { slug: "study-chairs", name: "Study Chairs", singular: "Study chair", blurb: "Height-adjustable chairs with proper back support.", care: FABRIC_CARE, filters: ["upholstery", "colour"], tile: "office-chair/plain?c=2f6f73&w=55595f&m=h" },
    ],
  },
  {
    slug: "lighting-decor", name: "Lighting & Decor", singular: "Decor", blurb: "Lamps and mirrors that finish a room.", filters: ["material", "colour"],
    children: [
      { slug: "floor-lamps", name: "Floor Lamps", singular: "Floor lamp", blurb: "Soft light for corners and reading chairs.", care: METAL_CARE, filters: ["material", "colour"], tile: "floor-lamp/plain?c=f0dcae&w=7a4a2f&m=tripod" },
      { slug: "table-lamps", name: "Table Lamps", singular: "Table lamp", blurb: "Small lamps for bedside and study tables.", care: METAL_CARE, filters: ["material", "colour"], tile: "table-lamp/plain?c=f0dcae&w=2f6f73" },
      { slug: "mirrors", name: "Mirrors", singular: "Mirror", blurb: "Wall mirrors in wood and metal frames.", care: "Wipe the glass with a dry microfibre cloth. Spray cleaner on the cloth, never on the mirror.", filters: ["shape", "material", "finish"], tile: "mirror/plain?w=c9a14e&m=arch" },
    ],
  },
];

export const ATTRIBUTES: { key: string; label: string; kind?: "choice" | "number"; unit?: string; highlight?: boolean }[] = [
  { key: "seats", label: "Seating capacity", highlight: true },
  { key: "bed-size", label: "Bed size", highlight: true },
  { key: "capacity", label: "Shoe capacity", highlight: true },
  { key: "tv-size", label: "Fits TV up to", highlight: true },
  { key: "shelves", label: "Number of shelves", highlight: true },
  { key: "mechanism", label: "Mechanism", highlight: true },
  { key: "shape", label: "Shape", highlight: true },
  { key: "storage", label: "Storage", highlight: true },
  { key: "doors", label: "Number of doors" },
  { key: "drawers", label: "Number of drawers" },
  { key: "material", label: "Main material", highlight: true },
  { key: "upholstery", label: "Upholstery", highlight: true },
  { key: "finish", label: "Finish", highlight: true },
  { key: "fabric-colour", label: "Fabric colour", highlight: true },
  { key: "colour", label: "Colour" },
  { key: "width", label: "Width", kind: "number", unit: "cm", highlight: true },
  { key: "depth", label: "Depth", kind: "number", unit: "cm", highlight: true },
  { key: "height", label: "Height", kind: "number", unit: "cm", highlight: true },
  { key: "weight", label: "Weight", kind: "number", unit: "kg" },
  { key: "warranty", label: "Warranty" },
  { key: "assembly", label: "Assembly" },
  { key: "origin", label: "Country of origin" },
];

type Size = {
  /** Shown in the product name, such as "3 Seater". Leave empty for one-size designs. */
  label: string;
  value?: string;
  price: number;
  mrp: number;
  dims: [w: number, d: number, h: number];
  kg: number;
  n?: number;
  x?: number;
  y?: number;
  m?: string;
  attrs?: Record<string, string>;
};

export type ModelDef = {
  name: string;
  brand: string;
  category: string;
  noun: string;
  art: DrawingName;
  m?: string;
  /** Which attribute the sizes change. */
  sizeKey?: string;
  sizes: Size[];
  /** Either fabric colours or wood finishes are the shopper's colour choice. */
  fabrics?: FabricKey[];
  finishes?: FinishKey[];
  /** Fixed wood behind fabric choices, or a fixed fabric behind wood choices. */
  frame?: FinishKey;
  cover?: FabricKey;
  attrs: Record<string, string>;
  text: string;
  points: string[];
  badge?: string;
  packDays?: number;
};

const solid = "Solid wood";
const eng = "Engineered wood";

export const MODELS: ModelDef[] = [
  /* Sofas */
  { name: "Mira", brand: "ghar-and-grain", category: "sofas", noun: "Fabric Sofa", art: "sofa", sizeKey: "seats", fabrics: ["moss", "mustard", "teal", "oat"], frame: "walnut", badge: "Bestseller",
    sizes: [{ label: "3 Seater", price: 34999, mrp: 54999, dims: [208, 88, 84], kg: 58, n: 3 }, { label: "2 Seater", price: 26999, mrp: 41999, dims: [156, 88, 84], kg: 44, n: 2 }],
    attrs: { material: solid, upholstery: "Fabric" }, text: "Mira is a deep, soft sofa on a solid wood frame. The seat is 44 cm high, so it is easy to get up from, and the arms are wide enough for a cup of tea.", points: ["Removable seat and back covers", "High-density foam that keeps its shape", "Fits through a 75 cm door"] },
  { name: "Tara", brand: "loom-and-leg", category: "sofas", noun: "L-Shaped Sofa", art: "sofa", m: "l", sizeKey: "seats", fabrics: ["stone", "indigo", "oat"], frame: "wenge",
    sizes: [{ label: "5 Seater", price: 58999, mrp: 94999, dims: [272, 168, 86], kg: 96, n: 4 }], attrs: { material: eng, upholstery: "Fabric" }, text: "Tara gives a big family one place to sit. The long side is on the right when you face it, and the two parts clip together so they do not slide apart.", points: ["Two parts for easy delivery", "Hidden clips hold the parts together", "Three loose cushions included"], packDays: 3 },
  { name: "Osho", brand: "kaath-studio", category: "sofas", noun: "Wooden Sofa", art: "sofa", m: "w", sizeKey: "seats", fabrics: ["brick", "teal", "oat"], frame: "teak",
    sizes: [{ label: "3 Seater", price: 28999, mrp: 42999, dims: [186, 76, 82], kg: 46, n: 3 }, { label: "2 Seater", price: 21999, mrp: 32999, dims: [132, 76, 82], kg: 35, n: 2 }], attrs: { material: solid, upholstery: "Fabric" }, text: "A light wooden frame with loose cushions. Osho suits small rooms and warm cities, because air moves around the seat.", points: ["Cushion covers zip off for washing", "Solid sheesham frame", "Easy to sweep under"] },
  { name: "Rana", brand: "ghar-and-grain", category: "sofas", noun: "Leatherette Sofa", art: "sofa", m: "t", sizeKey: "seats", fabrics: ["tan", "ink"], frame: "wenge",
    sizes: [{ label: "3 Seater", price: 41999, mrp: 69999, dims: [214, 92, 82], kg: 64, n: 3 }], attrs: { material: solid, upholstery: "Leatherette" }, text: "Buttoned leatherette with a low back. Rana wipes clean in seconds, which helps with children and pets.", points: ["Wipes clean with a damp cloth", "Stitched, not glued, seams", "Rubber feet protect the floor"] },
  { name: "Nidra", brand: "plainfold", category: "sofas", noun: "Sofa Bed", art: "sofa", m: "b", sizeKey: "seats", fabrics: ["indigo", "moss", "stone"], frame: "walnut", badge: "New",
    sizes: [{ label: "3 Seater", price: 31999, mrp: 49999, dims: [198, 90, 86], kg: 62, n: 3 }], attrs: { material: eng, upholstery: "Fabric", storage: "With storage" }, text: "A sofa by day and a double bed at night. Pull the strap, and the seat slides out in one move.", points: ["Opens to a 122 x 183 cm bed", "Blanket storage under the seat", "Takes 250 kg when open"] },
  /* Recliners */
  { name: "Aram", brand: "ghar-and-grain", category: "recliners", noun: "Recliner", art: "sofa", m: "r", sizeKey: "seats", fabrics: ["tan", "ink", "stone"], frame: "wenge", badge: "Bestseller",
    sizes: [{ label: "1 Seater", price: 22999, mrp: 36999, dims: [94, 92, 102], kg: 42, n: 1 }, { label: "2 Seater", price: 39999, mrp: 62999, dims: [152, 92, 102], kg: 71, n: 2 }], attrs: { material: eng, upholstery: "Leatherette", mechanism: "Manual" }, text: "Pull the side lever and lean back. Aram stops at three angles: upright, TV and nap.", points: ["Three positions", "Needs 20 cm of space behind", "Steel mechanism"] },
  { name: "Vega", brand: "loom-and-leg", category: "recliners", noun: "Motorised Recliner", art: "sofa", m: "r", sizeKey: "seats", fabrics: ["teal", "plum"], frame: "wenge",
    sizes: [{ label: "1 Seater", price: 34999, mrp: 52999, dims: [96, 94, 104], kg: 48, n: 1 }, { label: "3 Seater", price: 72999, mrp: 114999, dims: [212, 94, 104], kg: 104, n: 3 }], attrs: { material: eng, upholstery: "Fabric", mechanism: "Motorised" }, text: "Two buttons move the back and footrest smoothly to any angle. A USB socket on the side charges your phone.", points: ["Stops at any angle", "USB charging socket", "Runs on a normal 5 amp plug"], packDays: 2 },
  /* Lounge chairs */
  { name: "Noor", brand: "loom-and-leg", category: "lounge-chairs", noun: "Wing Chair", art: "armchair", m: "wing", fabrics: ["mustard", "teal", "brick"], frame: "walnut", badge: "Bestseller",
    sizes: [{ label: "", price: 14999, mrp: 23999, dims: [76, 80, 108], kg: 21 }], attrs: { material: solid, upholstery: "Fabric" }, text: "A high back and soft wings that keep the draught off. Noor is the chair people fight over in winter.", points: ["Supports the head and neck", "Solid wood legs", "Loose back cushion"] },
  { name: "Baka", brand: "kaath-studio", category: "lounge-chairs", noun: "Wooden Armchair", art: "armchair", m: "wood", fabrics: ["oat", "moss", "brick"], frame: "teak",
    sizes: [{ label: "", price: 9999, mrp: 15999, dims: [66, 74, 82], kg: 13 }], attrs: { material: solid, upholstery: "Fabric" }, text: "A simple teak-finish frame with two thick cushions. Light enough to carry to the balcony.", points: ["Weighs only 13 kg", "Covers zip off", "Curved armrests"] },
  { name: "Gola", brand: "plainfold", category: "lounge-chairs", noun: "Tub Chair", art: "armchair", m: "round", fabrics: ["plum", "oat", "indigo"], frame: "walnut",
    sizes: [{ label: "", price: 12499, mrp: 18999, dims: [78, 74, 76], kg: 18 }], attrs: { material: eng, upholstery: "Velvet" }, text: "A round velvet chair that looks good from every side, so it does not need a wall behind it.", points: ["Finished on all sides", "Soft velvet cover", "Fits small corners"] },
  /* Coffee tables */
  { name: "Chakra", brand: "kaath-studio", category: "coffee-tables", noun: "Round Coffee Table", art: "coffee-table", m: "round", finishes: ["teak", "walnut"], badge: "Bestseller",
    sizes: [{ label: "", price: 11999, mrp: 18999, dims: [90, 90, 42], kg: 24 }], attrs: { material: solid, shape: "Round" }, text: "No corners for children to run into. The top is a single thick round of solid wood on a wide base.", points: ["Smooth rounded edge", "Heavy base does not tip", "Water-resistant polish"] },
  { name: "Patti", brand: "ghar-and-grain", category: "coffee-tables", noun: "Coffee Table", art: "coffee-table", m: "rect", finishes: ["walnut", "oak", "wenge"],
    sizes: [{ label: "", price: 7999, mrp: 12999, dims: [110, 55, 42], kg: 17 }], attrs: { material: eng, shape: "Rectangle", storage: "Open" }, text: "A plain, useful table with a shelf below for remotes and newspapers.", points: ["Lower shelf holds 10 kg", "Slim enough for narrow rooms", "Scratch-resistant top"] },
  { name: "Jodi", brand: "plainfold", category: "coffee-tables", noun: "Nesting Tables, Set of 2", art: "coffee-table", m: "nest", finishes: ["oak", "teak"], badge: "New",
    sizes: [{ label: "", price: 8999, mrp: 13999, dims: [96, 60, 44], kg: 16 }], attrs: { material: eng, shape: "Round" }, text: "Two round tables that slide together. Keep them as one, or pull the small one out for guests.", points: ["Small table tucks underneath", "Metal legs with rubber feet", "Each table lifts easily"] },
  /* TV units */
  { name: "Drishti", brand: "ghar-and-grain", category: "tv-units", noun: "TV Unit", art: "cabinet", m: "d-o2-d.t", sizeKey: "tv-size", finishes: ["walnut", "oak", "white"], badge: "Bestseller",
    sizes: [{ label: "55 Inch", value: "55 inch", price: 13999, mrp: 22999, dims: [160, 40, 48], kg: 38, x: 560, y: 150 }, { label: "65 Inch", value: "65 inch", price: 16999, mrp: 26999, dims: [180, 40, 48], kg: 43, x: 620, y: 150 }], attrs: { material: eng, doors: "2", drawers: "0", storage: "Open and closed" }, text: "Two closed cupboards for the mess and an open middle for the set-top box. Holes at the back keep the cables tidy.", points: ["Cable holes in every section", "Soft-close doors", "Top holds 60 kg"] },
  { name: "Khidki", brand: "kaath-studio", category: "tv-units", noun: "Cane TV Unit", art: "cabinet", m: "c-r2-c.t", sizeKey: "tv-size", finishes: ["teak"],
    sizes: [{ label: "65 Inch", value: "65 inch", price: 24999, mrp: 36999, dims: [180, 42, 52], kg: 49, x: 600, y: 160 }], attrs: { material: solid, doors: "2", drawers: "2", storage: "Closed" }, text: "Hand-woven cane doors let the remote signal through and the heat out.", points: ["Remotes work with doors closed", "Hand-woven cane", "Two drawers for discs and cables"], packDays: 3 },
  /* Shoe racks */
  { name: "Padma", brand: "ghar-and-grain", category: "shoe-racks", noun: "Shoe Cabinet", art: "cabinet", m: "l-l-l", sizeKey: "capacity", finishes: ["white", "walnut", "oak"], badge: "Bestseller",
    sizes: [{ label: "24 Pair", value: "24 pairs", price: 11499, mrp: 17999, dims: [120, 36, 92], kg: 41, x: 470, y: 330, m: "l-l-l", attrs: { doors: "3" } }, { label: "16 Pair", value: "16 pairs", price: 7999, mrp: 12499, dims: [80, 36, 92], kg: 29, x: 340, y: 330, m: "l-l", attrs: { doors: "2" } }], attrs: { material: eng, drawers: "0", storage: "Closed" }, text: "Slatted doors let air in, so shoes dry and do not smell. Shelves move up for boots.", points: ["Air moves through the doors", "Shelves adjust to 3 heights", "Fits shoes up to size 11"] },
  { name: "Dehleez", brand: "mistri-works", category: "shoe-racks", noun: "Shoe Rack with Seat", art: "cabinet", m: "o3-d-o3.sb", sizeKey: "capacity", finishes: ["teak", "walnut"], badge: "New",
    sizes: [{ label: "18 Pair", value: "18 pairs", price: 9499, mrp: 14999, dims: [110, 38, 50], kg: 30, x: 500, y: 210 }], attrs: { material: eng, doors: "1", drawers: "0", storage: "Open and closed" }, text: "Sit down to tie your laces. The padded seat takes 120 kg and the cupboard hides the untidy pairs.", points: ["Padded seat holds 120 kg", "Open and closed sections", "Wipe-clean seat cover"] },
  { name: "Qadam", brand: "plainfold", category: "shoe-racks", noun: "Open Shoe Rack", art: "cabinet", m: "o4.s", sizeKey: "capacity", finishes: ["oak", "wenge"],
    sizes: [{ label: "12 Pair", value: "12 pairs", price: 3499, mrp: 5499, dims: [70, 30, 80], kg: 11, x: 330, y: 330 }, { label: "9 Pair", value: "9 pairs", price: 2799, mrp: 4299, dims: [70, 30, 62], kg: 9, x: 330, y: 260, m: "o3.s" }], attrs: { material: eng, doors: "0", drawers: "0", storage: "Open" }, text: "A small open rack for daily shoes. Put it behind the door and forget about it.", points: ["Only 30 cm deep", "No tools needed", "Raised feet for easy mopping"] },
  /* Bookshelves */
  { name: "Kitab", brand: "ghar-and-grain", category: "bookshelves", noun: "Bookshelf", art: "cabinet", m: "o5-o5", sizeKey: "shelves", finishes: ["walnut", "oak", "white"], badge: "Bestseller",
    sizes: [{ label: "10 Shelf", value: "10", price: 12999, mrp: 19999, dims: [120, 30, 180], kg: 46, x: 400, y: 490, m: "o5-o5" }, { label: "5 Shelf", value: "5", price: 7499, mrp: 11999, dims: [62, 30, 180], kg: 27, x: 240, y: 490, m: "o5" }], attrs: { material: eng, storage: "Open" }, text: "Strong shelves that do not bend under heavy books. Each one holds 15 kg.", points: ["15 kg on each shelf", "Wall strap included", "Shelves 32 cm apart"] },
  { name: "Safha", brand: "mistri-works", category: "bookshelves", noun: "Bookshelf with Doors", art: "cabinet", m: "g-g", sizeKey: "shelves", finishes: ["teak", "wenge"],
    sizes: [{ label: "4 Shelf", value: "4", price: 18999, mrp: 28999, dims: [90, 36, 150], kg: 48, x: 360, y: 450 }], attrs: { material: solid, storage: "Closed", doors: "2" }, text: "Glass doors keep dust and damp off your books, while you can still see them.", points: ["Toughened glass doors", "Magnetic catch", "Solid wood frame"], packDays: 2 },
  /* Beds */
  { name: "Sukoon", brand: "ghar-and-grain", category: "beds", noun: "Upholstered Bed with Storage", art: "bed", m: "uh", sizeKey: "bed-size", fabrics: ["teal", "oat", "brick"], frame: "walnut", badge: "Bestseller",
    sizes: [{ label: "Queen Size", value: "Queen", price: 38999, mrp: 62999, dims: [162, 212, 110], kg: 92, n: 2 }, { label: "King Size", value: "King", price: 44999, mrp: 71999, dims: [192, 212, 110], kg: 104, n: 3 }], attrs: { material: eng, upholstery: "Fabric", storage: "With storage" }, text: "A padded headboard to lean on, and a base that lifts on gas struts to hide suitcases and quilts.", points: ["Lifts with one hand", "Holds two large suitcases", "Fits standard Indian mattresses"], packDays: 3 },
  { name: "Neem", brand: "kaath-studio", category: "beds", noun: "Solid Wood Bed", art: "bed", m: "s", sizeKey: "bed-size", finishes: ["teak", "walnut"], cover: "oat",
    sizes: [{ label: "Queen Size", value: "Queen", price: 27999, mrp: 42999, dims: [160, 208, 100], kg: 68, n: 2 }, { label: "King Size", value: "King", price: 32999, mrp: 49999, dims: [190, 208, 100], kg: 78, n: 3 }, { label: "Single Size", value: "Single", price: 16999, mrp: 25999, dims: [98, 208, 100], kg: 44, n: 1 }], attrs: { material: solid, storage: "Without storage" }, text: "A plain sheesham bed with a slatted headboard. It is bolted, not glued, so it can move house with you.", points: ["Does not creak", "Bolted joints", "30 cm clear underneath"], packDays: 2 },
  { name: "Jaali", brand: "mistri-works", category: "beds", noun: "Cane Bed with Storage", art: "bed", m: "ch", sizeKey: "bed-size", finishes: ["walnut", "teak"], cover: "oat", badge: "New",
    sizes: [{ label: "Queen Size", value: "Queen", price: 42999, mrp: 64999, dims: [164, 214, 108], kg: 95, n: 2 }, { label: "King Size", value: "King", price: 48999, mrp: 74999, dims: [194, 214, 108], kg: 108, n: 3 }], attrs: { material: solid, storage: "With storage" }, text: "Woven cane keeps the headboard cool in summer. Two deep drawers slide out from the foot.", points: ["Cool to lean on", "Two deep drawers", "Hand-woven cane"], packDays: 4 },
  /* Wardrobes */
  { name: "Almira", brand: "ghar-and-grain", category: "wardrobes", noun: "Wardrobe", art: "cabinet", m: "d-d-d.p", sizeKey: "doors", finishes: ["oak", "walnut", "white"], badge: "Bestseller",
    sizes: [{ label: "3 Door", value: "3", price: 26999, mrp: 42999, dims: [130, 55, 200], kg: 104, x: 430, y: 510, m: "d-d-d.p" }, { label: "2 Door", value: "2", price: 18999, mrp: 29999, dims: [88, 55, 200], kg: 74, x: 300, y: 510, m: "d-d.p" }, { label: "4 Door", value: "4", price: 34999, mrp: 54999, dims: [172, 55, 200], kg: 134, x: 560, y: 510, m: "d-d-d-d.p" }], attrs: { material: eng, drawers: "2", storage: "Closed" }, text: "Hanging space on one side, shelves on the other, and two inside drawers with a lock.", points: ["Locking inner drawers", "Hanging rail for long clothes", "We fix it to the wall for safety"], packDays: 3 },
  { name: "Parda", brand: "mistri-works", category: "wardrobes", noun: "Cane Door Wardrobe", art: "cabinet", m: "c-c-c.p", sizeKey: "doors", finishes: ["teak"],
    sizes: [{ label: "3 Door", value: "3", price: 46999, mrp: 69999, dims: [132, 56, 200], kg: 112, x: 430, y: 510 }], attrs: { material: solid, drawers: "2", storage: "Closed" }, text: "Cane doors let clothes breathe through the monsoon.", points: ["Air moves through the doors", "Solid wood frame", "Two drawers inside"], packDays: 5 },
  /* Bedside tables */
  { name: "Diya", brand: "ghar-and-grain", category: "bedside-tables", noun: "Bedside Table", art: "cabinet", m: "r2", finishes: ["walnut", "teak", "white"],
    sizes: [{ label: "", price: 4499, mrp: 6999, dims: [45, 38, 50], kg: 13, x: 270, y: 270 }], attrs: { material: eng, drawers: "2", storage: "Closed" }, text: "Two drawers and a top that is big enough for a lamp, a phone and a glass of water.", points: ["Full-length drawers", "Same height as most beds", "Delivered assembled"], badge: "Bestseller" },
  { name: "Tikki", brand: "plainfold", category: "bedside-tables", noun: "Open Bedside Table", art: "cabinet", m: "o2", finishes: ["oak", "wenge"],
    sizes: [{ label: "", price: 2999, mrp: 4499, dims: [40, 35, 48], kg: 8, x: 250, y: 260 }], attrs: { material: eng, drawers: "0", storage: "Open" }, text: "Two open shelves for people who read three books at once.", points: ["Reach things without a drawer", "Only 40 cm wide", "Light to move"] },
  /* Chest of drawers */
  { name: "Tijori", brand: "ghar-and-grain", category: "chest-of-drawers", noun: "Chest of Drawers", art: "cabinet", m: "r4-r4", sizeKey: "drawers", finishes: ["white", "walnut"],
    sizes: [{ label: "8 Drawer", value: "8", price: 19999, mrp: 31999, dims: [120, 42, 95], kg: 58, x: 470, y: 370, m: "r4-r4" }, { label: "4 Drawer", value: "4", price: 12499, mrp: 19999, dims: [70, 42, 95], kg: 36, x: 310, y: 370, m: "r4" }], attrs: { material: eng, storage: "Closed" }, text: "Deep drawers on metal runners that open all the way, so nothing gets lost at the back.", points: ["Drawers open fully", "10 kg in each drawer", "Wall strap included"], badge: "Bestseller", packDays: 2 },
  { name: "Peti", brand: "kaath-studio", category: "chest-of-drawers", noun: "Solid Wood Chest of Drawers", art: "cabinet", m: "r3-r3", sizeKey: "drawers", finishes: ["teak", "wenge"],
    sizes: [{ label: "6 Drawer", value: "6", price: 27999, mrp: 41999, dims: [110, 45, 82], kg: 61, x: 460, y: 320 }], attrs: { material: solid, storage: "Closed" }, text: "Made the old way in solid sheesham, with joints instead of screws at the corners.", points: ["Jointed corners", "Brass-finish handles", "Will outlast the house"], packDays: 3 },
  /* Dining */
  { name: "Thali", brand: "ghar-and-grain", category: "dining-sets", noun: "Dining Set", art: "dining", m: "rect", sizeKey: "seats", finishes: ["walnut", "teak"], cover: "oat", badge: "Bestseller",
    sizes: [{ label: "6 Seater", price: 36999, mrp: 58999, dims: [150, 90, 76], kg: 88, n: 6 }, { label: "4 Seater", price: 24999, mrp: 39999, dims: [120, 75, 76], kg: 61, n: 4 }], attrs: { material: solid, shape: "Rectangle" }, text: "A solid wood table with padded chairs. The top is sealed against haldi and hot dishes.", points: ["Turmeric-resistant polish", "Padded chair seats", "Chairs slide fully under"], packDays: 2 },
  { name: "Gol", brand: "kaath-studio", category: "dining-sets", noun: "Round Dining Set", art: "dining", m: "round", sizeKey: "seats", finishes: ["teak", "oak"], cover: "teal",
    sizes: [{ label: "4 Seater", price: 27999, mrp: 41999, dims: [106, 106, 76], kg: 64, n: 4 }, { label: "2 Seater", price: 17999, mrp: 27999, dims: [80, 80, 76], kg: 40, n: 2 }], attrs: { material: solid, shape: "Round" }, text: "A round table where everyone can reach the food. One centre leg means no knocked knees.", points: ["One centre leg", "Good for square rooms", "Fabric chair seats"] },
  { name: "Baithak", brand: "mistri-works", category: "dining-sets", noun: "Dining Set with Bench", art: "dining", m: "rectb", sizeKey: "seats", finishes: ["walnut", "wenge"], cover: "brick", badge: "New",
    sizes: [{ label: "6 Seater", price: 32999, mrp: 49999, dims: [150, 85, 76], kg: 79, n: 6 }, { label: "8 Seater", price: 44999, mrp: 68999, dims: [190, 95, 76], kg: 106, n: 8 }], attrs: { material: solid, shape: "Rectangle" }, text: "Chairs on one side, a bench on the other. The bench fits three children or two adults, and hides under the table.", points: ["Bench tucks underneath", "Seats extra guests", "Solid sheesham"], packDays: 3 },
  /* Sideboards */
  { name: "Rasoi", brand: "ghar-and-grain", category: "sideboards", noun: "Sideboard", art: "cabinet", m: "d-r3-d", finishes: ["walnut", "white"],
    sizes: [{ label: "", price: 17999, mrp: 27999, dims: [140, 40, 82], kg: 54, x: 540, y: 300 }], attrs: { material: eng, doors: "2", drawers: "3", storage: "Closed" }, text: "Plates behind the doors, cutlery in the drawers, and a long top for serving.", points: ["Shelves adjust", "Cutlery tray in top drawer", "Heat-resistant top"] },
  { name: "Jharokha", brand: "mistri-works", category: "sideboards", noun: "Cane Sideboard", art: "cabinet", m: "c-r3-c", finishes: ["teak", "walnut"], badge: "New",
    sizes: [{ label: "", price: 29999, mrp: 44999, dims: [150, 42, 84], kg: 60, x: 560, y: 300 }], attrs: { material: solid, doors: "2", drawers: "3", storage: "Closed" }, text: "Solid wood with hand-woven cane doors. It works just as well in the hall or the bedroom.", points: ["Hand-woven cane", "Three wide drawers", "Finished back panel"], packDays: 3 },
  /* Study */
  { name: "Medha", brand: "ghar-and-grain", category: "study-tables", noun: "Study Table", art: "desk", m: "rs", finishes: ["oak", "walnut", "white"], badge: "Bestseller",
    sizes: [{ label: "", price: 8499, mrp: 13499, dims: [110, 55, 120], kg: 32 }], attrs: { material: eng, drawers: "2", storage: "With storage" }, text: "Shelf on top for books, drawers below for pens. There is room for a laptop and a notebook side by side.", points: ["Cable hole at the back", "Two drawers", "Shelf holds 12 kg"] },
  { name: "Tez", brand: "plainfold", category: "study-tables", noun: "Folding Study Table", art: "desk", m: "f", finishes: ["oak", "teak"],
    sizes: [{ label: "", price: 4299, mrp: 6499, dims: [90, 50, 75], kg: 12 }], attrs: { material: eng, drawers: "0", storage: "Without storage" }, text: "Folds flat to 7 cm, so it can stand behind a cupboard when the exams are over.", points: ["Folds flat", "Locks open safely", "No assembly"] },
  { name: "Sthir", brand: "loom-and-leg", category: "study-chairs", noun: "Study Chair", art: "office-chair", m: "hn", fabrics: ["teal", "ink", "brick"], badge: "Bestseller",
    sizes: [{ label: "", price: 7999, mrp: 12999, dims: [62, 62, 118], kg: 14 }], attrs: { material: "Metal", upholstery: "Mesh" }, text: "A mesh back that stays cool, a headrest, and support for the lower back.", points: ["Mesh back stays cool", "Seat height 45 to 55 cm", "Takes 120 kg"] },
  { name: "Halka", brand: "plainfold", category: "study-chairs", noun: "Low Back Study Chair", art: "office-chair", fabrics: ["mustard", "stone", "moss"],
    sizes: [{ label: "", price: 4999, mrp: 7999, dims: [58, 56, 94], kg: 10 }], attrs: { material: "Metal", upholstery: "Fabric" }, text: "A simple swivel chair for homework and short calls.", points: ["Soft wheels for tile floors", "Turns all the way round", "Takes 100 kg"] },
  /* Lighting and decor */
  { name: "Chandni", brand: "loom-and-leg", category: "floor-lamps", noun: "Arc Floor Lamp", art: "floor-lamp", m: "arc", finishes: ["brass", "black"], cover: "oat", badge: "Bestseller",
    sizes: [{ label: "", price: 6999, mrp: 10999, dims: [90, 34, 185], kg: 9 }], attrs: { material: "Metal" }, text: "A long arm that brings light over the sofa, so you do not need a side table.", points: ["Foot switch on the cable", "Heavy base", "Takes a normal E27 bulb"] },
  { name: "Tipai", brand: "kaath-studio", category: "floor-lamps", noun: "Tripod Floor Lamp", art: "floor-lamp", m: "tripod", finishes: ["teak", "walnut"], cover: "oat",
    sizes: [{ label: "", price: 4999, mrp: 7999, dims: [52, 52, 150], kg: 6 }], attrs: { material: solid }, text: "Three wooden legs and a big cotton shade. The light is soft and warm.", points: ["Cotton shade", "Folds for storage", "Takes a normal E27 bulb"] },
  { name: "Jugnu", brand: "loom-and-leg", category: "table-lamps", noun: "Ceramic Table Lamp", art: "table-lamp", fabrics: ["teal", "brick", "mustard"],
    sizes: [{ label: "", price: 2499, mrp: 3999, dims: [30, 30, 48], kg: 2 }], attrs: { material: "Ceramic" }, text: "A glazed ceramic base with a cotton shade. Every glaze comes out slightly different.", points: ["Hand glazed", "Switch on the cable", "Bulb included"] },
  { name: "Aaina", brand: "mistri-works", category: "mirrors", noun: "Wall Mirror", art: "mirror", sizeKey: "shape", finishes: ["brass", "teak"],
    sizes: [{ label: "Arch", value: "Arch", price: 5999, mrp: 9499, dims: [60, 4, 90], kg: 9, m: "arch" }, { label: "Round", value: "Round", price: 4499, mrp: 6999, dims: [70, 4, 70], kg: 7, m: "round" }], attrs: { material: "Metal and glass" }, text: "Clear 5 mm glass in a slim frame. We bring the screws and hang it for you.", points: ["5 mm clear glass", "Hung by our team", "Moisture-proof back"] },
];

/* Short, neutral text. The website labels every one of these as a sample. */
export const SAMPLE_REVIEWS: { rating: number; title: string; body: string }[] = [
  { rating: 5, title: "Sample: happy with it", body: "Placeholder text for a five star review. Real reviews from your customers will appear here." },
  { rating: 4, title: "Sample: good quality", body: "Placeholder text for a four star review, to show how a longer comment about delivery and finish looks on the page." },
  { rating: 5, title: "Sample: easy delivery", body: "Placeholder text. The installation team and timing would be mentioned here." },
  { rating: 3, title: "Sample: average", body: "Placeholder text for a three star review, so you can see how mixed ratings change the bars." },
  { rating: 4, title: "Sample: would buy again", body: "Placeholder text for a short review." },
];
