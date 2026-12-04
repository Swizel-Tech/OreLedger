"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import type { FormState } from "@/lib/types";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

/**
 * Runs a server action from a form without clearing what the user typed when
 * the action reports an error. On success, `onSuccess` runs (e.g. to reset the form).
 */
export function useFormAction(fn: Action, onSuccess?: () => void) {
  const [state, dispatch, pending] = useActionState<FormState, FormData>(async (prev, formData) => {
    const result = await fn(prev, formData);
    if (result?.ok) onSuccess?.();
    return result;
  }, {});

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => dispatch(formData));
  }

  return { state, pending, onSubmit };
}
