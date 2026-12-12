// What a view's module is given (`export default (HELPERS) => [ … ]`, the function given to
// `silverware.database.defineViews`; docs/archive/silverware-database-views-preact.md, *the kit*): Preact (the core's, one copy
// per window, the one a view draws with) and the built-in views' own parts under their public names, so a view of the
// user's draws values, pills, editors and Load more as they do. The kit's members are the very functions the built-in
// views import. Reached only through `defineViews`, never as an export of the bundle.
import { createContext, Fragment, h } from "preact";
import { useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState } from "preact/hooks";
import { batch, computed, signal, untracked, useComputed, useSignal, useSignalEffect } from "@preact/signals";
import type { ItemProps } from "../core/view.ts";
import { memo } from "./drawn.ts";
import { hasEditor, NAME, toggle, ValueEditor } from "./editors.tsx";
import { LoadMore } from "./more.tsx";
import { isRefused } from "./refused.ts";
import { Field, fieldShown, Pill, shownValue, Value } from "./values.tsx";

/** Props for a box whose scroll the view keeps itself: every other box it scrolls is kept by the place */
export const OWN_SCROLL: Readonly<Record<string, string>> = Object.freeze({ "data-own-scroll": "" });

// What `applyItemProps` put on each element: taken off as other props are put on it
const applied = new WeakMap<Element, { readonly attributes: readonly string[]; readonly classes: readonly string[]; readonly styles: readonly string[] }>();

/** A style's declarations as names and values, from text (`a: b; c: d`) or an object (a name in camel case dashed) */
function declarations(style: unknown): [string, string][] {
  if (typeof style === "string")
    return style
      .split(";")
      .map((one) => one.split(":"))
      .filter((parts) => parts.length >= 2 && parts[0]!.trim())
      .map((parts) => [parts[0]!.trim(), parts.slice(1).join(":").trim()]);
  if (!style || typeof style !== "object") return [];
  return Object.entries(style as Record<string, unknown>).map(([name, value]) => [name.startsWith("--") ? name : name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`), String(value)]);
}

/**
 * `itemProps`' attributes put on an element a view draws itself (the own-DOM port of the migration guide), those it put
 * there before taken off: attributes set (`false`, `null` and `undefined` none), `class` and `className` classes added,
 * `style` declarations set; functions and other objects left out
 */
export function applyItemProps(element: Element, props: ItemProps): void {
  const before = applied.get(element);
  const attributes: string[] = [];
  const classes: string[] = [];
  const styles: string[] = [];
  for (const [name, value] of Object.entries(props ?? {})) {
    if (name === "class" || name === "className") {
      if (typeof value === "string") classes.push(...value.split(/\s+/).filter(Boolean));
    } else if (name === "style") styles.push(...declarations(value).map(([one]) => one));
    else if (value !== false && value !== null && value !== undefined && typeof value !== "function" && typeof value !== "object") attributes.push(name);
  }
  // (What the element had of its own, not by an earlier call, is not taken as applied: never taken off after)
  const ours = classes.filter((name) => !element.classList.contains(name) || !!before?.classes.includes(name));
  const ownAttributes = attributes.filter((name) => !element.hasAttribute(name) || !!before?.attributes.includes(name));
  const ownStyles = styles.filter((name) => !(element as HTMLElement).style?.getPropertyValue(name) || !!before?.styles.includes(name));
  if (before) {
    for (const name of before.attributes) if (!attributes.includes(name)) element.removeAttribute(name);
    for (const name of before.classes) if (!classes.includes(name)) element.classList.remove(name);
    for (const name of before.styles) if (!styles.includes(name)) (element as HTMLElement).style?.removeProperty(name);
  }
  for (const name of attributes) {
    const value = props[name];
    element.setAttribute(name, value === true ? "" : String(value));
  }
  if (classes.length) element.classList.add(...classes);
  for (const [name, value] of declarations(props?.style)) (element as HTMLElement).style?.setProperty(name, value);
  applied.set(element, { attributes: ownAttributes, classes: ours, styles: ownStyles });
}

// The 2.x helpers gone in 3.0, each throwing the guide's message as it is read (through 3.x; removed in 4.0)
export const GONE_HELPERS = ["editValue", "valueNodes", "fieldNodes"] as const;

/** Why a 2.x helper read is gone */
export const goneMessage = (name: string) => `HELPERS.${name} is gone in Silverware Database 3.0: see "Moving a view to 3.0" in its library page`;

/**
 * The kit, `VERSION` Silverware Database's (src/version.ts, given by the entry: views import nothing of the root): the
 * 2.x helpers gone as getters, not enumerable, that throw as they are read (a module spreading the kit reads none)
 */
export function viewKit(version: string) {
  const kit = {
    // Preact (the core's): what a view draws with
    h,
    Fragment,
    createContext,
    useState,
    useReducer,
    useRef,
    useEffect,
    useLayoutEffect,
    useMemo,
    useCallback,
    useId,
    useContext,
    signal,
    computed,
    batch,
    untracked,
    useSignal,
    useComputed,
    useSignalEffect,
    // The built-in views' parts
    Value,
    Field,
    Pill,
    ValueEditor,
    LoadMore,
    NAME,
    shownValue,
    toggle,
    fieldShown,
    hasEditor,
    isRefused,
    memo,
    OWN_SCROLL,
    applyItemProps,
    VERSION: version,
  };
  for (const name of GONE_HELPERS)
    Object.defineProperty(kit, name, {
      enumerable: false,
      get() {
        throw new Error(goneMessage(name));
      },
    });
  return Object.freeze(kit);
}
