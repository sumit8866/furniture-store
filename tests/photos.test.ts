import { describe, expect, it } from "vitest";
import { drawings } from "@/art/draw";
import { photoUrl, samplePhoto, withoutTwins } from "@/art/photos";
import { useTestStore } from "./setup";

const store = useTestStore();

describe("free photos for the sample products", () => {
  it("has a photo for every sample product, category and scene", async () => {
    const urls = [...(await store.db.productImages.find()), ...(await store.db.categories.find({ imageUrl: { $ne: null } })).map((c) => ({ url: c.imageUrl! }))].map((i) => i.url).filter((url) => !/\/size\?/.test(url));
    expect(urls.length).toBeGreaterThan(400);
    expect(urls.filter((url) => !samplePhoto(url))).toEqual([]);
    for (const name of Object.keys(drawings)) expect(samplePhoto(`/art/${name}/plain`), name).not.toBeNull();
    for (const scene of ["hero", "bedroom", "dining", "study", "storage"]) expect(samplePhoto(`/art/scene/${scene}`)).not.toBeNull();
  });
  it("picks the photo by layout and colour, and the closest colour when there is none", () => {
    const mustard = samplePhoto("/art/sofa/room?c=d09a35&w=7a4a2f&n=3&m=")!;
    expect(samplePhoto("/art/sofa/room?c=d09b36&w=7a4a2f&m=")!.id).toBe(mustard.id);
    expect(samplePhoto("/art/sofa/room?c=2f6f73&w=7a4a2f&m=")!.id).not.toBe(mustard.id);
    expect(samplePhoto("/art/sofa/room?c=d8cbb3&m=l")!.id).not.toBe(samplePhoto("/art/sofa/room?c=d8cbb3&m=")!.id);
    expect(photoUrl(mustard, 320, 320)).toMatch(/^https:\/\/images\.unsplash\.com\/photo-[\w-]+\?.*w=320&h=320/);
  });
  it("leaves uploaded photos and drawings with measurements alone, and shows no photo twice", () => {
    expect(samplePhoto("/media/abc.webp")).toBeNull();
    expect(samplePhoto("/art/sofa/size?c=d09a35")).toBeNull();
    const views = ["room", "plain", "size", "detail"].map((v) => ({ url: `/art/sofa/${v}?c=d09a35&m=` }));
    expect(withoutTwins([...views, { url: "/media/abc.webp" }]).map((i) => i.url.split("?")[0])).toEqual(["/art/sofa/room", "/art/sofa/size", "/art/sofa/detail", "/media/abc.webp"]);
  });
});
