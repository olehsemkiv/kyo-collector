import Link from "next/link";

export default function UserGroupNotFound() {
  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-semibold text-zinc-900">Гурт або користувача не знайдено</h1>
      <Link href="/catalog" className="text-sm text-zinc-600 underline">
        До каталогу
      </Link>
    </div>
  );
}
