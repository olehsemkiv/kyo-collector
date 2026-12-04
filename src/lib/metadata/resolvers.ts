import "server-only";
import type { Metadata } from "next";
import { getCard } from "@/lib/cards/queries";
import { getGroupBasic } from "@/lib/catalog/queries";
import { isUuid } from "@/lib/catalog/validation";
import { parseUsernameSegment } from "@/lib/friends/params";
import { getProfileByUsername } from "@/lib/profile/queries";
import { getTemplate } from "@/lib/templates/queries";
import { safeTitle } from "./load";
import {
  cardTitle,
  friendItemTitle,
  friendTitle,
  groupTitle,
  templateTitle,
  type FriendTitleKind,
} from "./titles";

/** `generateMetadata` для сторінок: params тут лише рядки; валідація як у самих сторінок. */
type Id = { params: Promise<{ id: string }> };
type User = { params: Promise<{ username: string }> };
type UserId = { params: Promise<{ username: string; id: string }> };

export function cardMetadata({ params }: Id): Promise<Metadata> {
  return safeTitle(async () => {
    const { id } = await params;
    if (!isUuid(id)) return cardTitle(null);
    const card = await getCard(id);
    return card ? cardTitle(card.caption) : null;
  }, cardTitle(null));
}

export function groupMetadata({ params }: Id, stats = false): Promise<Metadata> {
  return safeTitle(async () => {
    const { id } = await params;
    if (!isUuid(id)) return groupTitle(null, stats);
    const group = await getGroupBasic(id);
    return group ? groupTitle(group.name, stats) : null;
  }, groupTitle(null, stats));
}

export function templateMetadata({ params }: Id, edit = false): Promise<Metadata> {
  return safeTitle(async () => {
    const { id } = await params;
    if (!isUuid(id)) return templateTitle(null, edit);
    const t = await getTemplate(id);
    return t ? templateTitle(t.title, edit) : null;
  }, templateTitle(null, edit));
}

export function friendMetadata({ params }: User, kind: FriendTitleKind): Promise<Metadata> {
  return safeTitle(async () => {
    const username = parseUsernameSegment((await params).username);
    if (!username) return friendTitle(kind, null);
    const owner = await getProfileByUsername(username);
    return owner ? friendTitle(kind, owner.display_name) : null;
  }, friendTitle(kind, null));
}

export function friendGroupMetadata({ params }: UserId, stats = false): Promise<Metadata> {
  const fallback = friendItemTitle(null, null, "Гурт", stats);
  return safeTitle(async () => {
    const { username: raw, id } = await params;
    const username = parseUsernameSegment(raw);
    if (!username || !isUuid(id)) return fallback;
    const [owner, group] = await Promise.all([getProfileByUsername(username), getGroupBasic(id)]);
    if (!owner || !group) return null;
    return friendItemTitle(group.name, owner.display_name, "Гурт", stats);
  }, fallback);
}

export function friendTemplateMetadata({ params }: UserId): Promise<Metadata> {
  const fallback = friendItemTitle(null, null, "Темплейт");
  return safeTitle(async () => {
    const { username: raw, id } = await params;
    const username = parseUsernameSegment(raw);
    if (!username || !isUuid(id)) return fallback;
    const [owner, t] = await Promise.all([getProfileByUsername(username), getTemplate(id)]);
    if (!owner || !t) return null;
    return friendItemTitle(t.title, owner.display_name, "Темплейт");
  }, fallback);
}
