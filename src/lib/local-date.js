// src/lib/local-date.js
// 日期字串（YYYY-MM-DD）一律用裝置的本地時間。
//
// 不要用 toISOString().split('T')[0]：那是 UTC 日期。台灣是 UTC+8，
// 早上 8 點以前會得到前一天 —— 2026-12 以前這造成「8 點後按起床找不到紀錄」、
// 凌晨的手動紀錄日期少一到兩天、編輯後時間戳被往前移等問題。

const pad = (n) => n.toString().padStart(2, '0')

export const getLocalDateString = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

export const getTodayString = (now = new Date()) => getLocalDateString(now)

// 「邏輯日」：以早上 9 點為分界，凌晨 0–9 點的睡眠歸屬前一天那一夜。
//
// 統計卡的所有欄位都用這個規則分桶，同一晚的資料才不會因為跨過午夜就被拆成兩天
// ——21:00 上床和隔天 01:00 才睡著，講的是同一個晚上。
//
// 注意：這與 processDailySleepData 的午夜切分是「刻意」不同的兩套規則。
// 那邊回答的是「某個日曆日實際睡了多少」（明細表、每日圖表），這裡回答的是
// 「平均一晚睡多久」，不切開整夜才不會被統計視窗邊界的半夜拉低平均。
export const getLogicalDateString = (date) => {
  if (date.getHours() >= 9) return getLocalDateString(date)
  const shifted = new Date(date)
  shifted.setDate(shifted.getDate() - 1)
  return getLocalDateString(shifted)
}
