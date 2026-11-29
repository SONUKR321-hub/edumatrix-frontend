import { identity } from "./identity";
import React, { useEffect, useRef, useId } from "react";
export type Batch = {
  id: string;
  name: string;
  days: string;
  time: string;
  teacher: string;
};
export type Student = {
  id: string;
  name: string;
  contact: string;
  archived: number;
};
export type Charge = {
  id: string;
  s: string;
  b: string;
  period: string;
  amount: number;
};
export type Payment = {
  id: string;
  c: string;
  day: string;
  amount: number;
  method: string;
  void_at: string;
  void_reason: string;
  void_by: string;
};
export type Register = {
  email: string;
  role: string;
  institute: { name: string; demo: number };
  students: Student[];
  batches: Batch[];
  charges: Charge[];
  payments: Payment[];
  marks: { b: string; s: string; day: string; status: string }[];
  enrolments: { b: string; s: string; active: number }[];
  staff: { id: string; email: string; role: string; enabled: boolean }[];
};
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );
export const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 ? 2 : 0,
  }).format(paise / 100);
export const monthName = (p: string) =>
  new Date(p + "-01T12:00:00").toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
export const dateName = (p: string) =>
  new Date(p + "T12:00:00").toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export async function api(action: string, data: object = {}) {
  const session = identity
    ? (await identity.auth.getSession()).data.session
    : null;
  const r = await fetch("/api/" + action, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(session ? { Authorization: "Bearer " + session.access_token } : {}),
    },
    body: JSON.stringify(data),
  });
  const result = await r.json();
  if (!r.ok) throw Object.assign(new Error(result.error), { status: r.status });
  return result;
}
export function Field({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{title}</label>
      {React.isValidElement<{ id?: string }>(children)
        ? React.cloneElement(children, { id })
        : children}
    </div>
  );
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      aria-labelledby={titleId}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <h2 id={titleId}>{title}</h2>
        <button aria-label="Close" onClick={close}>
          ×
        </button>
      </header>
      {children}
    </dialog>
  );
}
export const values = (form: HTMLFormElement) =>
  Object.fromEntries(new FormData(form)) as Record<string, string>;
export const balance = (r: Register, c: Charge) =>
  c.amount -
  r.payments
    .filter((p) => p.c === c.id && !p.void_at)
    .reduce((n, p) => n + p.amount, 0);
export function downloadCsv(lines: (string | number)[][]) {
  const cells = lines
    .map((row) =>
      row
        .map((cell) => {
          let v = String(cell);
          if (/^[=+@\-\t\r]/.test(v)) v = "'" + v;
          return '"' + v.replaceAll('"', '""') + '"';
        })
        .join(","),
    )
    .join("\r\n");
  const url = URL.createObjectURL(
    new Blob(["\ufeff" + cells], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "edumatrix-fees.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
