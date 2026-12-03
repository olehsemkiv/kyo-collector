import Link from "next/link";

export default function TemplateNotFound() {
  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-semibold text-zinc-900">Темплейт не знайдено</h1>
      <Link href="/templates" className="text-sm text-zinc-600 underline">
        До моїх темплейтів
      </Link>
    </div>
  );
}
