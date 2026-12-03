/** Ліміти темплейту. Джерело правди — constraints і RPC у міграції `…13_templates.sql` (тест звіряє числа). */
export const TEMPLATE_LIMITS = {
  sections: 50,
  cardsPerSection: 100,
  cardsTotal: 1000,
  title: 100,
  description: 500,
} as const;
