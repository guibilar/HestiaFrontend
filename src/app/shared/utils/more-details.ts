import { Signal, WritableSignal, effect, signal, untracked } from '@angular/core';
import { FormGroup } from '@angular/forms';

/**
 * Whether the "More details" part of a form is open. It opens by itself when one of its fields (`keys`) has a value
 * (other than its usual one, in `usual`), or is not valid: nothing that matters stays hidden. Call it in an injection
 * context, for example a component field.
 */
export function moreDetails(
  form: Signal<FormGroup>,
  keys: readonly string[],
  usual: Record<string, unknown> = {},
): WritableSignal<boolean> {
  const open = signal(false);
  effect((onCleanup) => {
    const group = form();
    const controls = keys.map((key) => [key, group.get(key)!] as const);
    const filled = controls.some(
      ([key, { value }]) => value !== null && value !== '' && value !== usual[key],
    );
    const invalid = () => controls.some(([, control]) => control.invalid);
    untracked(() => open.set(filled || invalid()));
    const subscription = group.events.subscribe(() => {
      if (invalid()) open.set(true);
    });
    onCleanup(() => subscription.unsubscribe());
  });
  return open;
}
