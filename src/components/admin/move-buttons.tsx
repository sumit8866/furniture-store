import type { FormState } from "@/lib/forms";
import { ActionForm } from "./action-form";

type Action = (state: FormState, form: FormData) => Promise<FormState>;

/** "Up" and "Down" for one row of a list. The name tells screen readers which row it is. */
export function MoveButtons({ action, id, name, first, last }: { action: Action; id: number; name: string; first: boolean; last: boolean }) {
  return (
    <span className="move">
      {!first && <ActionForm action={action} submit="Up" label={name} busy="Up" done="Moved up" tone="text" hidden={{ id, to: "earlier" }} className="just-button" />}
      {!last && <ActionForm action={action} submit="Down" label={name} busy="Down" done="Moved down" tone="text" hidden={{ id, to: "later" }} className="just-button" />}
    </span>
  );
}
