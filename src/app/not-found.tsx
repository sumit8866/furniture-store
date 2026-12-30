import { LostPage } from "@/components/lost-page";
import { ShopFrame } from "@/components/shop-frame";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return <ShopFrame><LostPage /></ShopFrame>;
}
