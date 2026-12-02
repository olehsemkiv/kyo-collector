import Link from "next/link";
import { requireUser } from "@/lib/auth/dal";
import { CARDS_LIMIT, listMyCards } from "@/lib/cards/queries";
import { CardImage } from "@/components/card-image";

export async function CardsGrid() {
  const user = await requireUser();
  const cards = await listMyCards(user.id);

  if (cards.length === 0) {
    return (
      <div className="space-y-2 text-sm text-zinc-600">
        <p>Карток ще немає</p>
        <Link href="/cards/new" className="underline">
          Додати першу картку
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
    {cards.length >= CARDS_LIMIT && (
      <p className="text-sm text-zinc-500">Показано останні {CARDS_LIMIT} карток</p>
    )}
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
      {cards.map((c) => (
        <li key={c.id} className="min-w-0">
          <Link href={`/cards/${c.id}`} className="group block space-y-2">
            <div className="relative">
              <CardImage
                path={c.image_path}
                alt={c.caption}
                fit="cover"
                sizes="(min-width:1024px) 20vw, (min-width:640px) 33vw, 50vw"
              />
              {c.quantity > 1 && (
                <span className="absolute right-1 top-1 rounded-full bg-zinc-900/80 px-2 py-0.5 text-xs font-medium text-white">
                  ×{c.quantity}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-zinc-900 group-hover:underline">
                {c.caption}
              </p>
              <p className="truncate text-xs text-zinc-500">
                {c.group.name}
                {c.member ? ` · ${c.member.name}` : ""}
              </p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
    </div>
  );
}
