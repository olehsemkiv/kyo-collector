import { InlineAlert } from "@/components/ui/inline-alert";
import { Panel } from "@/components/ui/panel";
import { Star } from "lucide-react";
import type { CardListItem } from "@/lib/types/card";
import { ShowcaseEmpty } from "./showcase-empty";
import { ShowcaseStage } from "./showcase-stage";

/** Вітрина профілю: до 12 карток із зірочкою. Порожню вітрину друга не показуємо. */
export function ShowcaseSection({
  items,
  error,
  isOwner,
  fromUsername,
}: {
  items: CardListItem[];
  error: boolean;
  isOwner: boolean;
  fromUsername?: string;
}) {
  if (error) {
    return (
      <Panel icon={Star} title="Вітрина">
        <InlineAlert tone="danger">
          Не вдалося завантажити вітрину. Спробуйте оновити сторінку.
        </InlineAlert>
      </Panel>
    );
  }
  if (items.length === 0) return isOwner ? <ShowcaseEmpty /> : null;
  return (
    <ShowcaseStage
      items={items}
      isOwner={isOwner}
      fromUsername={fromUsername}
    />
  );
}
