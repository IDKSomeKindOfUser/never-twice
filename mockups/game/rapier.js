// Загрузка физического движка по требованию: Rapier тяжёлый, поэтому импортируется только к первому броску.
// Обещание одно на всех: ранний запуск и load() кубиков ждут один и тот же движок.
let engine = null;
export const loadRapier = () => (engine ??= (async () => { const { default: RAPIER } = await import('@dimforge/rapier3d-compat'); await RAPIER.init(); return RAPIER; })().catch((e) => { engine = null; throw e; }));
