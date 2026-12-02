export type GroupKind = "group" | "solo";

export type Group = {
  id: string;
  name: string;
  kind: GroupKind;
  created_by: string | null;
  created_at: string;
};

export type Member = {
  id: string;
  group_id: string;
  name: string;
  photo_path: string | null;
  created_by: string | null;
};

export type Album = {
  id: string;
  group_id: string;
  title: string;
  year: number | null;
  /** ISO YYYY-MM-DD; впливає лише на сортування, в інтерфейсі показуємо рік. */
  release_date: string | null;
  cover_path: string | null;
  created_by: string | null;
};

export type Tag = {
  id: string;
  name: string;
  is_system: boolean;
  created_by: string | null;
};
