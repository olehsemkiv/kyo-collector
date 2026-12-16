import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { groupImagePath } from "@/lib/groups/group-image";
import type { Album, Group, GroupKind, Member, Tag } from "@/lib/types/catalog";

export const listGroups = cache(async (): Promise<Group[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("groups")
    .select("id, name, kind, photo_path, created_by, created_at")
    .order("name")
    .returns<Group[]>();
  if (error) console.error("listGroups failed", error);
  return data ?? [];
});

export const listTags = cache(async (): Promise<Tag[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tags")
    .select("id, name, is_system, created_by")
    .order("name")
    .returns<Tag[]>();
  if (error) console.error("listTags failed", error);
  return data ?? [];
});

export type GroupWithChildren = {
  group: Group;
  members: Member[];
  albums: Album[];
};

export const getGroupWithChildren = cache(
  async (groupId: string): Promise<GroupWithChildren | null> => {
    const supabase = await createClient();
    const [groupRes, membersRes, albumsRes] = await Promise.all([
      supabase
        .from("groups")
        .select("id, name, kind, photo_path, created_by, created_at")
        .eq("id", groupId)
        .maybeSingle<Group>(),
      supabase
        .from("members")
        .select("id, group_id, name, photo_path, created_by")
        .eq("group_id", groupId)
        .order("name")
        .returns<Member[]>(),
      supabase
        .from("albums")
        .select("id, group_id, title, year, release_date, cover_path, cover_color, created_by, created_at")
        .eq("group_id", groupId)
        .order("year", { ascending: false, nullsFirst: false })
        .order("release_date", { ascending: false, nullsFirst: false })
        .order("title")
        .returns<Album[]>(),
    ]);
    if (groupRes.error) console.error("getGroupWithChildren failed", groupRes.error);
    if (membersRes.error) console.error("members query failed", membersRes.error);
    if (albumsRes.error) console.error("albums query failed", albumsRes.error);
    if (!groupRes.data) return null;
    return {
      group: groupRes.data,
      members: membersRes.data ?? [],
      albums: albumsRes.data ?? [],
    };
  },
);

export const listAllMembers = cache(async (): Promise<Member[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("members")
    .select("id, group_id, name, photo_path, created_by")
    .order("name")
    .returns<Member[]>();
  if (error) console.error("listAllMembers failed", error);
  return data ?? [];
});

export const listAllAlbums = cache(async (): Promise<Album[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("albums")
    .select("id, group_id, title, year, release_date, cover_path, cover_color, created_by, created_at")
    .order("year", { ascending: false, nullsFirst: false })
    .order("release_date", { ascending: false, nullsFirst: false })
    .order("title")
    .returns<Album[]>();
  if (error) console.error("listAllAlbums failed", error);
  return data ?? [];
});

export type GroupBasic = {
  id: string;
  name: string;
  kind: GroupKind;
  /** Фото в шапці: соло — фото учасниці; гурт — власне фото, інакше найновіша обкладинка (`groupImagePath`). */
  image_path: string | null;
};

export const getGroupBasic = cache(
  async (groupId: string): Promise<GroupBasic | null> => {
    const supabase = await createClient();
    const { data: row, error } = await supabase
      .from("groups")
      .select(
        "id, name, kind, photo_path, members(group_id, photo_path), albums(id, group_id, cover_path, release_date, created_at)",
      )
      .eq("id", groupId)
      .maybeSingle<{
        id: string;
        name: string;
        kind: GroupKind;
        photo_path: string | null;
        members: { group_id: string; photo_path: string | null }[];
        albums: Pick<Album, "id" | "group_id" | "cover_path" | "release_date" | "created_at">[];
      }>();
    const data: GroupBasic | null = row
      ? {
          id: row.id,
          name: row.name,
          kind: row.kind,
          image_path: groupImagePath(
            { id: row.id, kind: row.kind, photo_path: row.photo_path },
            row.members,
            row.albums,
          ),
        }
      : null;
    if (error) {
      console.error("getGroupBasic failed", error);
      throw new Error("Не вдалося завантажити групу");
    }
    return data;
  },
);
