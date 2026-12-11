"use client";

import { useId } from "react";
import { Field } from "@/components/ui/field";

/* Minimal renderer for a provider channel FormSchema (JSON Schema / JSONForms):
   walks nested properties, renders strings, enums and booleans, and builds a
   nested value object. The provider owns the schema; we never invent fields. */

type Schema = {
  type?: string;
  title?: string;
  description?: string;
  properties?: Record<string, Schema>;
  required?: string[];
  enum?: string[];
  oneOf?: { const?: string; title?: string }[];
  format?: string;
  pattern?: string;
};

type Leaf = { path: string[]; schema: Schema; required: boolean };

function walk(schema: Schema, path: string[], required: boolean, out: Leaf[]) {
  if (schema.type === "object" || schema.properties) {
    for (const [k, v] of Object.entries(schema.properties ?? {})) {
      walk(v, [...path, k], (schema.required ?? []).includes(k), out);
    }
  } else {
    out.push({ path, schema, required });
  }
}

export function getAt(obj: Record<string, unknown>, path: string[]): unknown {
  return path.reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), obj);
}

function setAt(obj: Record<string, unknown>, path: string[], value: unknown) {
  const next = { ...obj };
  let cur: Record<string, unknown> = next;
  path.forEach((k, i) => {
    if (i === path.length - 1) cur[k] = value;
    else {
      cur[k] = { ...((cur[k] as Record<string, unknown>) ?? {}) };
      cur = cur[k] as Record<string, unknown>;
    }
  });
  return next;
}

const label = (leaf: Leaf) =>
  leaf.schema.title ?? leaf.path[leaf.path.length - 1].replace(/([a-z])([A-Z])/g, "$1 $2");

export function missingRequired(schema: Record<string, unknown> | null, value: Record<string, unknown>) {
  if (!schema) return [];
  const leaves: Leaf[] = [];
  walk(schema as Schema, [], false, leaves);
  return leaves
    .filter((l) => l.required && !String(getAt(value, l.path) ?? "").trim())
    .map(label);
}

export function SchemaForm({
  schema,
  value,
  onChange,
}: {
  schema: Record<string, unknown> | null;
  value: Record<string, unknown>;
  onChange: (v: Record<string, unknown>) => void;
}) {
  const uid = useId();
  if (!schema) return null;
  const leaves: Leaf[] = [];
  walk(schema as Schema, [], false, leaves);
  if (!leaves.length) return null;

  return (
    <div className="space-y-4">
      {leaves.map((leaf, i) => {
        const key = leaf.path.join(".");
        const v = getAt(value, leaf.path);
        const options = leaf.schema.enum ?? leaf.schema.oneOf?.map((o) => o.const ?? "");
        const inputId = `${uid}-${i}`;
        return (
          <Field
            key={key}
            label={label(leaf)}
            required={leaf.required}
            hint={leaf.schema.description}
            htmlFor={inputId}
          >
            {options?.length ? (
              <select
                id={inputId}
                className="h-11 w-full rounded-[var(--r-sm)] border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-[0.875rem] text-ink outline-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20"
                value={String(v ?? "")}
                onChange={(e) => onChange(setAt(value, leaf.path, e.target.value))}
              >
                <option value="">Select…</option>
                {options.map((o, oi) => (
                  <option key={o} value={o}>{leaf.schema.oneOf?.[oi]?.title ?? o}</option>
                ))}
              </select>
            ) : (
              <input
                id={inputId}
                className="h-11 w-full rounded-[var(--r-sm)] border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-[0.875rem] text-ink placeholder:text-ink-faint outline-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20"
                type={leaf.schema.format === "email" ? "email" : leaf.schema.format === "date" ? "date" : "text"}
                value={String(v ?? "")}
                onChange={(e) => onChange(setAt(value, leaf.path, e.target.value))}
                autoComplete="off"
              />
            )}
          </Field>
        );
      })}
    </div>
  );
}
