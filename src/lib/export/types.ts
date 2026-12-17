/** Типи сирих рядків таблиць (лише потрібні колонки; email серед них немає) і формату експорту. */

export type RawProfile = {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  favorite_member_id: string | null;
  favorite_album_id: string | null;
};

export type RawGroup = {
  id: string;
  name: string;
  kind: "group" | "solo";
  photo_path: string | null;
  created_by: string | null;
  created_at: string;
};

export type RawMember = {
  id: string;
  group_id: string;
  name: string;
  photo_path: string | null;
  created_by: string | null;
  created_at: string;
};

export type RawAlbum = {
  id: string;
  group_id: string;
  title: string;
  year: number | null;
  release_date: string | null;
  cover_path: string | null;
  cover_color: string | null;
  created_by: string | null;
  created_at: string;
};

export type RawTag = {
  id: string;
  name: string;
  is_system: boolean;
  created_by: string | null;
  created_at: string;
};

export type RawCard = {
  id: string;
  owner_id: string;
  group_id: string;
  member_id: string | null;
  album_id: string | null;
  caption: string;
  image_path: string;
  created_at: string;
  updated_at: string;
};

export type RawCardTag = { card_id: string; tag_id: string };
export type RawCardMember = { card_id: string; member_id: string };

export type RawCollectionItem = {
  user_id: string;
  card_id: string;
  status: "have" | "shipping" | "wishlist";
  quantity: number;
  note: string | null;
  added_at: string;
  featured_at: string | null;
};

export type RawTemplate = {
  id: string;
  title: string;
  description: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  kind: "manual" | "dynamic";
  rule_group_id: string | null;
  rule_member_ids: string[];
  rule_album_ids: string[];
  rule_album_none: boolean;
  rule_exclude_album_ids: string[];
  rule_exclude_album_none: boolean;
  rule_tag_ids: string[];
  rule_exclude_tag_ids: string[];
};

export type RawTemplateSection = {
  id: string;
  template_id: string;
  title: string;
  position: number;
  album_id: string | null;
};

export type RawTemplateCard = {
  template_id: string;
  section_id: string;
  card_id: string;
  position: number;
};

export type RawTemplateSave = { user_id: string; template_id: string };

export type ExportRaw = {
  profiles: RawProfile[];
  groups: RawGroup[];
  members: RawMember[];
  albums: RawAlbum[];
  tags: RawTag[];
  cards: RawCard[];
  cardTags: RawCardTag[];
  cardMembers: RawCardMember[];
  collectionItems: RawCollectionItem[];
  templates: RawTemplate[];
  templateSections: RawTemplateSection[];
  templateCards: RawTemplateCard[];
  templateSaves: RawTemplateSave[];
};

/** Фото, яке треба завантажити й покласти в ZIP за шляхом `path`. */
export type PhotoJob = { url: string; path: string };

export type MissingPhoto = { path: string; url: string; reason: string };

export type ExportCounts = {
  profiles: number;
  groups: number;
  members: number;
  albums: number;
  tags: number;
  cards: number;
  collectionItems: number;
  templates: number;
  photos: number;
};

export type ExportManifest = {
  format: "kyo-collector-export";
  version: 1;
  exportedAt: string;
  exportedBy: string | null;
  counts: ExportCounts;
  warnings: string[];
  missingPhotos: MissingPhoto[];
};

export type BuildOptions = {
  /** Базовий URL проєкту Supabase (для публічних URL фото). */
  supabaseUrl: string;
  exportedAt: Date;
  /** Username того, хто експортує (не email). */
  exportedBy: string | null;
};

export type BuildResult = {
  /** Текстові файли архіву (JSON, CSV, README), шлях → вміст. manifest.json додається окремо. */
  files: Record<string, string>;
  photos: PhotoJob[];
  warnings: string[];
  manifest: ExportManifest;
};
