// src/lib/parent-goals.js
// 家長自填的「小目標」。純函式，與 Vue / DOM 無關。
//
// 2026-12-13 醫師決定（kidnsleep-brand DECISIONS.md）：
// - App 只提醒「回診時和醫師談好的目標可以記在這裡」，由家長自己寫，不放數字範例。
// - App 不建議目標、不產生排程、不計算差距或達成天數、沒有徽章與推播。
// - 報告照原文列出目標與期間；就寢與起床趨勢圖在目標期間加底色、標上原文。不做比對。
//
// 所以這裡只有存取、驗證與「哪幾天落在目標期間」；刻意沒有任何把目標文字和紀錄對照的邏輯。
//
// 資料放在個案資料（babies 表）的 goals 陣列，備份與還原會跟著個案一起走：
//   { id, text, startDate: 'YYYY-MM-DD', endDate: 'YYYY-MM-DD' | null, created }

export const GOAL_TEXT_MAX = 60

// 趨勢圖上的標籤只放得下一小段，完整原文在報告上
export const GOAL_CHART_LABEL_MAX = 16

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

const isGoal = (g) => g && typeof g.text === 'string' && DATE_RE.test(g.startDate || '')

// 依開始日期排序；壞掉的資料略過
export const sortGoals = (goals) =>
  (Array.isArray(goals) ? goals : [])
    .filter(isGoal)
    .slice()
    .sort(
      (a, b) =>
        a.startDate.localeCompare(b.startDate) ||
        String(a.created || '').localeCompare(String(b.created || '')),
    )

// 表單檢查。回傳錯誤訊息，沒問題回傳 null。
export const validateGoalInput = ({ text, startDate, endDate }) => {
  const trimmed = String(text || '').trim()
  if (!trimmed) return '請寫下目標'
  if (trimmed.length > GOAL_TEXT_MAX) return `目標最多 ${GOAL_TEXT_MAX} 個字`
  if (!DATE_RE.test(startDate || '')) return '請選開始日期'
  if (endDate && !DATE_RE.test(endDate)) return '結束日期格式不對'
  if (endDate && endDate < startDate) return '結束日期不能早於開始日期'
  return null
}

export const buildGoal = ({ text, startDate, endDate }, now = new Date()) => ({
  id: `goal_${now.getTime()}`,
  text: String(text).trim(),
  startDate,
  endDate: endDate || null,
  created: now.toISOString(),
})

export const goalCoversDate = (goal, dateStr) =>
  goal.startDate <= dateStr && (!goal.endDate || dateStr <= goal.endDate)

// 和 [rangeStart, rangeEnd] 有重疊的目標；rangeStart 為 null 表示不限
export const goalsOverlapping = (goals, rangeStart, rangeEnd) =>
  sortGoals(goals).filter(
    (g) => g.startDate <= rangeEnd && (!rangeStart || !g.endDate || g.endDate >= rangeStart),
  )

const fmt = (dateStr, withYear) => {
  const [y, m, d] = dateStr.split('-').map(Number)
  return withYear ? `${y}/${m}/${d}` : `${m}/${d}`
}

// 「2026/12/1 起」「2026/12/1–12/14」「2026/12/20–2027/1/3」
export const formatGoalPeriod = (goal) => {
  if (!goal.endDate) return `${fmt(goal.startDate, true)} 起`
  if (goal.endDate === goal.startDate) return fmt(goal.startDate, true)
  const sameYear = goal.startDate.slice(0, 4) === goal.endDate.slice(0, 4)
  return `${fmt(goal.startDate, true)}–${fmt(goal.endDate, !sameYear)}`
}

export const shortGoalText = (text, max = GOAL_CHART_LABEL_MAX) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text

// 趨勢圖：pointDates 是圖上每一點（依時間排序）所屬的日期。
// 回傳每個目標涵蓋的點的範圍 { goal, from, to }（索引，含頭尾）；圖上沒有點落在期間內的目標不回傳。
export const goalPointRanges = (pointDates, goals) =>
  sortGoals(goals)
    .map((goal) => {
      let from = -1
      let to = -1
      pointDates.forEach((d, i) => {
        if (!goalCoversDate(goal, d)) return
        if (from === -1) from = i
        to = i
      })
      return from === -1 ? null : { goal, from, to }
    })
    .filter(Boolean)
