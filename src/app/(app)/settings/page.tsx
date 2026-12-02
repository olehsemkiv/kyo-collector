import { Suspense } from "react";
import { requireUser } from "@/lib/auth/dal";
import { ProfileForm } from "./profile-form";
import { AvatarUploader } from "./avatar-uploader";

async function SettingsContent() {
  const { profile } = await requireUser();
  return (
    <div className="space-y-8">
      <AvatarUploader profile={profile} />
      <ProfileForm profile={profile} />
    </div>
  );
}

export default function SettingsPage() {
  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-semibold text-zinc-900">Налаштування</h1>
      <Suspense fallback={<div className="h-48 animate-pulse rounded-md bg-zinc-100" />}>
        <SettingsContent />
      </Suspense>
    </div>
  );
}
