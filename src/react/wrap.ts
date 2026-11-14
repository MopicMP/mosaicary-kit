/**
 * One React component for one of the package's elements, the same in React 18 and 19.
 *
 * React 18 passes everything to a custom element as an attribute and listens to none of its own
 * events: a skin given as `skin={skin}` arrives as the text "[object Object]" and `mosaicary-pick`
 * is never heard, without an error. React 19 does both, but only where it can tell a property from
 * an attribute. So the component does it itself: values that are objects go on the element as
 * properties, the element's events are listened to on the element, on-off attributes are added or
 * removed, and everything else is an attribute as React would make it.
 */

import { createElement, forwardRef, useCallback, useEffect, useLayoutEffect, useRef, version, type ForwardRefExoticComponent, type HTMLAttributes, type PropsWithoutRef, type Ref, type RefAttributes } from 'react';

/** How an element takes its props. */
export interface Shape {
  /** Given as properties: objects, and anything set again without drawing the element anew. */
  properties?: readonly string[];
  /** A prop's name and the event it listens to: `onPick` → `mosaicary-pick`. */
  events?: Readonly<Record<string, string>>;
  /** On-off attributes: present when true, absent when false. */
  flags?: readonly string[];
}

/** Before the browser paints, where there is one; on a server, never (and without React's warning). */
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** React 18 and older write `className` on a custom element as an attribute named "classname". */
const OLD_REACT = Number(version.split('.')[0]) < 19;

export type ElementProps<E extends HTMLElement, Own> = Own & Omit<HTMLAttributes<E>, keyof Own>;
export type ElementComponent<E extends HTMLElement, Own> = ForwardRefExoticComponent<PropsWithoutRef<ElementProps<E, Own>> & RefAttributes<E>>;

export function wrap<E extends HTMLElement, Own extends object>(tag: string, shape: Shape, displayName: string): ElementComponent<E, Own> {
  const properties = new Set(shape.properties ?? []);
  const flags = new Set(shape.flags ?? []);
  const events = shape.events ?? {};

  const component = forwardRef<E, ElementProps<E, Own>>((props, ref) => {
    const element = useRef<E | null>(null);
    /** What each property was last given, since some (`skin`, `build`) can be set but not read back. */
    const given = useRef(new Map<string, unknown>());
    const attributes: Record<string, unknown> = {};
    const values: [string, unknown][] = [];
    const handlers: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(props as Record<string, unknown>)) {
      if (properties.has(key)) values.push([key, value]);
      else if (key in events) handlers[events[key]!] = value;
      else if (flags.has(key)) { if (value) attributes[key] = ''; }
      else if (key === 'className' && OLD_REACT) attributes.class = value;
      else attributes[key] = value;
    }

    useBeforePaint(() => {
      const node = element.current as unknown as Record<string, unknown> | null;
      if (!node) return;
      for (const [key, value] of values) {
        if (given.current.has(key) && Object.is(given.current.get(key), value)) continue;
        given.current.set(key, value);
        if (value !== undefined) node[key] = value;
      }
    });

    // Listened to once; each event calls the handler of the latest render.
    const latest = useRef(handlers);
    latest.current = handlers;
    useEffect(() => {
      const node = element.current;
      if (!node) return;
      const off = Object.values(events).map((type) => {
        const heard = (event: Event) => (latest.current[type] as ((event: Event) => void) | undefined)?.(event);
        node.addEventListener(type, heard);
        return () => node.removeEventListener(type, heard);
      });
      return () => off.forEach((one) => one());
    }, []);

    const setRef = useCallback((node: E | null) => {
      element.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) (ref as { current: E | null }).current = node;
    }, [ref]);

    return createElement(tag, { ...attributes, ref: setRef as Ref<E> });
  });
  component.displayName = displayName;
  return component as unknown as ElementComponent<E, Own>;
}
