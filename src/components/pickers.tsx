"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type InputHTMLAttributes, type KeyboardEvent, type ReactNode, type RefObject, type SelectHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import { addDays, addMonths, isDay, longDay, MONTHS, monthTitle, shortDay, WEEKDAYS, weekday, weeksOf } from "@/lib/calendar";
import { indianDay } from "@/lib/dates";
import { Icon } from "./icons";

/*
 * The dropdown, the calendar and the list of suggestions. Each one sits on a normal form field that keeps the value,
 * so forms send, check and empty it like any other field.
 */

/** Writes a value the way typing does, so React and the form hear about it. */
function write(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

type PanelProps = { at: RefObject<HTMLElement | null>; onClose: () => void; className: string; kind?: "auto" | "manual"; onKeyDown?: (e: KeyboardEvent) => void; ref?: RefObject<HTMLDivElement | null>; children: ReactNode };

/** A box above everything else, next to its field. The browser closes it on Escape and on a click elsewhere. */
function Panel({ at, onClose, className, kind = "auto", onKeyDown, ref, children }: PanelProps) {
  const own = useRef<HTMLDivElement>(null);
  const box = ref ?? own;
  const close = useRef(onClose);
  useEffect(() => void (close.current = onClose));
  useLayoutEffect(() => {
    const el = box.current!;
    const field = at.current!;
    const place = () => {
      const f = field.getBoundingClientRect();
      el.style.minWidth = `${f.width}px`;
      el.style.maxHeight = "";
      const below = innerHeight - f.bottom - 14;
      const above = f.top - 14;
      const up = below < Math.min(el.scrollHeight, 300) && above > below;
      el.style.maxHeight = `${Math.min(up ? above : below, 400)}px`;
      el.style.left = `${Math.max(8, Math.min(f.left, document.documentElement.clientWidth - el.offsetWidth - 8))}px`;
      el.style.top = `${up ? f.top - el.offsetHeight - 6 : f.bottom + 6}px`;
    };
    const toggled = (e: Event) => (e as ToggleEvent).newState === "closed" && close.current();
    const scrolled = (e: Event) => !el.contains(e.target as Node) && place();
    el.showPopover();
    place();
    const size = new ResizeObserver(place);
    size.observe(el);
    el.addEventListener("toggle", toggled);
    addEventListener("scroll", scrolled, { capture: true, passive: true });
    addEventListener("resize", place);
    return () => {
      size.disconnect();
      el.removeEventListener("toggle", toggled);
      removeEventListener("scroll", scrolled, { capture: true });
      removeEventListener("resize", place);
    };
  }, [at, box]);
  // Outside the form, so a label around the field or the Enter key does nothing here. An open dialog hides all that is not in it.
  return createPortal(<div ref={box} popover={kind} className={`pick ${className}`} onKeyDown={onKeyDown}>{children}</div>, at.current!.closest("dialog[open]") ?? document.body);
}

type Option = { value: string; text: string; group: string; index: number };
const STEP: Record<string, number> = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8, Home: -Infinity, End: Infinity };
const matches = (text: string, search: string) => search.toLowerCase().split(/\s+/).every((word) => text.toLowerCase().includes(word));

function Options({ id, label, options, active, chosen, onHover, onPick }: { id: string; label: string; options: Option[]; active: number; chosen: string | null; onHover: (at: number) => void; onPick: (o: Option) => void }) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    // New browsers give back a promise here, and an effect must not return that.
    void list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active]);
  return (
    <ul ref={list} id={id} role="listbox" aria-label={label} className="pick-options">
      {options.map((o, i) => (
        <li key={o.index} id={`${id}-${i}`} role="option" aria-selected={o.value === chosen} data-active={i === active} data-group={o.group && o.group !== options[i - 1]?.group ? o.group : undefined} onPointerMove={() => i !== active && onHover(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(o)}>
          <span>{o.text}</span>{o.value === chosen && <Icon name="check" size={17} />}
        </li>
      ))}
      {options.length === 0 && <li className="pick-none" role="presentation">Nothing found</li>}
    </ul>
  );
}

/** Use it like a select element. Long lists get a search box. On a touch screen the phone shows its own list. */
export function Dropdown({ children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  const select = useRef<HTMLSelectElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const byTouch = useRef(false);
  const pressed = useRef(false);
  const id = useId();
  const [options, setOptions] = useState<Option[] | null>(null);
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(0);
  const shown = options?.filter((o) => matches(`${o.text} ${o.group}`, search)) ?? [];
  const hasSearch = (options?.length ?? 0) > 9;

  const open = () => {
    const el = select.current!;
    const all = [...el.options].filter((o) => !o.disabled).map((o) => ({ value: o.value, text: o.text, group: o.parentElement instanceof HTMLOptGroupElement ? o.parentElement.label : "", index: o.index }));
    setSearch("");
    setActive(Math.max(0, all.findIndex((o) => o.index === el.selectedIndex)));
    setOptions(all);
  };
  const isOpen = options !== null;
  useEffect(() => {
    if (isOpen) box.current?.querySelector<HTMLElement>("[data-focus]")?.focus({ preventScroll: true });
  }, [isOpen]);
  const pick = (o: Option) => {
    const el = select.current!;
    const changed = el.selectedIndex !== o.index;
    box.current?.hidePopover();
    el.selectedIndex = o.index;
    if (changed) el.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = STEP[e.key];
    if (step !== undefined && !(hasSearch && (e.key === "Home" || e.key === "End"))) setActive(Math.max(0, Math.min(shown.length - 1, active + step)));
    else if (e.key === "Enter" || (e.key === " " && !hasSearch)) shown[active] && pick(shown[active]);
    else if (e.key === "Tab") box.current?.hidePopover();
    else if (!hasSearch && e.key.length === 1) {
      const next = [...shown.keys()].map((i) => (i + active + 1) % shown.length).find((i) => shown[i]!.text.toLowerCase().startsWith(e.key.toLowerCase()));
      if (next !== undefined) setActive(next);
    } else return;
    e.preventDefault();
  };
  const list = { "aria-controls": `${id}-list`, "aria-activedescendant": shown.length ? `${id}-list-${active}` : undefined };
  return (
    <>
      <select
        ref={select}
        {...rest}
        onPointerDown={(e) => { byTouch.current = e.pointerType === "touch"; pressed.current = !byTouch.current && !isOpen; }}
        onMouseDown={(e) => { if (!byTouch.current) { e.preventDefault(); e.currentTarget.focus(); } }}
        // A click on the label also arrives here, but without a press on the field itself.
        onClick={() => { if (pressed.current) open(); pressed.current = false; }}
        onKeyDown={(e) => { if (["Enter", " ", "ArrowDown", "ArrowUp", "F4"].includes(e.key)) { e.preventDefault(); open(); } }}
      >{children}</select>
      {isOpen && (
        <Panel at={select} ref={box} className="pick-list-box" onClose={() => setOptions(null)} onKeyDown={onKeyDown}>
          {hasSearch ? <div className="pick-search"><Icon name="search" size={18} /><input data-focus type="text" role="combobox" aria-expanded="true" aria-label="Search in this list" placeholder="Search" autoComplete="off" spellCheck={false} value={search} onChange={(e) => { setSearch(e.target.value); setActive(0); }} {...list} /></div> : <div data-focus tabIndex={0} role="combobox" aria-expanded="true" aria-label="Choose one" className="sr-only" {...list} />}
          <Options id={`${id}-list`} label="Choices" options={shown} active={active} chosen={select.current!.value} onHover={setActive} onPick={pick} />
        </Panel>
      )}
    </>
  );
}

type DateProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "min" | "max"> & {
  /** Says what the day is for, to screen readers. */
  label?: string;
  min?: string;
  max?: string;
  /** The names of the two fields when this day is one end of a period. */
  period?: [from: string, to: string];
};

/** A day, chosen from a calendar. */
export function DateInput({ label, min, max, period, defaultValue, className, ...rest }: DateProps) {
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  const [value, setValue] = useState(String(defaultValue ?? ""));
  const [open, setOpen] = useState(false);
  useEffect(() => {
    // The browser may bring back what was chosen before, and a form may empty itself.
    const read = () => setTimeout(() => input.current && setValue(input.current.value));
    read();
    const form = input.current!.form;
    form?.addEventListener("reset", read);
    return () => form?.removeEventListener("reset", read);
  }, []);
  const other = (name: string) => (name === rest.name ? null : (input.current?.form?.elements.namedItem(name) as HTMLInputElement | null));
  const start = period && (other(period[0])?.value ?? value);
  const end = period && (other(period[1])?.value ?? value);
  const pick = (day: string) => {
    box.current?.hidePopover();
    write(input.current!, day);
    // A period never ends before it starts.
    const to = period && other(period[1]);
    if (to && day && to.value && to.value < day) write(to, day);
  };
  return (
    <span className="date">
      <input ref={input} type="date" {...rest} min={min} max={max} defaultValue={defaultValue} tabIndex={-1} onFocus={() => button.current?.focus()} onInput={(e) => setValue(e.currentTarget.value)} />
      <button ref={button} type="button" className={className} data-empty={!isDay(value)} aria-haspopup="dialog" aria-expanded={open} aria-label={`${label ? `${label}: ` : ""}${isDay(value) ? longDay(value) : "no day chosen"}`} onPointerDown={() => (wasOpen.current = open)} onClick={(e) => { if (e.detail === 0 || !wasOpen.current) setOpen(true); }}>
        <span>{isDay(value) ? shortDay(value) : "Choose a day"}</span><Icon name="calendar" size={19} />
      </button>
      {open && <Panel at={button} ref={box} className="calendar" onClose={() => setOpen(false)}><Calendar value={value} min={min} max={max} start={start} end={end} onPick={pick} /></Panel>}
    </span>
  );
}

const MOVE: Record<string, (day: string) => string> = {
  ArrowLeft: (d) => addDays(d, -1), ArrowRight: (d) => addDays(d, 1), ArrowUp: (d) => addDays(d, -7), ArrowDown: (d) => addDays(d, 7),
  PageUp: (d) => addMonths(d, -1), PageDown: (d) => addMonths(d, 1), Home: (d) => addDays(d, -weekday(d)), End: (d) => addDays(d, 6 - weekday(d)),
};

function Calendar({ value, min = "", max = "9999-12-31", start, end, onPick }: { value: string; min?: string; max?: string; start?: string; end?: string; onPick: (day: string) => void }) {
  const today = indianDay(new Date());
  const [day, setDay] = useState(() => (isDay(value) ? value : today > max ? max : today));
  const [months, setMonths] = useState(false);
  const grid = useRef<HTMLTableElement>(null);
  // Only the keys move the cursor. The arrows at the top keep it where it is.
  const follow = useRef(true);
  useEffect(() => {
    if (follow.current) grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true });
    follow.current = false;
  }, [day, months]);
  const isOff = (d: string) => d < min || d > max;
  const turn = (count: number) => setDay(addMonths(day, months ? count * 12 : count));
  const key = (e: KeyboardEvent) => {
    const move = MOVE[e.key];
    if (!move) return;
    e.preventDefault();
    const next = move(day);
    follow.current = true;
    setDay(next < min ? min : next > max ? max : next);
  };
  return (
    <div role="dialog" aria-label="Choose a day">
      <div className="calendar-head">
        <button type="button" className="icon-button" aria-label={months ? "Year before" : "Month before"} onClick={() => turn(-1)}><Icon name="left" size={18} /></button>
        <button type="button" className="calendar-title" aria-expanded={months} aria-label={`${monthTitle(day)}. Choose another month`} onClick={() => setMonths(!months)}><span aria-live="polite">{months ? day.slice(0, 4) : monthTitle(day)}</span><Icon name="down" size={15} /></button>
        <button type="button" className="icon-button" aria-label={months ? "Next year" : "Next month"} onClick={() => turn(1)}><Icon name="right" size={18} /></button>
      </div>
      {months ? (
        <div className="calendar-months">
          {MONTHS.map((name, i) => <button key={name} type="button" aria-pressed={i === Number(day.slice(5, 7)) - 1} onClick={() => { follow.current = true; setDay(addMonths(day, i + 1 - Number(day.slice(5, 7)))); setMonths(false); }}>{name.slice(0, 3)}</button>)}
        </div>
      ) : (
        <table ref={grid} role="grid" aria-label={monthTitle(day)} onKeyDown={key}>
          <thead><tr>{WEEKDAYS.map((name) => <th key={name} abbr={name} scope="col">{name.slice(0, 2)}</th>)}</tr></thead>
          <tbody>
            {weeksOf(day).map((week) => (
              <tr key={week[0]}>
                {week.map((d) => (
                  <td key={d} data-in={!!start && !!end && d > start && d < end} aria-selected={d === value || d === start || d === end}>
                    <button type="button" tabIndex={d === day ? 0 : -1} disabled={isOff(d)} data-other={d.slice(0, 7) !== day.slice(0, 7)} aria-current={d === today ? "date" : undefined} aria-label={longDay(d)} onClick={() => onPick(d)}>{Number(d.slice(8))}</button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="calendar-foot">
        <button type="button" className="text-link" disabled={isOff(today)} onClick={() => onPick(today)}>Today</button>
        {value && <button type="button" className="text-link" onClick={() => onPick("")}>Clear</button>}
      </div>
    </div>
  );
}

/** A text field that suggests values from a datalist element while someone types. Other text is fine too. */
export function Suggest({ from, ...rest }: { from: string } & InputHTMLAttributes<HTMLInputElement>) {
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [options, setOptions] = useState<Option[] | null>(null);
  const [active, setActive] = useState(-1);
  const look = (all: boolean) => {
    const text = input.current!.value.trim();
    const list = [...((document.getElementById(from) as HTMLDataListElement | null)?.options ?? [])].map((o, index) => ({ value: o.value, text: o.label, group: "", index }));
    const found = all ? list : list.filter((o) => matches(`${o.text} ${o.value}`, text));
    setActive(-1);
    setOptions(found.length ? found : null);
  };
  const pick = (o: Option) => {
    write(input.current!, o.value);
    setOptions(null);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!options) return void (e.key === "ArrowDown" && (e.preventDefault(), look(true)));
    if (e.key === "ArrowDown" || e.key === "ArrowUp") setActive(Math.max(0, Math.min(options.length - 1, active + STEP[e.key]!)));
    else if (e.key === "Enter" && options[active]) pick(options[active]);
    else if (e.key === "Escape") setOptions(null);
    else return;
    e.preventDefault();
  };
  return (
    <>
      <input ref={input} {...rest} role="combobox" aria-expanded={options !== null} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={active >= 0 ? `${id}-list-${active}` : undefined} autoComplete="off" onClick={() => options === null && look(true)} onInput={() => look(false)} onBlur={() => setOptions(null)} onKeyDown={onKeyDown} />
      {options && <Panel at={input} kind="manual" className="pick-list-box" onClose={() => setOptions(null)}><Options id={`${id}-list`} label="Suggestions" options={options} active={active} chosen={input.current!.value} onHover={setActive} onPick={pick} /></Panel>}
    </>
  );
}
