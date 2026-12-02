import { Suspense } from "react";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-zinc-50 p-6">
      <div className="w-full max-w-sm space-y-6 rounded-lg border border-zinc-200 bg-white p-8">
        <div className="space-y-1 text-center">
          <h1 className="text-2xl font-semibold text-zinc-900">kyo-collector</h1>
          <p className="text-sm text-zinc-600">Трекер колекції K-pop фотокарток</p>
        </div>
        <Suspense fallback={<div className="h-10 rounded-md bg-zinc-100" />}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
