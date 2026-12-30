import type { InputHTMLAttributes } from "react";
import { Field } from "../form";

export type LinkChoice = { href: string; label: string };
const LIST = "shop-pages";

/** The pages staff can choose from. Put it once on a page that has link fields. */
export const LinkChoices = ({ choices }: { choices: LinkChoice[] }) => <datalist id={LIST}>{choices.map((c) => <option key={c.href} value={c.href}>{c.label}</option>)}</datalist>;

/** A field for a link. It suggests the pages of the shop while staff type. */
export const LinkField = ({ label = "Link", name = "href", hint = "Type a word, such as sofa or blog, and choose a page.", ...rest }: { label?: string; name?: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) => <Field label={label} name={name} hint={hint} list={LIST} autoComplete="off" spellCheck={false} maxLength={300} {...rest} />;
