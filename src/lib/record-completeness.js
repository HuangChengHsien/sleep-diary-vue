// src/lib/record-completeness.js
// 報告上的「紀錄填寫情形」。純函式，與 Vue / DOM 無關。
//
// 依據 AASM 2026〈Behavioral treatment of pediatric insomnia〉：日誌沒填完整、
// 事後才補，判讀價值就打折。這一段只如實說出「哪幾晚有紀錄、是怎麼記的、
// 隔多久才記」，交給看報告的醫師判讀；不打分數、不用顏色、不判斷資料對錯
// （與統計卡「只陳述事實，不判斷成因」同一原則）。
//
// 以「晚」為單位，規則與統計卡相同：上床（或入睡）落在 18:00–09:00 的紀錄算夜晚，
// 歸屬以早上 9 點為分界的「邏輯日」。

import { normalizeTimestamp, rangeStartDate } from './chart-calc.js'
import { getLocalDateString, getLogicalDateString } from './local-date.js'
import { isExcludedFromAnalysis } from './record-exclusion.js'

// 手動輸入的紀錄，依「起床後多久才輸入」分級（小時）
export const MANUAL_LAG_HOURS = { soon: 24, later: 72 }

// 報告列出沒有紀錄的日期時最多列幾個，再多就寫「等 N 晚」
export const MAX_LISTED_MISSING_DATES = 7

const isNightHour = (date) => date.getHours() < 9 || date.getHours() >= 18

// 夜晚紀錄：上床或入睡任一個落在夜晚時段。
// 統計卡只看上床時間；這裡多看入睡時間，上床時間上下午選錯的那一晚也算有紀錄。
const isNightRecord = (record) =>
  [record.bedTimestamp, record.sleepTimestamp]
    .map(normalizeTimestamp)
    .some((t) => t && isNightHour(t))

const anchorOf = (record) =>
  normalizeTimestamp(record.sleepTimestamp) || normalizeTimestamp(record.bedTimestamp)

const addDays = (dateStr, n) => {
  const d = new Date(`${dateStr}T12:00:00`)
  d.setDate(d.getDate() + n)
  return getLocalDateString(d)
}

const shortDate = (dateStr) => {
  const [, m, d] = dateStr.split('-')
  return `${Number(m)}/${Number(d)}`
}

// 這一晚的記錄方式。看這晚第一筆夜晚紀錄（新增時寫入、之後不改的兩個欄位）。
const entryOf = (record) => {
  const method = record.entryMethod
  const firstEnteredAt = normalizeTimestamp(record.firstEnteredAt)
  if (method === 'live') return { kind: 'live' }
  if (method !== 'manual' || !firstEnteredAt) return { kind: 'unknown' }

  // 從這筆紀錄最後一個時間點（起床，沒有就入睡、上床）算到第一次存檔
  const last =
    normalizeTimestamp(record.wakeTimestamp) ||
    normalizeTimestamp(record.sleepTimestamp) ||
    normalizeTimestamp(record.bedTimestamp)
  const lagHours = last ? (firstEnteredAt - last) / 3600000 : 0
  if (lagHours <= MANUAL_LAG_HOURS.soon) return { kind: 'manual', lag: 'soon' }
  if (lagHours <= MANUAL_LAG_HOURS.later) return { kind: 'manual', lag: 'later' }
  return { kind: 'manual', lag: 'late' }
}

// records：這個個案全部的睡眠紀錄（含不列入分析的）
// dayRange：報告的顯示範圍，'7' | '14' | '28' | 'all'
//
// 範圍：
// - 今晚（目前所屬的邏輯日）還沒過完：有紀錄才算進去，沒有也不算缺。
// - 起始日與統計卡相同（rangeStartDate：含今天的 N 個日期），所以白天看「7 天」是 6 晚。
//   選「全部」則從第一筆夜晚紀錄那晚開始。
// - 第一筆夜晚紀錄之前的晚上不算（那時還沒開始記錄）。
//
// 沒有任何夜晚紀錄時回傳 null（畫面上不顯示這一段）。
export const summarizeRecordCompleteness = (records, dayRange, now = new Date()) => {
  const nights = new Map() // 邏輯日 → 這晚的夜晚紀錄（依時間排序）
  for (const record of records || []) {
    if (!record || !isNightRecord(record)) continue
    const anchor = anchorOf(record)
    if (!anchor) continue
    const key = getLogicalDateString(anchor)
    if (!nights.has(key)) nights.set(key, [])
    nights.get(key).push(record)
  }
  if (nights.size === 0) return null
  for (const list of nights.values()) list.sort((a, b) => anchorOf(a) - anchorOf(b))

  const tonight = getLogicalDateString(now)
  const endDate = nights.has(tonight) ? tonight : addDays(tonight, -1)
  const firstNight = [...nights.keys()].sort()[0]

  const rangeStart = rangeStartDate(dayRange, now)
  const startDate = rangeStart && rangeStart > firstNight ? rangeStart : firstNight
  if (startDate > endDate) return null

  const summary = {
    startDate,
    endDate,
    nightCount: 0,
    recordedCount: 0,
    excludedCount: 0,
    missingDates: [],
    live: 0,
    manual: { soon: 0, later: 0, late: 0 },
    unknown: 0,
  }

  for (let d = startDate; d <= endDate; d = addDays(d, 1)) {
    summary.nightCount += 1
    const list = nights.get(d)
    if (!list) {
      summary.missingDates.push(d)
      continue
    }
    summary.recordedCount += 1
    if (list.every(isExcludedFromAnalysis)) summary.excludedCount += 1

    const entry = entryOf(list[0])
    if (entry.kind === 'live') summary.live += 1
    else if (entry.kind === 'manual') summary.manual[entry.lag] += 1
    else summary.unknown += 1
  }

  return summary
}

// 報告上的文字。每一句只講數字，數字為 0 的分項不寫。
export const formatRecordCompleteness = (summary) => {
  if (!summary) return null

  const range =
    summary.startDate === summary.endDate
      ? shortDate(summary.startDate)
      : `${shortDate(summary.startDate)}–${shortDate(summary.endDate)}`
  const title = `${range}，共 ${summary.nightCount} 晚；一晚以早上 9 點為分界`

  const lines = []

  let recorded = `有紀錄 ${summary.recordedCount} 晚`
  if (summary.excludedCount > 0) recorded += `（含 ${summary.excludedCount} 晚標為不列入分析）`
  const missing = summary.missingDates.length
  if (missing > 0) {
    const listed = summary.missingDates.slice(0, MAX_LISTED_MISSING_DATES).map(shortDate).join('、')
    const more = missing > MAX_LISTED_MISSING_DATES ? '等' : ''
    recorded += `，沒有紀錄 ${missing} 晚（${listed}${more}）`
  }
  lines.push(`${recorded}。`)

  const manualTotal = summary.manual.soon + summary.manual.later + summary.manual.late
  const parts = []
  if (summary.live > 0) parts.push(`即時按鈕記錄 ${summary.live} 晚`)
  if (manualTotal > 0) {
    const lags = [
      ['起床後 24 小時內', summary.manual.soon],
      ['1–3 天後', summary.manual.later],
      ['超過 3 天後', summary.manual.late],
    ]
      .filter(([, n]) => n > 0)
      .map(([label, n]) => `${label} ${n} 晚`)
      .join('、')
    parts.push(`手動輸入 ${manualTotal} 晚：${lags}`)
  }
  if (parts.length > 0) lines.push(`${parts.join('；')}。`)

  if (summary.unknown > 0) {
    lines.push(`另有 ${summary.unknown} 晚是功能更新前的紀錄，無法得知填寫時間與方式。`)
  }

  lines.push('這一段只說明紀錄是什麼時候寫的，沒有評分。')

  return { title, lines }
}
