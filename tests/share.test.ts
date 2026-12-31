import { expect, test } from "vitest";
import { shareCard } from "@/lib/share";

const picture = (src?: string | null) => (shareCard(src, "Oak bed").images as { url: string; alt: string }[])[0]!;

test("a shared link always has a photo with a full address", () => {
  expect(picture("/art/armchair/plain?c=d09a35&w=12343b&m=wing").url).toMatch(/^https:\/\/images\.unsplash\.com\/.*w=1200&h=630.*fm=jpg$/);
  expect(picture("/media/bed.webp")).toMatchObject({ url: expect.stringMatching(/^https?:\/\/.+\/media\/bed\.webp$/), alt: "Oak bed" });
});

test("a missing picture or a drawing gives the shop's own photo", () => {
  const own = picture();
  expect(own.url).toContain("https://images.unsplash.com/");
  expect(picture(null)).toEqual(own);
  expect(picture("/art/bed/size?m=x")).toEqual(own);
});
