"use server";

import { redirect } from "next/navigation";
import * as f from "@/lib/admin-forms";
import type { BlockType } from "@/lib/blocks";
import * as content from "@/server/admin/content";
import * as enquiries from "@/server/admin/enquiries";
import * as reviews from "@/server/admin/reviews";
import * as stores from "@/server/admin/stores";
import { staffAction } from "@/server/staff";

/* ---------- Home page ---------- */

export const addBlock = staffAction("content", f.newBlockForm, async ({ type }, by) => redirect(`/admin/home/${await content.addBlock(by, type as BlockType)}`));
export const saveBlock = staffAction("content", f.idForm, async ({ id }, by, form) => content.saveBlock(by, id, form));
export const showBlock = staffAction("content", f.showForm, async ({ id, isActive }, by) => content.showBlock(by, id, isActive));
export const moveBlock = staffAction("content", f.listMove, async ({ id, to }, by) => content.moveInList(by, "block", id, to));
export const deleteBlock = staffAction("content", f.idForm, async ({ id }, by) => {
  await content.deleteBlock(by, id);
  redirect("/admin/home");
});

/* ---------- Menus ---------- */

export const saveMenuLink = staffAction("content", f.menuLinkForm, async (data, by) => content.saveMenuLink(by, data));
export const moveMenuLink = staffAction("content", f.listMove, async ({ id, to }, by) => content.moveInList(by, "link", id, to));
export const deleteMenuLink = staffAction("content", f.idForm, async ({ id }, by) => content.deleteMenuLink(by, id));
export const saveSiteTexts = staffAction("content", f.siteTextsForm, async (data, by) => content.saveSiteTexts(by, data));

/* ---------- Blog, pages and help ---------- */

export const addPost = staffAction("content", f.titleForm, async ({ title }, by) => redirect(`/admin/blog/${await content.addPost(by, title)}`));
export const savePost = staffAction("content", f.postForm, async (data, by) => content.savePost(by, data));
export const deletePost = staffAction("content", f.idForm, async ({ id }, by) => {
  await content.deletePost(by, id);
  redirect("/admin/blog");
});
export const addPage = staffAction("content", f.titleForm, async ({ title }, by) => redirect(`/admin/pages/${await content.addPage(by, title)}`));
export const savePage = staffAction("content", f.pageForm, async (data, by) => content.savePage(by, data));
export const deletePage = staffAction("content", f.idForm, async ({ id }, by) => {
  await content.deletePage(by, id);
  redirect("/admin/pages");
});
export const saveTopic = staffAction("content", f.topicForm, async (data, by) => content.saveTopic(by, data));
export const moveTopic = staffAction("content", f.listMove, async ({ id, to }, by) => content.moveInList(by, "topic", id, to));
export const deleteTopic = staffAction("content", f.idForm, async ({ id }, by) => content.deleteTopic(by, id));
export const saveQuestion = staffAction("content", f.questionForm, async (data, by) => content.saveQuestion(by, data));
export const moveQuestion = staffAction("content", f.listMove, async ({ id, to }, by) => content.moveInList(by, "question", id, to));
export const deleteQuestion = staffAction("content", f.idForm, async ({ id }, by) => content.deleteQuestion(by, id));

/* ---------- Stores ---------- */

export const saveStore = staffAction("content", f.storeForm, async ({ id, ...data }, by) => {
  const saved = await stores.saveStore(by, id, data);
  if (!id) redirect(`/admin/stores/${saved}`);
});
export const moveStore = staffAction("content", f.listMove, async ({ id, to }, by) => content.moveInList(by, "store", id, to));
export const deleteStore = staffAction("content", f.idForm, async ({ id }, by) => {
  await stores.deleteStore(by, id);
  redirect("/admin/stores");
});

/* ---------- Enquiries and reviews ---------- */

export const changeEnquiry = staffAction("enquiries", f.enquiryChangeForm, async (data, by) => enquiries.changeEnquiry(by, data));
export const deleteEnquiry = staffAction("enquiries", f.idForm, async ({ id }, by) => {
  await enquiries.deleteEnquiry(by, id);
  redirect("/admin/enquiries");
});
export const setReviewStatus = staffAction("reviews", f.reviewStatusForm, async ({ id, status }, by) => reviews.setReviewStatus(by, id, status));
export const replyToReview = staffAction("reviews", f.reviewReplyForm, async ({ id, reply }, by) => reviews.replyToReview(by, id, reply));
export const deleteSampleReviews = staffAction("reviews", f.nothingForm, async (_, by) => reviews.deleteSampleReviews(by));
