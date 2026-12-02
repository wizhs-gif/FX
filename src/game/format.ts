export function formatYuan(cents: number): string {
  return `¥ ${(cents / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatPrice(price: number): string {
  return `¥ ${price.toLocaleString('zh-CN', { minimumFractionDigits: price < 0.001 ? 8 : price < 1 ? 4 : 2, maximumFractionDigits: price < 0.001 ? 9 : price < 1 ? 6 : 2 })}`;
}

export function formatGameTime(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
