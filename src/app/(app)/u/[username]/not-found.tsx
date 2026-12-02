import Link from "next/link";

export default function ProfileNotFound() {
  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-semibold text-zinc-900">Користувача не знайдено</h1>
      <Link href="/" className="text-sm text-zinc-600 underline">
        На головну
      </Link>
    </div>
  );
}
