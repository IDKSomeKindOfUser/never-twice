// Загрузка физического движка по требованию: Rapier тяжёлый, поэтому импортируется только к первому броску.
export const loadRapier = async () => { const { default: RAPIER } = await import('@dimforge/rapier3d-compat'); await RAPIER.init(); return RAPIER; };
