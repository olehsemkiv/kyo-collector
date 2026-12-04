import type { Metadata } from "next";
import { PAGE_TITLES } from "@/lib/metadata/titles";
import { Suspense } from "react";
import { Palette, Settings, UserRound } from "lucide-react";
import { requireUser } from "@/lib/auth/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { ThemeSwitcher } from "@/components/ui/theme-switcher";
import { ProfileForm } from "./profile-form";
import { AvatarUploader } from "./avatar-uploader";

async function SettingsContent() {
  const { profile } = await requireUser();
  return (
    <Panel title="Профіль" icon={UserRound} className="space-y-6">
      <AvatarUploader profile={profile} />
      <ProfileForm profile={profile} />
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
        <Panel
          title="Тема"
          description="Оберіть оформлення. «Як у системі» іде за темою вашого пристрою."
          icon={Palette}
        >
          <ThemeSwitcher />
        </Panel>
      </div>
    </div>
  );
}
