"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { askConfirm, type ConfirmOptions } from "@/components/confirm";
import type { FormState } from "@/lib/types";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;
type Confirm = ConfirmOptions | ((formData: FormData) => ConfirmOptions | null);

/**
 * Runs a server action from a form without clearing what the user typed when
 * the action reports an error. On success, `onSuccess` runs (e.g. to reset the form).
 * With `confirm`, the "Are you sure?" pop-up comes first and nothing is sent unless Yes is pressed.
 */
export function useFormAction(fn: Action, onSuccess?: () => void, confirm?: Confirm) {
  const [state, dispatch, pending] = useActionState<FormState, FormData>(async (prev, formData) => {
    const result = await fn(prev, formData);
    if (result?.ok) onSuccess?.();
    return result;
  }, {});

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const question = typeof confirm === "function" ? confirm(formData) : confirm;
    if (question && !(await askConfirm(question))) return;
    startTransition(() => dispatch(formData));
  }

  return { state, pending, onSubmit };
}
