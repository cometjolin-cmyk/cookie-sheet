/**
 * Cookie bundle pricing rule:
 * - Every 2 packs: NT$ 105
 * - Each remaining single pack: NT$ 70
 * Examples: 1 pack = 70, 2 packs = 105, 3 packs = 175, 4 packs = 210.
 */
export function calculateCookiePrice(totalPacks: number): number {
  const safePacks = Math.max(0, Math.floor(totalPacks || 0));
  const pairs = Math.floor(safePacks / 2);
  const remainder = safePacks % 2;
  return pairs * 105 + remainder * 70;
}

export function formatCurrencyTwd(amount: number): string {
  return `$${amount.toLocaleString('zh-TW')}`;
}
