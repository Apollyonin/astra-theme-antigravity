export const FPS = 30;

// Bilibili 16:9 (1920x1080) — 855f (28.50s)
export const BILI_SHOTS = [
  { id: 'orbit-open', label: '01 Orbit Title Open', from: 0, duration: 115, cardId: 'orbit-ring-title-open', cardName: '环形卡阵标题开场' },
  { id: 'versus-slam', label: '02 Versus Slam', from: 115, duration: 105, cardId: 'transition-hidden-cut', cardName: '斜切对撞转场' },
  { id: 'boot-matrix', label: '03 Six-Style Boot Matrix', from: 220, duration: 180, cardId: 'multi-grid-live', cardName: '六风格开屏同屏矩阵' },
  { id: 'spotlight-fx', label: '04 Phase-Swap Spotlight', from: 400, duration: 135, cardId: 'spotlight-hero-card', cardName: '聚光灯英雄卡特写' },
  { id: 'bento-design', label: '05 NASA-Punk Bento Wall', from: 535, duration: 110, cardId: 'wall-reveal-moves', cardName: '流光点亮陈列墙' },
  { id: 'live-studio', label: '06 Ad Astra Studio Live', from: 645, duration: 105, cardId: 'quad-split-parallel-scenes', cardName: '中控台多维并行' },
  { id: 'outro-launch', label: '07 Launch Group Finale', from: 750, duration: 105, cardId: 'outro-group-photo-launch', cardName: '全家福发布会收尾' },
] as const;

export const BILI_TOTAL = BILI_SHOTS[BILI_SHOTS.length - 1].from + BILI_SHOTS[BILI_SHOTS.length - 1].duration; // 855

// Douyin 9:16 (1080x1920) — 900f (30.00s) · Grouped 1/2, 3/4, 5/6 (max 2 styles simultaneous)
export const DOUYIN_SHOTS = [
  { id: 'dy-hook', label: '01 Vertical Hook Slam', from: 0, duration: 90, cardId: 'transition-hidden-cut', cardName: '竖屏黄金3秒对撞' },
  { id: 'dy-pair-12', label: '02 Styles 1 & 2 Pair', from: 90, duration: 110, cardId: 'dual-deck-pair', cardName: '1/2 白昼与星穹双屏' },
  { id: 'dy-pair-34', label: '03 Styles 3 & 4 Pair', from: 200, duration: 110, cardId: 'dual-deck-pair', cardName: '3/4 先驱与静止双屏' },
  { id: 'dy-pair-56', label: '04 Styles 5 & 6 Pair', from: 310, duration: 110, cardId: 'dual-deck-pair', cardName: '5/6 保存者与石棺双屏' },
  { id: 'dy-fx-spot', label: '05 CRT & Shockwave Hero', from: 420, duration: 150, cardId: 'spotlight-hero-card', cardName: '冲击波聚光灯特写' },
  { id: 'dy-studio-quad', label: '06 Track B Studio + Bento', from: 570, duration: 170, cardId: 'wall-reveal-moves', cardName: '独立中控与流光特性墙' },
  { id: 'dy-outro', label: '07 Vertical Group Finale', from: 740, duration: 160, cardId: 'outro-group-photo-launch', cardName: '竖屏全家福发布会' },
] as const;

export const DOUYIN_TOTAL = DOUYIN_SHOTS[DOUYIN_SHOTS.length - 1].from + DOUYIN_SHOTS[DOUYIN_SHOTS.length - 1].duration; // 900
