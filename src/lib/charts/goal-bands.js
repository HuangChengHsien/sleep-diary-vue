// src/lib/charts/goal-bands.js
// 就寢、起床趨勢圖上的「小目標期間」：期間內加中性底色，左上標目標原文（截短）。
// 只標期間，不畫目標線、不比對每一點有沒有「做到」（見 lib/parent-goals.js 開頭）。
// 底色用中性 --border-strong，不用成功或警示色，避免看起來像在評分。

import { withAlpha } from '@/lib/chart-theme.js'
import { goalPointRanges, shortGoalText } from '@/lib/parent-goals.js'

// x 軸是依序排列的點（category，索引 0..n-1）
export const goalBandAnnotations = (pointDates, goals, theme) => {
  const annotations = {}
  const last = pointDates.length - 1
  const ranges = goalPointRanges(pointDates, goals)
  ranges.forEach(({ goal, from, to }, i) => {
    // 和前面的期間重疊幾個，標籤就往下錯開幾層，才不會疊在一起
    const level = ranges.slice(0, i).filter((r) => r.to >= from).length % 3
    annotations[`goal_${i}`] = {
      type: 'box',
      drawTime: 'beforeDatasetsDraw',
      // 前後各延伸半格，但不超出圖框（否則第一個期間的標籤會被切掉）
      xMin: Math.max(from - 0.5, 0),
      xMax: Math.min(to + 0.5, last),
      // 相鄰的期間深淺交替，分得出是兩段
      backgroundColor: withAlpha(theme.borderStrong, i % 2 === 0 ? 0.14 : 0.07),
      borderColor: withAlpha(theme.borderStrong, 0.5),
      borderWidth: 1,
      borderDash: [4, 4],
      label: {
        display: true,
        content: `目標：${shortGoalText(goal.text)}`,
        position: { x: 'start', y: 'start' },
        xAdjust: 4,
        yAdjust: 4 + level * 18,
        backgroundColor: theme.surface,
        color: theme.ink,
        font: { size: 11 },
        padding: 3,
      },
    }
  })
  return annotations
}
