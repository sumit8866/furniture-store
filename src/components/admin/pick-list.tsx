"use client";

import { useContext, useEffect, useRef, useState } from "react";
import { FormContext } from "../form";
import { Dropdown } from "../pickers";

type Choice = { value: string; label: string; group?: string };

/** Choose some things from a list and put them in order. Each chosen one is sent as a field with the same name. */
export function PickList({ label, name, choices, start, max }: { label: string; name: string; choices: Choice[]; start: string[]; max: number }) {
  const { errors, recheck } = useContext(FormContext);
  const [picked, setPicked] = useState(() => start.filter((v) => choices.some((c) => c.value === v)));
  const left = choices.filter((c) => !picked.includes(c.value));
  const groups = [...new Set(left.map((c) => c.group ?? ""))];
  const swap = (at: number, to: number) => setPicked(picked.map((v, i) => (i === at ? picked[to]! : i === to ? picked[at]! : v)));
  const error = errors[name];
  // The chosen ones are hidden fields, and those do not tell the form when they change.
  const before = useRef(picked);
  useEffect(() => {
    if (before.current !== picked) recheck(name);
    before.current = picked;
  }, [picked, name, recheck]);
  return (
    <fieldset>
      <legend>{label}</legend>
      {picked.length > 0 && (
        <ol className="rows pick-list">
          {picked.map((value, i) => {
            const text = choices.find((c) => c.value === value)!.label;
            return (
              <li key={value}>
                <input type="hidden" name={name} value={value} />
                <span>{text}</span>
                <span className="move">
                  {i > 0 && <button type="button" className="text-link" onClick={() => swap(i, i - 1)} aria-label={`${text}: up`}>Up</button>}
                  {i < picked.length - 1 && <button type="button" className="text-link" onClick={() => swap(i, i + 1)} aria-label={`${text}: down`}>Down</button>}
                  <button type="button" className="text-link" onClick={() => setPicked(picked.filter((v) => v !== value))} aria-label={`Remove ${text}`}>Remove</button>
                </span>
              </li>
            );
          })}
        </ol>
      )}
      {left.length > 0 && picked.length < max && (
        <div className="field">
          <Dropdown aria-label={`Add to ${label.toLowerCase()}`} value="" onChange={(e) => setPicked([...picked, e.currentTarget.value])}>
            <option value="" disabled>Add one</option>
            {groups.map((g) => (g ? <optgroup key={g} label={g}>{left.filter((c) => c.group === g).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</optgroup> : left.filter((c) => !c.group).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)))}
          </Dropdown>
        </div>
      )}
      {error && <p className="field-error">{error}</p>}
    </fieldset>
  );
}
