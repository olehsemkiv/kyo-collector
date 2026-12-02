import Link from "next/link";

export default function CardNotFound() {
  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-semibold text-zinc-900">Картку не знайдено</h1>
      <Link href="/cards" className="text-sm text-zinc-600 underline">
        До моїх карток
      </Link>
    </div>
  );
}
