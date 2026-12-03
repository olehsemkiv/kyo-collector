"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { inputClasses, labelClasses } from "@/components/ui/form-controls";
import type { Profile } from "@/lib/types/profile";
import { updateProfile, type ProfileFormState } from "./actions";

const initialState: ProfileFormState = { status: "idle" };

export function ProfileForm({ profile }: { profile: Profile }) {
  const [state, formAction, pending] = useActionState(updateProfile, initialState);

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label htmlFor="displayName" className={labelClasses}>
          Ім’я
        </label>
        <input
          id="displayName"
          name="displayName"
          defaultValue={profile.display_name}
          maxLength={50}
          required
          className={inputClasses}
        />
        {state.errors?.displayName && (
          <p className="mt-1.5 text-sm text-danger-ink">{state.errors.displayName}</p>
        )}
      </div>
      <div>
        <label htmlFor="username" className={labelClasses}>
          Username
        </label>
        <input
          id="username"
          name="username"
          defaultValue={profile.username}
          required
          autoCapitalize="none"
          autoCorrect="off"
          className={inputClasses}
        />
        {state.errors?.username && (
          <p className="mt-1.5 text-sm text-danger-ink">{state.errors.username}</p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Збереження…" : "Зберегти"}
        </Button>
        {state.status === "success" && (
          <InlineAlert tone="success">
            {state.message}
          </InlineAlert>
        )}
        {state.status === "error" && state.message && (
          <InlineAlert tone="danger">{state.message}</InlineAlert>
        )}
      </div>
    </form>
  );
}
