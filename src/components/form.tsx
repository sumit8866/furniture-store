"use client";

import { useFormik } from "formik";
import { createContext, startTransition, useActionState, useContext, useEffect, useId, useRef, useState, type FormHTMLAttributes, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import type { FormCheck, FormState } from "@/lib/forms";
import { goToProblem, scrollTo } from "@/lib/scroll";
import { DateInput, Dropdown, Suggest } from "./pickers";

type Wrong = Record<string, string>;
type Shared = {
  id: string;
  /** The messages to show now, by field name. */
  errors: Wrong;
  /** What was typed before, when the server sends the form back. */
  values?: Record<string, string>;
  /** The message for the whole form. "old" means a new try failed since the last answer, so "saved" must not stay. */
  message: { text: string; old: boolean };
  recheck: (name?: string) => void;
};
/** Lets the fields of a form find their messages. The id keeps labels apart when a page has many forms. */
export const FormContext = createContext<Shared>({ id: "", errors: {}, message: { text: "", old: false }, recheck: () => {} });

type Options = {
  /** The rules, checked in the browser before anything is sent. The server checks them again. */
  check?: FormCheck;
  /** Can stop a correct form, for example to ask "are you sure?" first. */
  hold?: (data: FormData) => boolean;
};

/**
 * A form that is sent to a server action. Formik runs the checks and keeps the messages.
 * Messages come after the first try to send, then change while typing. The page moves smoothly to the first wrong field.
 * Typed values stay when something is wrong, and the form also works before JavaScript has loaded.
 */
export function useForm<S extends FormState>(action: (state: S, form: FormData) => Promise<S>, initial: S, { check, hold }: Options = {}) {
  const [state, dispatch, pending] = useActionState<S, FormData>(action as (state: Awaited<S>, form: FormData) => Promise<S>, initial as Awaited<S>);
  const id = useId();
  const ref = useRef<HTMLFormElement>(null);
  /** The form as it was when the button was pressed, with the name of that button. */
  const sending = useRef<FormData>(null);
  /** Messages only the server can give, such as "already used". Each one stays until its field changes. */
  const fromServer = useRef<Wrong>({ ...state.fields });
  const answered = useRef<S>(null);
  const [jump, setJump] = useState(0);
  /** A message of the browser for the whole form. null shows the answer of the server. */
  const [note, setNote] = useState<string | null>(null);

  const send = (data: FormData) => startTransition(() => dispatch(data));
  const formik = useFormik<Record<string, never>>({
    initialValues: {},
    initialErrors: state.fields,
    validateOnBlur: false,
    validateOnChange: false,
    // The fields keep their own values, so the form also works without JavaScript. The check reads them from the form.
    validate: () => {
      const data = sending.current ?? (ref.current && new FormData(ref.current));
      return { ...fromServer.current, ...(data && check?.(data)) };
    },
    onSubmit: async () => {
      const data = sending.current!;
      sending.current = null;
      if (!hold?.(data)) send(data);
    },
  });
  const showing = formik.submitCount > 0 || state.fields !== undefined;
  const { setErrors, resetForm } = formik;

  useEffect(() => {
    if (answered.current === state) return;
    const isStart = answered.current === null;
    answered.current = state;
    if (isStart && !state.fields && !state.error) return;
    setNote(null);
    // A copy, because Formik only draws again when its own list differs from the new one.
    fromServer.current = { ...state.fields };
    if (state.fields) setErrors(state.fields);
    else resetForm({ values: {}, errors: {} });
    if (state.fields || state.error) setJump((n) => n + 1);
  }, [state, setErrors, resetForm]);

  const errors = showing ? (formik.errors as Wrong) : {};
  const first = Object.values(errors)[0];
  useEffect(() => {
    if (jump === 0) return;
    // Fields may open or change first, for example a text that is shown as a preview.
    const timer = setTimeout(() => {
      const form = ref.current;
      if (!form || goToProblem(form)) return;
      // The wrong thing has no field of its own on the page, so the message goes next to the button.
      if (first) setNote(first);
      setTimeout(() => scrollTo(form.querySelector(".form-message")));
    }, 40);
    return () => clearTimeout(timer);
    // Only a new try moves the page, not every change of a message.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump]);

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || sending.current) return;
    sending.current = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    fromServer.current = {};
    await formik.submitForm();
    if (!sending.current) return setNote(null);
    // Still here, so something is wrong and nothing was sent.
    sending.current = null;
    setNote("");
    setJump((n) => n + 1);
  };
  const recheck = (name?: string) => {
    if (name) delete fromServer.current[name];
    if (showing) void formik.validateForm();
  };
  const onChange = (event: React.FormEvent<HTMLFormElement>) => {
    const { name } = event.target as HTMLInputElement;
    // A choice can add or remove other fields. They are checked after they are drawn.
    setTimeout(() => ref.current && recheck(name));
  };

  const shared = { id, errors, values: state.values, message: { text: note === null ? ((!state.fields && state.error) || "") : first ? note : "", old: note !== null }, recheck } satisfies Shared;
  return { state, pending, send, shared, form: { ref, action: dispatch as ((data: FormData) => void) | undefined, onSubmit, onChange, noValidate: true } };
}

/** The form element for useForm. All fields inside find their messages by themselves. */
export function FormFrame({ use, children, ...rest }: { use: Pick<ReturnType<typeof useForm>, "shared" | "form"> } & Omit<FormHTMLAttributes<HTMLFormElement>, "onSubmit" | "onChange">) {
  return <FormContext value={use.shared}><form {...use.form} {...rest}>{children}</form></FormContext>;
}

/** Formik for a small form with one field and its own look, such as a pincode or a coupon. */
export function useOneField(start: string, check: (value: string) => string | undefined, send: (value: string) => unknown) {
  const ref = useRef<HTMLFormElement>(null);
  const formik = useFormik({
    initialValues: { value: start },
    validateOnBlur: false,
    validateOnChange: false,
    validate: ({ value }) => {
      const wrong = check(value);
      return wrong ? { value: wrong } : {};
    },
    onSubmit: async ({ value }) => void send(value),
  });
  const { setFieldValue, setErrors } = formik;
  return {
    value: formik.values.value,
    error: formik.errors.value ?? "",
    /** Typing takes the old message away. */
    setValue: (value: string) => (setErrors({}), void setFieldValue("value", value, false)),
    /** For an answer of the server. */
    setError: (message: string) => {
      setErrors(message ? { value: message } : {});
      if (message) setTimeout(() => ref.current && goToProblem(ref.current));
    },
    form: {
      ref,
      noValidate: true,
      onSubmit: async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        await formik.submitForm();
        setTimeout(() => ref.current && goToProblem(ref.current));
      },
    },
  };
}

type Common = { label: React.ReactNode; name: string; hint?: React.ReactNode };

function useField(name: string, hint?: React.ReactNode) {
  const { id: form, errors, values } = useContext(FormContext);
  const id = `f${form}-${name}`;
  const error = errors[name];
  return { id, error, value: values?.[name], input: { id, name, "aria-invalid": error ? true : undefined, "aria-describedby": error || hint ? `${id}-note` : undefined } };
}

function Frame({ label, id, error, hint, children }: { label: React.ReactNode; id: string; error?: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {(error || hint) && <p id={`${id}-note`} className={error ? "field-error" : undefined}>{error ?? hint}</p>}
    </div>
  );
}

/** One line of text. A day gets a calendar. "suggest" is the id of a datalist element with ideas. */
export function Field({ label, name, hint, defaultValue, suggest, ...rest }: Common & { suggest?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const { id, error, value, input } = useField(name, hint);
  const all = { ...input, defaultValue: value ?? defaultValue, ...rest };
  const { type, min, max, value: _, ...day } = all;
  return <Frame {...{ label, id, error, hint }}>{type === "date" ? <DateInput {...day} min={min?.toString()} max={max?.toString()} label={typeof label === "string" ? label : undefined} /> : suggest ? <Suggest from={suggest} {...all} /> : <input {...all} />}</Frame>;
}

export function Select({ label, name, hint, defaultValue, children, ...rest }: Common & SelectHTMLAttributes<HTMLSelectElement>) {
  const { id, error, value, input } = useField(name, hint);
  return <Frame {...{ label, id, error, hint }}><Dropdown {...input} defaultValue={value ?? defaultValue} {...rest}>{children}</Dropdown></Frame>;
}

export function TextArea({ label, name, hint, defaultValue, ...rest }: Common & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { id, error, value, input } = useField(name, hint);
  return <Frame {...{ label, id, error, hint }}><textarea rows={3} {...input} defaultValue={value ?? defaultValue} {...rest} /></Frame>;
}

/** One tick box. A box without a tick sends nothing, which counts as "no". */
export function Check({ label, name, hint, ...rest }: Common & InputHTMLAttributes<HTMLInputElement>) {
  const { id, error, input } = useField(name, hint);
  return (
    <div className="check">
      <label><input type="checkbox" {...input} {...rest} /><span>{label}</span></label>
      {(error || hint) && <p id={`${id}-note`} className={error ? "field-error" : undefined}>{error ?? hint}</p>}
    </div>
  );
}

/** The message for a group of boxes or choices, which has no single field. */
export function GroupError({ name }: { name: string }) {
  const { id, errors } = useContext(FormContext);
  return errors[name] ? <p className="field-error" id={`f${id}-${name}-note`}>{errors[name]}</p> : null;
}

/** The message for the whole form. Screen readers say it when it changes. */
export function FormMessage({ done }: { done?: string | false }) {
  const { message } = useContext(FormContext);
  return <p className="form-message" role="status" data-kind={message.text ? "error" : "ok"}>{message.text || (!message.old && done) || ""}</p>;
}
