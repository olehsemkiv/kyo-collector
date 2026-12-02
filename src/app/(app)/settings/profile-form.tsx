"use client";

import { useActionState } from "react";
import type { Profile } from "@/lib/types/profile";
import { updateProfile, type ProfileFormState } from "./actions";

const initialState: ProfileFormState = { status: "idle" };

export function ProfileForm({ profile }: { profile: Profile }) {
  const [state, formAction, pending] = useActionState(updateProfile, initialState);

  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-1">
        <label htmlFor="displayName" className="text-sm font-medium text-zinc-700">
          Ім&apos;я
        </label>
        <input
          id="displayName"
          name="displayName"
          defaultValue={profile.display_name}
          maxLength={50}
          required
          className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
        />
        {state.errors?.displayName && (
          <p className="text-sm text-red-600">{state.errors.displayName}</p>
        )}
      </div>
      <div className="space-y-1">
        <label htmlFor="username" className="text-sm font-medium text-zinc-700">
          Username
        </label>
        <input
          id="username"
          name="username"
          defaultValue={profile.username}
          required
          autoCapitalize="none"
          autoCorrect="off"
          className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
        />
        {state.errors?.username && (
          <p className="text-sm text-red-600">{state.errors.username}</p>
        )}
      </div>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
        >
          {pending ? "Збереження…" : "Зберегти"}
        </button>
        {state.status === "success" && (
          <span className="text-sm text-green-700">{state.message}</span>
        )}
        {state.status === "error" && state.message && (
          <span className="text-sm text-red-600">{state.message}</span>
        )}
      </div>
    </form>
  );
}
