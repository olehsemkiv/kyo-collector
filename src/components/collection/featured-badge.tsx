/** Неклікабельна ★ на картці з вітрини друга. Позиціонується відносно обгортки плитки. */
export function FeaturedBadge() {
  return (
    <span
      role="img"
      aria-label="У вітрині"
      title="У вітрині"
      className="absolute right-1 top-1 flex size-7 items-center justify-center rounded-full bg-white/90 text-base leading-none text-amber-500 shadow-sm"
    >
      <span aria-hidden="true">★</span>
    </span>
  );
}
