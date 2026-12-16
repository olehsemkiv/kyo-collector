import type { GroupKind } from "@/lib/types/catalog";
import type { CollectionStatus } from "@/lib/collection/status";

/** Картка спільного каталогу. `created_by` — автор (редагує/видаляє лише він). */
export type CardRow = {
  id: string;
  created_by: string;
  group_id: string;
  member_id: string | null;
  album_id: string | null;
  caption: string;
  image_path: string;
  created_at: string;
  updated_at: string;
};

/** Особистий запис колекції: картка каталогу + статус + кількість + нотатка. */
export type CollectionItem = {
  user_id: string;
  card_id: string;
  status: CollectionStatus;
  quantity: number;
  note: string | null;
  /** Момент додавання у вітрину (null — не у вітрині). */
  featured_at: string | null;
  added_at: string;
  updated_at: string;
};

/** Учасниця картки (id + ім'я). */
export type CardMember = { id: string; name: string };

export type CardListItem = {
  id: string;
  caption: string;
  image_path: string;
  quantity: number;
  created_at: string;
  /** Статус запису колекції (у колекції — власника колекції). */
  status: CollectionStatus | null;
  group: { id: string; name: string; kind: GroupKind };
  /** Учасниці за алфавітом: [] — уся група, 1 — одна учасниця, 2+ — юніт-картка. */
  members: CardMember[];
  album_title: string | null;
  /** Картка у вітрині власника колекції (у каталозі — відсутнє). */
  featured?: boolean;
};

export type CardDetail = CardRow & {
  group: { id: string; name: string; kind: GroupKind };
  /** Учасниці за алфавітом: [] — уся група, 1 — одна, 2+ — юніт-картка. */
  members: CardMember[];
  album: {
    id: string;
    title: string;
    year: number | null;
    release_date: string | null;
  } | null;
  tags: { id: string; name: string }[];
  author: { id: string; username: string; display_name: string; avatar_url: string | null };
};

/** Картка в колекції власника + альбом (для групування на сторінці гурту). */
export type GroupCard = CardListItem & { album_id: string | null; tag_ids: string[] };
