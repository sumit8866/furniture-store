"use server";

import { redirect } from "next/navigation";
import * as f from "@/lib/admin-forms";
import * as groups from "@/server/admin/groups";
import * as products from "@/server/admin/products";
import * as stock from "@/server/admin/stock";
import { staffAction } from "@/server/staff";

const wrongPrice = (p: { pricePaise: number; mrpPaise: number }) => (f.isPriceRight(p) ? null : { ok: false, error: "Check the marked fields.", fields: { mrpPaise: f.PRICE_MESSAGE } });

export const saveProduct = staffAction("products", f.productForm, async (data, by, form) => wrongPrice(data) ?? products.saveProduct(by, { ...data, specs: f.readSpecs(form) }));
export const addProduct = staffAction("products", f.newProductForm, async (data, by) => wrongPrice(data) ?? redirect(`/admin/products/${await products.addProduct(by, data)}`));
export const copyProduct = staffAction("products", f.copyForm, async (data, by) => redirect(`/admin/products/${await products.copyProduct(by, data)}`));
export const deleteProduct = staffAction("products", f.idForm, async ({ id }, by) => {
  await products.deleteProduct(by, id);
  redirect("/admin/products");
});
export const movePicture = staffAction("products", f.pictureForm, async (data, by) => products.changePicture(by, data));
export const describePicture = staffAction("products", f.pictureTextForm, async (data, by) => products.changePicture(by, { ...data, to: "text" }));

export const saveCategory = staffAction("products", f.categoryForm, async (data, by) => {
  const id = await groups.saveCategory(by, data);
  if (!data.id) redirect(`/admin/categories/${id}`);
});
export const saveCollection = staffAction("products", f.collectionForm, async (data, by) => {
  const id = await groups.saveCollection(by, data);
  if (!data.id) redirect(`/admin/collections/${id}`);
});
export const saveBrand = staffAction("products", f.brandForm, async (data, by) => groups.saveBrand(by, data));
export const saveSpec = staffAction("products", f.specForm, async (data, by) => groups.saveSpec(by, data));
export const deleteGroup = staffAction("products", f.deleteGroupForm, async (data, by) => {
  await groups.deleteGroup(by, data);
  if (data.kind === "category" || data.kind === "collection") redirect(data.kind === "category" ? "/admin/categories" : "/admin/categories?tab=collections");
});

export const changeStock = staffAction("stock", f.stockForm, async (data, by) => stock.changeStock(by, data));
