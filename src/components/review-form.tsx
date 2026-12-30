"use client";

import { writeReview } from "@/actions/content";
import { STAR_WORDS } from "@/lib/reviews";
import { checkReview } from "@/lib/shop-forms";
import { Field, FormFrame, FormMessage, TextArea, useForm } from "./form";

type Start = { rating: string; title: string; body: string; author: string };

export function ReviewForm({ productId, start, changed }: { productId: number; start: Start; changed: boolean }) {
  const form = useForm(writeReview, {}, { check: checkReview });
  const { state, pending } = form;
  const chosen = state.values?.rating || start.rating;
  const wrong = form.shared.errors.rating;
  return (
      <FormFrame use={form} className="form">
        <input type="hidden" name="product" value={productId} />
        <fieldset className="rate" aria-describedby={wrong ? `${form.shared.id}-rating` : undefined}>
          <legend>How many stars?</legend>
          <div>{[1, 2, 3, 4, 5].map((n) => <label key={n} title={STAR_WORDS[n - 1]}><input type="radio" name="rating" value={n} defaultChecked={chosen === String(n)} aria-invalid={wrong ? true : undefined} /><span className="sr-only">{n} {n === 1 ? "star" : "stars"}, {STAR_WORDS[n - 1]!.toLowerCase()}</span></label>)}</div>
          {wrong && <p className="field-error" id={`${form.shared.id}-rating`}>{wrong}</p>}
        </fieldset>
        <Field label="Title (optional)" name="title" maxLength={80} defaultValue={start.title} />
        <TextArea label="Your review" name="body" rows={6} maxLength={1500} defaultValue={start.body} hint="How is the quality? Does it fit your room? How was the delivery?" />
        <Field label="Name to show" name="author" maxLength={40} defaultValue={start.author} hint="Everybody can see this name. Your phone number is never shown." />
        {changed && <p className="soft">After a change, we read your review again before it shows.</p>}
        <FormMessage />
        <button type="submit" className="button" disabled={pending}>{pending ? "Sending" : "Send review"}</button>
      </FormFrame>
  );
}
