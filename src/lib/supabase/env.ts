export function getSupabaseEnv(): { url: string; publishableKey: string } {
  // Звернення до process.env.NEXT_PUBLIC_* має бути прямим, щоб Next підставив значення в клієнтський бандл.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) {
    throw new Error(
      "Не задано NEXT_PUBLIC_SUPABASE_URL або NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (див. .env.example)",
    );
  }
  return { url, publishableKey };
}
