"use client";

export default function AppError({ retry }: { error: Error; retry: () => void }) {
  return (
    <div className="space-y-3" role="alert">
      <h1 className="text-2xl font-semibold text-zinc-900">Не вдалося завантажити сторінку</h1>
      <button
        type="button"
        onClick={() => retry()}
        className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
      >
        Спробувати ще раз
      </button>
    </div>
  );
}
