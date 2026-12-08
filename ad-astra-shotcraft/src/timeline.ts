export const FPS = 30;

// Exact measured downbeats of audio/bgm/house-vibez.mp3 (~122.2 BPM, period = 14.74f / beat, t0 = 1.2f)
export const BEAT_F = (beat: number) => Math.round(1.2 + beat * 14.74);

// Bilibili 16:9 (1920x1080) — 58 beats = 856f (28.53s)
// Every cut aligned strictly <= 0.5f to house-vibez.mp3 beats
export const BILI_SHOTS = [
  { id: 'orbit-open', label: '01 Orbit Title Open', from: 0, duration: BEAT_F(8), cardId: 'orbit-ring-title-open', cardName: '环形卡阵标题开场' },
  { id: 'versus-slam', label: '02 Versus Slam', from: BEAT_F(8), duration: BEAT_F(15) - BEAT_F(8), cardId: 'transition-hidden-cut', cardName: '斜切对撞转场' },
  { id: 'boot-matrix', label: '03 Six-Style Boot Matrix', from: BEAT_F(15), duration: BEAT_F(27) - BEAT_F(15), cardId: 'multi-grid-live', cardName: '六风格开屏同屏矩阵' },
  { id: 'spotlight-fx', label: '04 Phase-Swap Spotlight', from: BEAT_F(27), duration: BEAT_F(36) - BEAT_F(27), cardId: 'spotlight-hero-card', cardName: '聚光灯英雄卡特写' },
  { id: 'bento-design', label: '05 NASA-Punk Bento Wall', from: BEAT_F(36), duration: BEAT_F(44) - BEAT_F(36), cardId: 'wall-reveal-moves', cardName: '流光点亮陈列墙' },
  { id: 'live-studio', label: '06 Ad Astra Studio Live', from: BEAT_F(44), duration: BEAT_F(51) - BEAT_F(44), cardId: 'quad-split-parallel-scenes', cardName: '中控台多维并行' },
  { id: 'outro-launch', label: '07 Launch Group Finale', from: BEAT_F(51), duration: BEAT_F(58) - BEAT_F(51), cardId: 'outro-group-photo-launch', cardName: '全家福发布会收尾' },
] as const;

export const BILI_TOTAL = BILI_SHOTS[BILI_SHOTS.length - 1].from + BILI_SHOTS[BILI_SHOTS.length - 1].duration;

// Douyin 9:16 (1080x1920) — 61 beats = 900f (30.00s) · Strictly <=2 styles simultaneous (1/2, 3/4, 5/6)
export const DOUYIN_SHOTS = [
  { id: 'dy-hook', label: '01 Vertical Hook Slam', from: 0, duration: BEAT_F(6), cardId: 'transition-hidden-cut', cardName: '竖屏黄金3秒对撞' },
  { id: 'dy-pair-12', label: '02 Styles 1 & 2 Pair', from: BEAT_F(6), duration: BEAT_F(14) - BEAT_F(6), cardId: 'dual-deck-pair', cardName: '1/2 白昼与星穹双屏' },
  { id: 'dy-pair-34', label: '03 Styles 3 & 4 Pair', from: BEAT_F(14), duration: BEAT_F(22) - BEAT_F(14), cardId: 'dual-deck-pair', cardName: '3/4 先驱与静止双屏' },
  { id: 'dy-pair-56', label: '04 Styles 5 & 6 Pair', from: BEAT_F(22), duration: BEAT_F(29) - BEAT_F(22), cardId: 'dual-deck-pair', cardName: '5/6 保存者与石棺双屏' },
  { id: 'dy-fx-spot', label: '05 CRT & Shockwave Hero', from: BEAT_F(29), duration: BEAT_F(39) - BEAT_F(29), cardId: 'spotlight-hero-card', cardName: '冲击波聚光灯特写' },
  { id: 'dy-studio-quad', label: '06 Track B Studio + Bento', from: BEAT_F(39), duration: BEAT_F(50) - BEAT_F(39), cardId: 'wall-reveal-moves', cardName: '独立中控与流光特性墙' },
  { id: 'dy-outro', label: '07 Vertical Group Finale', from: BEAT_F(50), duration: 900 - BEAT_F(50), cardId: 'outro-group-photo-launch', cardName: '竖屏全家福发布会' },
] as const;

export const DOUYIN_TOTAL = DOUYIN_SHOTS[DOUYIN_SHOTS.length - 1].from + DOUYIN_SHOTS[DOUYIN_SHOTS.length - 1].duration;
