"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { authErrorMessage } from "@/lib/auth/errors";
import { safeNextPath } from "@/lib/auth/redirect";

export function LoginForm() {
  const searchParams = useSearchParams();
  const message = authErrorMessage(searchParams.get("error"));
  const next = safeNextPath(searchParams.get("next"));
  const [pending, setPending] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);

  async function signIn() {
    setPending(true);
    setSignInError(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
        queryParams: { prompt: "select_account" },
      },
    });
    if (error) {
      setSignInError(authErrorMessage("auth_failed"));
      setPending(false);
    }
  }

  const shown = signInError ?? message;

  return (
    <div className="space-y-4">
      {shown && (
        <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">
          {shown}
        </p>
      )}
      <button
        type="button"
        onClick={signIn}
        disabled={pending}
        className="w-full rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
      >
        {pending ? "Перенаправлення…" : "Увійти через Google"}
      </button>
    </div>
  );
}
