import type { Metadata } from "next";
import { PAGE_TITLES } from "@/lib/metadata/titles";
import { Suspense } from "react";
import { Download, Palette, Settings, Sparkles, UserRound } from "lucide-react";
import { requireUser } from "@/lib/auth/dal";
import { PageHeader } from "@/components/ui/page-header";
import { InlineAlert } from "@/components/ui/inline-alert";
import { Panel } from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { ThemeSwitcher } from "@/components/ui/theme-switcher";
import { ProfileForm } from "./profile-form";
import { AvatarUploader } from "./avatar-uploader";
import { FavoritesForm } from "./favorites-form";
import { ExportPanel } from "./export-panel";
import { listAllAlbums, listAllMembers, listGroups } from "@/lib/catalog/queries";
import { buildFavoriteOptions } from "@/lib/profile/favorites";
import { getProfileFavoritesResult } from "@/lib/profile/queries";

async function SettingsContent() {
  const { profile } = await requireUser();
  return (
    <Panel title="Профіль" icon={UserRound} className="space-y-6">
      <AvatarUploader profile={profile} />
      <ProfileForm profile={profile} />
    </Panel>
  );
}

async function FavoritesContent() {
  const { profile } = await requireUser();
  const [groups, members, albums, favorites] = await Promise.all([
    listGroups(),
    listAllMembers(),
    listAllAlbums(),
    getProfileFavoritesResult(profile.id),
  ]);
  if (!favorites.ok) {
    return (
      <Panel title="Улюблене" icon={Sparkles}>
        <InlineAlert tone="danger">
          Не вдалося завантажити улюблене. Оновіть сторінку, щоб не втратити збережене.
        </InlineAlert>
      </Panel>
    );
  }
  const options = buildFavoriteOptions(groups, members, albums);
  return (
    <Panel
      title="Улюблене"
      description="З’являється в шапці профілю; обкладинка альбому стає фоном."
      icon={Sparkles}
    >
      <FavoritesForm {...options} memberId={favorites.favorites.memberId} albumId={favorites.favorites.albumId} />
    </Panel>
  );
}

async function ExportContent() {
  const { profile } = await requireUser();
  return (
    <Panel title="Експорт даних" icon={Download}>
      <ExportPanel username={profile.username} />
    </Panel>
  );
}

export const metadata: Metadata = { title: PAGE_TITLES.settings };

export default function SettingsPage() {
  return (
    <div className="max-w-xl">
      <PageHeader icon={Settings} title="Налаштування" />
      <div className="space-y-6">
        <Suspense fallback={<Skeleton className="h-64 rounded-panel" />}>
          <SettingsContent />
        </Suspense>
        <Suspense fallback={<Skeleton className="h-56 rounded-panel" />}>
          <FavoritesContent />
        </Suspense>
        <Panel
          title="Тема"
          description="Оберіть оформлення. «Як у системі» іде за темою вашого пристрою."
          icon={Palette}
        >
          <ThemeSwitcher />
        </Panel>
        <Suspense fallback={<Skeleton className="h-48 rounded-panel" />}>
          <ExportContent />
        </Suspense>
      </div>
    </div>
  );
}
