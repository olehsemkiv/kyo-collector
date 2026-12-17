import type { CollectionStatus } from "@/lib/collection/status";
import type { GroupKind } from "@/lib/types/catalog";
import type { TemplateRule } from "@/lib/templates/rule";

export type TemplateKind = "manual" | "dynamic";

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
  /** Етап 24: `dynamic` — правило замість списку карток. */
  kind: TemplateKind;
  rule_group_id: string | null;
  rule_group_name: string | null;
  /** Динамічний темплейт, гурт якого видалено з каталогу. */
  rule_missing: boolean;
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

/** Рядок `template_rule_items`: картка за правилом + дані альбому для розділів. */
export type RuleItem = {
  card_id: string;
  caption: string;
  image_path: string;
  group_id: string;
  group_name: string;
  group_kind: GroupKind;
  member_id: string | null;
  member_name: string | null;
  album_id: string | null;
  album_title: string | null;
  status: CollectionStatus | null;
  member_ids: string[];
  member_names: string | null;
  album_year: number | null;
  album_release_date: string | null;
  album_cover_path: string | null;
  /** Скільки карток підходить усього (до обрізання `p_limit`). */
  matched_total: number;
};

export type TemplateDetail = {
  id: string;
  title: string;
  description: string | null;
  created_by: string;
  updated_at: string;
  author: { id: string; username: string; display_name: string; avatar_url: string | null };
  sections: TemplateSection[];
  kind: TemplateKind;
  /** Правило динамічного темплейту; для звичайного — null. */
  rule: TemplateRule | null;
};
