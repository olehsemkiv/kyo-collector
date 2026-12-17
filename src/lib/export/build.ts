import { cardPublicUrl } from "@/lib/cards/storage";
import { catalogPublicUrl } from "@/lib/catalog/images";
import { storagePathFromPublicUrl } from "@/lib/profile/avatar";
import { memberLabel, sortMembers } from "@/lib/catalog/display";
import { toCsv } from "./csv";
import {
  collectionCsvPath,
  PathRegistry,
  photoPathForAlbum,
  photoPathForAvatar,
  photoPathForCard,
  photoPathForGroup,
  photoPathForMember,
  NO_ALBUM_FOLDER,
} from "./file-names";
import { buildReadme, STATUS_LABELS } from "./readme";
import type {
  BuildOptions,
  BuildResult,
  ExportManifest,
  ExportRaw,
  PhotoJob,
  RawTemplate,
} from "./types";

type Ref = { id: string; name: string };

const AVATAR_BUCKET_URL = (base: string, path: string) =>
  `${base.replace(/\/+$/, "")}/storage/v1/object/public/avatars/${path}`;

function json(value: unknown): string {
  return JSON.stringify(value, null, 2) + "\n";
}

function byId<T extends { id: string }>(rows: readonly T[]): Map<string, T> {
  return new Map(rows.map((r) => [r.id, r]));
}

function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Чиста функція: сирі рядки таблиць → файли архіву (JSON/CSV/README) + список фото.
 * Копіюються лише дозволені поля (allowlist), тож email чи Google-URL аватара сюди не потраплять.
 */
export function buildExport(raw: ExportRaw, options: BuildOptions): BuildResult {
  const warnings: string[] = [];
  const warn = (msg: string) => {
    if (!warnings.includes(msg)) warnings.push(msg);
  };
  const registry = new PathRegistry();
  const photos: PhotoJob[] = [];
  const addPhoto = (url: string, path: string): string => {
    const final = registry.claim(path);
    photos.push({ url, path: final });
    return final;
  };

  const profiles = byId(raw.profiles);
  const groups = byId(raw.groups);
  const members = byId(raw.members);
  const albums = byId(raw.albums);
  const tags = byId(raw.tags);
  const cards = byId(raw.cards);
  const username = (id: string | null): string | null => {
    if (!id) return null;
    const p = profiles.get(id);
    if (!p) {
      warn(`Невідомий користувач ${id}`);
      return null;
    }
    return p.username;
  };
  const groupName = (id: string): string | null => {
    const g = groups.get(id);
    if (!g) warn(`Невідомий гурт ${id}`);
    return g?.name ?? null;
  };

  // ---------- Каталог ----------
  const sortedGroups = [...raw.groups].sort((a, b) => a.name.localeCompare(b.name, "uk") || cmp(a.id, b.id));
  const groupsOut = sortedGroups.map((g) => ({
    id: g.id,
    name: g.name,
    kind: g.kind,
    createdBy: username(g.created_by),
    createdAt: g.created_at,
    photo: g.photo_path
      ? addPhoto(
          catalogPublicUrl(options.supabaseUrl, g.photo_path),
          photoPathForGroup({ id: g.id, name: g.name, photoPath: g.photo_path }),
        )
      : null,
  }));

  const membersOut = [...raw.members]
    .sort((a, b) => a.name.localeCompare(b.name, "uk") || cmp(a.id, b.id))
    .map((m) => {
      const gName = groupName(m.group_id);
      return {
        id: m.id,
        groupId: m.group_id,
        groupName: gName,
        name: m.name,
        createdBy: username(m.created_by),
        createdAt: m.created_at,
        photo: m.photo_path
          ? addPhoto(
              catalogPublicUrl(options.supabaseUrl, m.photo_path),
              photoPathForMember({
                id: m.id,
                groupName: gName ?? "Без гурту",
                name: m.name,
                photoPath: m.photo_path,
              }),
            )
          : null,
      };
    });

  const albumsOut = [...raw.albums]
    .sort((a, b) => (b.release_date ?? "").localeCompare(a.release_date ?? "") || cmp(a.id, b.id))
    .map((a) => {
      const gName = groupName(a.group_id);
      return {
        id: a.id,
        groupId: a.group_id,
        groupName: gName,
        title: a.title,
        year: a.year,
        releaseDate: a.release_date,
        coverColor: a.cover_color,
        createdBy: username(a.created_by),
        createdAt: a.created_at,
        photo: a.cover_path
          ? addPhoto(
              catalogPublicUrl(options.supabaseUrl, a.cover_path),
              photoPathForAlbum({
                id: a.id,
                groupName: gName ?? "Без гурту",
                title: a.title,
                coverPath: a.cover_path,
              }),
            )
          : null,
      };
    });

  const tagsOut = [...raw.tags]
    .sort((a, b) => a.name.localeCompare(b.name, "uk") || cmp(a.id, b.id))
    .map((t) => ({ id: t.id, name: t.name, isSystem: t.is_system, createdAt: t.created_at }));

  // ---------- Картки ----------
  const tagsByCard = new Map<string, Ref[]>();
  for (const ct of raw.cardTags) {
    const tag = tags.get(ct.tag_id);
    if (!tag) {
      warn(`Тег ${ct.tag_id} (картка ${ct.card_id}) не знайдено`);
      continue;
    }
    const list = tagsByCard.get(ct.card_id) ?? [];
    list.push({ id: tag.id, name: tag.name });
    tagsByCard.set(ct.card_id, list);
  }
  const unitMembersByCard = new Map<string, Ref[]>();
  for (const cm of raw.cardMembers) {
    const m = members.get(cm.member_id);
    if (!m) {
      warn(`Учасницю ${cm.member_id} (картка ${cm.card_id}) не знайдено`);
      continue;
    }
    const list = unitMembersByCard.get(cm.card_id) ?? [];
    list.push({ id: m.id, name: m.name });
    unitMembersByCard.set(cm.card_id, list);
  }

  const cardInfo = new Map<
    string,
    { groupName: string | null; albumTitle: string | null; members: Ref[]; label: string | null; tags: Ref[]; photo: string }
  >();
  const cardsOut = [...raw.cards]
    .sort((a, b) => cmp(a.created_at, b.created_at) || cmp(a.id, b.id))
    .map((c) => {
      const gName = groupName(c.group_id);
      let albumTitle: string | null = null;
      if (c.album_id) {
        const album = albums.get(c.album_id);
        if (!album) warn(`Альбом ${c.album_id} (картка ${c.id}) не знайдено`);
        albumTitle = album?.title ?? null;
      }
      let cardMembers: Ref[] = [];
      if (c.member_id) {
        const m = members.get(c.member_id);
        if (!m) warn(`Учасницю ${c.member_id} (картка ${c.id}) не знайдено`);
        else cardMembers = [{ id: m.id, name: m.name }];
      } else {
        cardMembers = unitMembersByCard.get(c.id) ?? [];
      }
      cardMembers = sortMembers(cardMembers);
      const label = memberLabel(cardMembers);
      const cardTags = (tagsByCard.get(c.id) ?? []).sort(
        (a, b) => a.name.localeCompare(b.name, "uk") || cmp(a.id, b.id),
      );
      const photo = addPhoto(
        cardPublicUrl(options.supabaseUrl, c.image_path),
        photoPathForCard({
          id: c.id,
          groupName: gName ?? "Без гурту",
          albumTitle: c.album_id ? (albumTitle ?? NO_ALBUM_FOLDER) : null,
          memberLabel: label,
          caption: c.caption,
          imagePath: c.image_path,
        }),
      );
      cardInfo.set(c.id, { groupName: gName, albumTitle, members: cardMembers, label, tags: cardTags, photo });
      return {
        id: c.id,
        group: { id: c.group_id, name: gName },
        album: c.album_id ? { id: c.album_id, title: albumTitle } : null,
        members: cardMembers,
        memberLabel: label ?? "Уся група",
        tags: cardTags,
        caption: c.caption,
        createdBy: username(c.owner_id),
        createdAt: c.created_at,
        photo,
      };
    });

  // ---------- Профілі ----------
  const sortedProfiles = [...raw.profiles].sort((a, b) => cmp(a.username, b.username));
  const profilesOut = sortedProfiles.map((p) => {
    let avatar: string | null = null;
    const avatarPath = storagePathFromPublicUrl(p.avatar_url);
    if (avatarPath && sameOrigin(p.avatar_url, options.supabaseUrl)) {
      avatar = addPhoto(
        AVATAR_BUCKET_URL(options.supabaseUrl, avatarPath),
        photoPathForAvatar({ username: p.username, avatarPath }),
      );
    }
    return {
      id: p.id,
      username: p.username,
      displayName: p.display_name,
      avatar,
      favoriteMemberId: p.favorite_member_id,
      favoriteAlbumId: p.favorite_album_id,
    };
  });

  // ---------- Колекції ----------
  const itemsByUser = new Map<string, ExportRaw["collectionItems"]>();
  for (const it of raw.collectionItems) {
    if (!profiles.has(it.user_id)) {
      warn(`Запис колекції належить невідомому користувачу ${it.user_id}`);
      continue;
    }
    if (!cards.has(it.card_id)) warn(`Картку ${it.card_id} із колекції не знайдено`);
    const list = itemsByUser.get(it.user_id) ?? [];
    list.push(it);
    itemsByUser.set(it.user_id, list);
  }
  const collectionsOut = sortedProfiles.map((p) => ({
    user: { id: p.id, username: p.username, displayName: p.display_name },
    items: (itemsByUser.get(p.id) ?? [])
      .sort((a, b) => cmp(a.added_at, b.added_at) || cmp(a.card_id, b.card_id))
      .map((it) => ({
        cardId: it.card_id,
        status: it.status,
        quantity: it.quantity,
        note: it.note,
        addedAt: it.added_at,
        featured: it.featured_at !== null,
      })),
  }));

  // ---------- Темплейти ----------
  const savedBy = new Map<string, string[]>();
  for (const s of raw.templateSaves) {
    const u = username(s.user_id);
    if (!u) continue;
    const list = savedBy.get(s.template_id) ?? [];
    list.push(u);
    savedBy.set(s.template_id, list);
  }
  const sectionsByTemplate = new Map<string, ExportRaw["templateSections"]>();
  for (const s of raw.templateSections) {
    const list = sectionsByTemplate.get(s.template_id) ?? [];
    list.push(s);
    sectionsByTemplate.set(s.template_id, list);
  }
  const cardsBySection = new Map<string, ExportRaw["templateCards"]>();
  for (const tc of raw.templateCards) {
    const list = cardsBySection.get(tc.section_id) ?? [];
    list.push(tc);
    cardsBySection.set(tc.section_id, list);
  }
  const refs = (ids: readonly string[], kind: "members" | "albums" | "tags", tplId: string) =>
    ids.map((id) => {
      const found = kind === "members" ? members.get(id)?.name : kind === "albums" ? albums.get(id)?.title : tags.get(id)?.name;
      if (found === undefined) warn(`Правило темплейту ${tplId}: ${id} не знайдено`);
      return kind === "albums" ? { id, title: found ?? null } : { id, name: found ?? null };
    });

  const templateOut = (t: RawTemplate) => {
    const base = {
      id: t.id,
      title: t.title,
      description: t.description,
      kind: t.kind,
      createdBy: username(t.created_by),
      createdAt: t.created_at,
      updatedAt: t.updated_at,
      savedBy: (savedBy.get(t.id) ?? []).sort(cmp),
    };
    if (t.kind === "dynamic") {
      return {
        ...base,
        rule: {
          groupId: t.rule_group_id,
          groupName: t.rule_group_id ? groupName(t.rule_group_id) : null,
          members: refs(t.rule_member_ids, "members", t.id),
          albums: refs(t.rule_album_ids, "albums", t.id),
          albumNone: t.rule_album_none,
          excludeAlbums: refs(t.rule_exclude_album_ids, "albums", t.id),
          excludeAlbumNone: t.rule_exclude_album_none,
          tags: refs(t.rule_tag_ids, "tags", t.id),
          excludeTags: refs(t.rule_exclude_tag_ids, "tags", t.id),
        },
      };
    }
    return {
      ...base,
      sections: (sectionsByTemplate.get(t.id) ?? [])
        .sort((a, b) => a.position - b.position)
        .map((s) => {
          let albumTitle: string | null = null;
          if (s.album_id) {
            const album = albums.get(s.album_id);
            if (!album) warn(`Альбом ${s.album_id} (розділ темплейту ${t.id}) не знайдено`);
            albumTitle = album?.title ?? null;
          }
          return {
            title: s.title,
            position: s.position,
            albumId: s.album_id,
            albumTitle,
            cards: (cardsBySection.get(s.id) ?? [])
              .sort((a, b) => a.position - b.position)
              .map((c) => {
                if (!cards.has(c.card_id)) warn(`Картку ${c.card_id} (темплейт ${t.id}) не знайдено`);
                return { cardId: c.card_id, position: c.position };
              }),
          };
        }),
    };
  };
  const templatesOut = [...raw.templates]
    .sort((a, b) => cmp(a.created_at, b.created_at) || cmp(a.id, b.id))
    .map(templateOut);

  // ---------- CSV ----------
  type CardCsvRow = (typeof cardsOut)[number];
  const cardColumns = [
    { header: "id", value: (c: CardCsvRow) => c.id },
    { header: "Гурт", value: (c: CardCsvRow) => c.group.name },
    { header: "Учасниці", value: (c: CardCsvRow) => c.memberLabel },
    { header: "Альбом", value: (c: CardCsvRow) => (c.album ? c.album.title : NO_ALBUM_FOLDER) },
    { header: "Назва", value: (c: CardCsvRow) => c.caption },
    { header: "Теги", value: (c: CardCsvRow) => c.tags.map((t) => t.name).join("; ") },
    { header: "Автор", value: (c: CardCsvRow) => c.createdBy },
    { header: "Дата", value: (c: CardCsvRow) => c.createdAt },
    { header: "Фото", value: (c: CardCsvRow) => c.photo },
  ];
  const cardsById = new Map(cardsOut.map((c) => [c.id, c]));

  const files: Record<string, string> = {};
  files["data/catalog.json"] = json({
    groups: groupsOut,
    members: membersOut,
    albums: albumsOut,
    tags: tagsOut,
    cards: cardsOut,
  });
  files["data/collections.json"] = json(collectionsOut);
  files["data/templates.json"] = json(templatesOut);
  files["data/profiles.json"] = json(profilesOut);
  files["csv/cards.csv"] = toCsv(cardsOut, cardColumns);

  const csvPaths = new PathRegistry();
  for (const col of collectionsOut) {
    type Item = (typeof col.items)[number];
    const rows = col.items.map((it: Item) => ({ it, card: cardsById.get(it.cardId) ?? null }));
    files[csvPaths.claim(collectionCsvPath(col.user.username))] = toCsv(rows, [
      { header: "Статус", value: (r) => STATUS_LABELS[r.it.status] },
      { header: "Кількість", value: (r) => r.it.quantity },
      { header: "Нотатка", value: (r) => r.it.note },
      { header: "Додано", value: (r) => r.it.addedAt },
      { header: "У вітрині", value: (r) => r.it.featured },
      { header: "id картки", value: (r) => r.it.cardId },
      { header: "Гурт", value: (r) => r.card?.group.name },
      { header: "Учасниці", value: (r) => r.card?.memberLabel },
      { header: "Альбом", value: (r) => (r.card ? (r.card.album ? r.card.album.title : NO_ALBUM_FOLDER) : null) },
      { header: "Назва", value: (r) => r.card?.caption },
      { header: "Теги", value: (r) => r.card?.tags.map((t) => t.name).join("; ") },
      { header: "Фото", value: (r) => r.card?.photo },
    ]);
  }

  const manifest: ExportManifest = {
    format: "kyo-collector-export",
    version: 1,
    exportedAt: options.exportedAt.toISOString(),
    exportedBy: options.exportedBy,
    counts: {
      profiles: raw.profiles.length,
      groups: raw.groups.length,
      members: raw.members.length,
      albums: raw.albums.length,
      tags: raw.tags.length,
      cards: raw.cards.length,
      collectionItems: raw.collectionItems.length,
      templates: raw.templates.length,
      photos: photos.length,
    },
    warnings,
    missingPhotos: [],
  };
  files["README.txt"] = buildReadme({
    exportedAt: manifest.exportedAt,
    exportedBy: manifest.exportedBy,
    counts: manifest.counts,
  });

  return { files, photos, warnings, manifest };
}

function sameOrigin(url: string | null, base: string): boolean {
  if (!url) return false;
  try {
    return new URL(url).origin === new URL(base).origin;
  } catch {
    return false;
  }
}

/** manifest.json з урахуванням фото, яких не вдалося завантажити. */
export function manifestFile(manifest: ExportManifest, missingPhotos: ExportManifest["missingPhotos"]): string {
  return json({ ...manifest, missingPhotos });
}
