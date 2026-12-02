import type { GroupKind } from "@/lib/types/catalog";

export type CardRow = {
  id: string;
  owner_id: string;
  group_id: string;
  member_id: string | null;
  album_id: string | null;
  caption: string;
  image_path: string;
  quantity: number;
  note: string | null;
  created_at: string;
  updated_at: string;
};

export type CardListItem = {
  id: string;
  caption: string;
  image_path: string;
  quantity: number;
  created_at: string;
  group: { id: string; name: string; kind: GroupKind };
  member: { id: string; name: string } | null;
  album_title: string | null;
};

export type CardDetail = CardRow & {
  group: { id: string; name: string; kind: GroupKind };
  member: { id: string; name: string } | null;
  album: {
    id: string;
    title: string;
    year: number | null;
    release_date: string | null;
  } | null;
  tags: { id: string; name: string }[];
  owner: { id: string; username: string; display_name: string; avatar_url: string | null };
};
