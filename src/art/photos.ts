/*
 * Real photos for the sample products. The sample data keeps its "/art/…" picture addresses, and this list says
 * which free photo from Unsplash stands in for each. Pictures uploaded in the admin never come through here.
 * Licence: https://unsplash.com/license (free for shops too, no name needed).
 */

/** Colour → photo. A colour without its own photo gets the one with the closest colour. */
type Tones = Record<string, string>;

const WALNUT = "7a4a2f", TEAK = "ad7142", OAK = "cfa36e", WENGE = "46322a", WHITE = "ece9e2", BRASS = "c9a14e", BLACK = "34373b";
const MOSS = "6f7f52", TEAL = "2f6f73", INDIGO = "3d4d7a", MUSTARD = "d09a35", BRICK = "b2583f", OAT = "d8cbb3", STONE = "8f9391", PLUM = "74455c", TAN = "a8673c", INK = "33363b";

/** Drawing name, then the layout of the drawing ("m"). The first pattern that fits is used. */
const PRODUCTS: Record<string, [layout: RegExp, tones: Tones][]> = {
  sofa: [
    [/^l/, { [STONE]: "1605365070248-299a182a2ca6", [INDIGO]: "1550581190-9c1c48d21d6c", [OAT]: "1664711942326-2c3351e215e6" }],
    [/^w/, { [BRICK]: "1638962502979-05d81dcaa096", [TEAL]: "1605774337664-7a846e9cdf17", [OAT]: "1578500494198-246f612d3b3d" }],
    [/^t/, { [TAN]: "1549187774-b4e9b0445b41", [INK]: "1573866926487-a1865558a9cf" }],
    [/^b/, { [INDIGO]: "1484101403633-562f891dc89a", [MOSS]: "1604061986761-d9d0cc41b0d1", [STONE]: "1698936061086-2bf99c7b9fc5" }],
    [/^r/, { [TAN]: "1579656381229-15bdb188da49", [INK]: "1617364852223-75f57e78dc96", [STONE]: "1731955407229-1c7316d71e2e", [TEAL]: "1611967164521-abae8fba4668", [PLUM]: "1601366533287-5ee4c763ae4e" }],
    [/^/, { [TEAL]: "1555041469-a586c61ea9bc", [MOSS]: "1606744888344-493238951221", [MUSTARD]: "1675767528183-628d7e46ae59", [OAT]: "1693578616322-c8abe6c7393d" }],
  ],
  armchair: [
    [/^wood/, { [OAT]: "1714872245785-674ae3038d21", [MOSS]: "1763279934323-edb3735f6a6e", [BRICK]: "1723804685588-b8e95b2044f3" }],
    [/^round/, { [PLUM]: "1586158291800-2665f07bba79", [OAT]: "1757969704802-4d0050f038d7", [INDIGO]: "1759722667490-e5fd31b8dbd5" }],
    [/^/, { [MUSTARD]: "1631700679578-621a258507bb", [TEAL]: "1634712282287-14ed57b9cc89", [BRICK]: "1617582907226-c49e2d8200d9" }],
  ],
  "coffee-table": [
    [/^round/, { [TEAK]: "1581912492723-688317ba2162", [WALNUT]: "1619911013257-8f1fbc919fc9" }],
    [/^nest/, { [OAK]: "1758565811033-84d1365000c6", [TEAK]: "1534201569625-ed4662d8be97" }],
    [/^/, { [WALNUT]: "1777513538143-8525eb3943f6", [OAK]: "1581428982868-e410dd047a90", [WENGE]: "1647967527216-adea2f078e07" }],
  ],
  cabinet: [
    [/^c.*\.t/, { [TEAK]: "1767963758785-b9def36c13e3" }],
    [/\.t/, { [WALNUT]: "1778936317432-fead3b62c53b", [OAK]: "1631679893114-7957e44879db", [WHITE]: "1780042731953-15dd1b3b5f00" }],
    [/^l/, { [WHITE]: "1786886382297-b3d20435bc20", [WALNUT]: "1697998907021-196c2ebc0370" }],
    [/sb$/, { [WALNUT]: "1721134109187-4fd3bb51a773", [TEAK]: "1723468357164-2d0ea35a5c57" }],
    [/^o\d\.s/, { [OAK]: "1595593795628-5e32198b3ee4", [WENGE]: "1502238074616-a146498d5158" }],
    [/^o5/, { [WALNUT]: "1708161885729-63faff807840", [OAK]: "1594620302200-9a762244a156", [WHITE]: "1614620026694-f5f38182ab9f" }],
    [/^g/, { [TEAK]: "1580628881159-4eae247a6bf5", [WENGE]: "1626096338675-d4b5d8331a46" }],
    [/^c.*\.p/, { [TEAK]: "1706734463726-0ed0e7de3e4e" }],
    [/^d-d-d-d/, { [OAK]: "1784651859318-d9300849bf34", [WALNUT]: "1558997519-83ea9252edf8", [WHITE]: "1672137233327-37b0c1049e77" }],
    [/\.p/, { [OAK]: "1722349674028-a148f4364e43", [WALNUT]: "1558997519-83ea9252edf8", [WHITE]: "1672137233327-37b0c1049e77" }],
    [/^r2$/, { [WALNUT]: "1771287490579-afd6e8d3c09a", [TEAK]: "1652155205433-52179159a15e", [WHITE]: "1522771739844-6a9f6d5f14af" }],
    [/^o2$/, { [OAK]: "1758803275226-1bfc87aa6660", [WENGE]: "1649194271420-b2ff52418a62" }],
    [/^r4/, { [WHITE]: "1690310588492-fc8f92bff323", [WALNUT]: "1721742117113-81c88a5e4384" }],
    [/^r3/, { [TEAK]: "1612908317776-a3afde8232fa", [WENGE]: "1609799545166-347a5ba518cc" }],
    [/^c-r3-c/, { [TEAK]: "1767963758785-b9def36c13e3", [WALNUT]: "1718524767499-7fe3a6ab4f8c" }],
    [/^/, { [WALNUT]: "1721385675060-9982ec72385e", [WHITE]: "1628152371231-936cf45eb8f3" }],
  ],
  dining: [
    [/^round/, { [TEAK]: "1787755285035-3e6360fdcafc", [OAK]: "1663756915302-437cd36f4cfd" }],
    [/^rectb/, { [WALNUT]: "1597320775230-8b0d40daa792", [WENGE]: "1590938401285-eba3a552ece4" }],
    [/^/, { [WALNUT]: "1768076922368-ff1eca0b44d2", [TEAK]: "1758977404038-8aa1845d6635" }],
  ],
  bed: [
    [/^s/, { [TEAK]: "1688384452844-8364c3e2fc28", [WALNUT]: "1633944095397-878622ebc01c" }],
    [/^ch/, { [WALNUT]: "1757344454333-cc666252e596", [TEAK]: "1722409196415-d9ad14ee9ec1" }],
    [/^/, { [TEAL]: "1680503146476-abb8c752e1f4", [OAT]: "1560185128-e173042f79dd", [BRICK]: "1698517486200-e89403ea2738" }],
  ],
  desk: [
    [/^f/, { [OAK]: "1594125674956-61a9b49c8ecc", [TEAK]: "1681418659069-eef28d44aeab" }],
    [/^/, { [OAK]: "1596022326953-84f20bfebb77", [WALNUT]: "1604074131665-7a4b13870ab4", [WHITE]: "1568052289438-e65932adc96b" }],
  ],
  "office-chair": [
    [/^h/, { [TEAL]: "1518455027359-f3f8164ba6bd", [INK]: "1762983870490-63e5ba07105b", [BRICK]: "1612372606404-0ab33e7187ee" }],
    [/^/, { [MUSTARD]: "1776548759455-310ef8cd49ec", [STONE]: "1688578735352-9a6f2ac3b70a", [MOSS]: "1580480055273-228ff5388ef8" }],
  ],
  "floor-lamp": [
    [/^tripod/, { [TEAK]: "1759647020559-2f91a4290ae4", [WALNUT]: "1688918511009-0b3992e6b020" }],
    [/^/, { [BRASS]: "1642689703534-e41f29622078", [BLACK]: "1606425288528-4cebbfc69de7" }],
  ],
  "table-lamp": [[/^/, { [TEAL]: "1678111731954-edb244cd5880", [BRICK]: "1573676386604-78f8ed228e2b", [MUSTARD]: "1580130281320-0ef0754f2bf7" }]],
  mirror: [
    [/^arch/, { [BRASS]: "1784630165338-ad6198fdb279", [TEAK]: "1777026361271-1ba1b6327f0e" }],
    [/^/, { [BRASS]: "1618220252344-8ec99ec624b1", [TEAK]: "1784601680693-dcee08d57fbe" }],
  ],
};
/** In these drawings the wood or metal is the colour a shopper chooses, not the cover. */
const BY_WOOD = (name: string, layout: string) => ["dining", "floor-lamp", "table-lamp"].includes(name) || (name === "bed" && !layout.startsWith("u"));

const SCENES: Record<string, { id: string; alt: string; flip?: boolean }> = {
  hero: { id: "1675767528183-628d7e46ae59", alt: "A mustard sofa and a tall black lamp by a cream wall", flip: true },
  bedroom: { id: "1757344454333-cc666252e596", alt: "A bedroom with a wooden bed and a dark wardrobe" },
  dining: { id: "1787755285035-3e6360fdcafc", alt: "A round wooden dining table with chairs by a window" },
  study: { id: "1762983870490-63e5ba07105b", alt: "A wooden desk with a screen, a black chair and shelves" },
  storage: { id: "1767963758785-b9def36c13e3", alt: "A ribbed wooden cabinet with a lamp and a vase" },
};

const parts = (hex: string) => [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16));
const distance = (a: string, b: string) => parts(a).reduce((sum, v, i) => sum + (v - parts(b)[i]!) ** 2, 0);

export type SamplePhoto = { id: string; alt?: string; flip?: boolean; /** A closer look at the middle of the photo. */ near?: boolean };

/** The photo for a sample picture address, or null to keep the drawing (the one with measurements). */
export function samplePhoto(src: string): SamplePhoto | null {
  const [path = "", query = ""] = src.split("?");
  const [, art, name = "", view = ""] = path.split("/");
  if (art !== "art") return null;
  if (name === "scene") return SCENES[view] ?? null;
  if (view === "size" || !Object.hasOwn(PRODUCTS, name)) return null;
  const q = new URLSearchParams(query);
  const layout = q.get("m") ?? "";
  const tones = PRODUCTS[name]!.find(([pattern]) => pattern.test(layout))![1];
  const asked = q.get(BY_WOOD(name, layout) ? "w" : "c") ?? "";
  const wanted = /^[0-9a-f]{6}$/i.test(asked) ? asked.toLowerCase() : Object.keys(tones)[0]!;
  const tone = Object.keys(tones).reduce((best, next) => (distance(next, wanted) < distance(best, wanted) ? next : best));
  return { id: tones[tone]!, near: view === "detail" };
}

/** Unsplash cuts and shrinks the photo itself, so each screen loads only what it needs. */
export const photoUrl = (photo: SamplePhoto, width: number, height: number) =>
  `https://images.unsplash.com/photo-${photo.id}?auto=format&q=70&fit=crop&w=${width}&h=${height}${photo.near ? "&crop=focalpoint&fp-x=0.5&fp-y=0.6&fp-z=2" : ""}${photo.flip ? "&flip=h" : ""}`;

/** The pictures of a product page: the same photo is not shown twice. */
export function withoutTwins<T extends { url: string }>(pictures: T[]): T[] {
  const seen = new Set<string>();
  return pictures.filter(({ url }) => {
    const photo = samplePhoto(url);
    const key = photo ? `${photo.id}${photo.near}` : url;
    return !seen.has(key) && seen.add(key);
  });
}
