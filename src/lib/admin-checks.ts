import * as f from "./admin-forms";
import { checkWith } from "./forms";
import { checkReturn } from "./shop-forms";

/* The checks that run in the browser before an admin form is sent. Each one has the name of its action, and uses the same rules as that action. */

const prices = (get: (name: "pricePaise" | "mrpPaise") => number | undefined) => {
  const [pricePaise, mrpPaise] = [get("pricePaise"), get("mrpPaise")];
  return { mrpPaise: pricePaise !== undefined && mrpPaise !== undefined && !f.isPriceRight({ pricePaise, mrpPaise }) && f.PRICE_MESSAGE };
};
type CouponName = "kind" | "value" | "minOrderPaise" | "startsOn" | "endsOn";
const coupon = (get: <K extends CouponName>(name: K) => Parameters<typeof f.couponAmount>[0][K] | undefined): Record<string, string> => {
  const kind = get("kind");
  if (!kind) return {};
  // A wrong amount has its own message, so it must not cause a second one here.
  const wrong = f.couponAmount({ kind, value: get("value") ?? "", minOrderPaise: get("minOrderPaise") ?? Infinity, startsOn: get("startsOn") ?? null, endsOn: get("endsOn") ?? null });
  return "field" in wrong ? { [wrong.field]: wrong.message } : {};
};

export const CHECKS = {
  addProduct: checkWith(f.newProductForm, prices),
  saveProduct: checkWith(f.productForm, prices),
  copyProduct: checkWith(f.copyForm),
  describePicture: checkWith(f.pictureTextForm),
  saveCategory: checkWith(f.categoryForm),
  saveCollection: checkWith(f.collectionForm),
  saveBrand: checkWith(f.brandForm),
  saveSpec: checkWith(f.specForm),
  changeStock: checkWith(f.stockForm, (get) => ({ quantity: get("reason") !== undefined && get("reason") !== "counted" && get("quantity") === 0 && "Enter how many pieces." })),

  addCoupon: checkWith(f.newCouponForm, coupon),
  saveCoupon: checkWith(f.couponForm, coupon),
  saveBankOffer: checkWith(f.bankOfferForm),

  moveMany: checkWith(f.moveManyForm),
  sendOrder: checkWith(f.sendForm),
  deliveryFailed: checkWith(f.failedForm),
  cancelOrder: checkWith(f.cancelForm),
  changeAddress: checkWith(f.fixAddressForm),
  addNote: checkWith(f.noteForm),
  giveBack: checkWith(f.giveBackForm),
  startReturn: checkReturn,
  answerReturn: checkWith(f.answerForm, (get) => ({ answer: get("accept") === false && get("answer") === "" && "Write the reason. The customer sees it." })),
  receiveReturn: checkWith(f.receiveForm, (get) => ({ locationId: get("backOnSale") === true && !get("locationId") && "Choose where the product goes." })),
  finishWithRefund: checkWith(f.returnRefundForm),
  finishWithReplacement: checkWith(f.replaceForm),
  sendRefund: checkWith(f.sendRefundForm),

  saveZone: checkWith(f.zoneForm),
  savePrefix: checkWith(f.prefixForm),
  saveHoliday: checkWith(f.holidayForm),
  addStaff: checkWith(f.staffForm),
  changeStaff: checkWith(f.changeStaffForm),
  saveSettings: checkWith(f.settingsForm, (get) => ({
    payCash: get("payOnline") === false && get("payCash") === false && "Keep at least one way to pay.",
    gstin: get("gstin") !== undefined && get("sellerState") !== undefined && !f.gstinFits(get("gstin")!, get("sellerState")!) && f.GSTIN_STATE,
  })),

  addPost: checkWith(f.titleForm),
  savePost: checkWith(f.postForm, (get) => ({ body: get("isActive") && get("body") === "" && f.EMPTY_POST })),
  addPage: checkWith(f.titleForm),
  savePage: checkWith(f.pageForm, (get) => ({ body: get("isActive") && get("body") === "" && get("form") === null && f.EMPTY_PAGE })),
  saveTopic: checkWith(f.topicForm),
  saveQuestion: checkWith(f.questionForm),
  saveMenuLink: checkWith(f.menuLinkForm),
  saveSiteTexts: checkWith(f.siteTextsForm),
  saveStore: checkWith(f.storeForm),
  changeEnquiry: checkWith(f.enquiryChangeForm),
  replyToReview: checkWith(f.reviewReplyForm),

  // The home page has one action for all blocks, and each kind of block has its own fields.
  "saveBlock-hero": checkWith(f.blockForms.hero),
  "saveBlock-story": checkWith(f.blockForms.story),
  "saveBlock-promises": checkWith(f.blockForms.promises, (_, form) => f.wrongItems("promises", form)),
  "saveBlock-rooms": checkWith(f.blockForms.rooms, (_, form) => f.wrongItems("rooms", form)),
  "saveBlock-categories": checkWith(f.blockForms.categories),
  "saveBlock-products": checkWith(f.blockForms.products),
  "saveBlock-offers": checkWith(f.blockForms.offers),
  "saveBlock-posts": checkWith(f.blockForms.posts),
  "saveBlock-stores": checkWith(f.blockForms.stores),
};
export type CheckName = keyof typeof CHECKS;

export const checkStaffLogin = checkWith(f.staffLoginForm);
export const checkInvite = checkWith(f.inviteForm, (get, form) => ({ again: get("password") !== undefined && form.get("again") !== form.get("password") && f.SAME_PASSWORD }));
