import type { CollectionStatus } from "@/lib/collection/status";
import type { GroupKind } from "@/lib/types/catalog";

export type TemplateScope = "mine" | "all";

/** Рядок `template_list`. */
export type TemplateSummary = {
  id: string;
  title: string;
  description: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  author_username: string;
  author_display_name: string;
  author_avatar_url: string | null;
  sections: number;
  total: number;
  have: number;
  shipping: number;
  cover_paths: string[];
  owner_saved_at: string | null;
  saves_count: number;
  viewer_is_author: boolean;
  viewer_saved: boolean;
};

export type TemplateSection = {
  id: string;
  title: string;
  position: number;
  album: { id: string; title: string; year: number | null; cover_path: string | null } | null;
};

/** Рядок `template_items`. */
export type TemplateItem = {
  section_id: string;
  position: number;
  card_id: string;
  caption: string;
  image_path: string;
  group_id: string;
  group_name: string;
  group_kind: GroupKind;
  member_id: string | null;
  member_name: string | null;
  /** Учасниці за алфавітом (юніт — 2+); [] — уся група. */
  member_ids: string[];
  /** «Yeji, Yuna»; null — уся група. */
  member_names: string | null;
  album_id: string | null;
  album_title: string | null;
  status: CollectionStatus | null;
};

export type TemplateDetail = {
  id: string;
  title: string;
  description: string | null;
  created_by: string;
  updated_at: string;
  author: { id: string; username: string; display_name: string; avatar_url: string | null };
  sections: TemplateSection[];
};
