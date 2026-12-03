"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { authErrorMessage } from "@/lib/auth/errors";
import { safeNextPath } from "@/lib/auth/redirect";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";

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
      {shown && <InlineAlert tone="danger">{shown}</InlineAlert>}
      <Button type="button" onClick={signIn} disabled={pending} className="w-full">
        {pending ? "Перенаправлення…" : "Увійти через Google"}
      </Button>
    </div>
  );
}
