// 轻量 nanoid 替代，避免额外依赖
export function nanoid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}
