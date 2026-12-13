// src/lib/sleep-session.js
// 睡眠紀錄「屬於哪一晚」與「哪一筆還在進行中」的判斷。純函式，與 Vue / DOM 無關。
//
// 這兩件事都只看時間戳，不讀存下來的 date 欄位：2026-12 以前的版本用 UTC 算 date，
// 台灣凌晨的紀錄會差一到兩天，舊資料裡的 date 不可信。

import { normalizeTimestamp } from './chart-calc.js'
import { getLocalDateString, getLogicalDateString } from './local-date.js'

// 上床或入睡之後超過這麼久還沒按起床，視為忘了按，不再接續那一筆。
// 18 小時涵蓋晚上 7 點睡、隔天中午才起床這種長夜；比它更久的多半是漏按。
export const OPEN_SESSION_MAX_HOURS = 18

// 入睡時間，沒有就用上床時間
const anchorOf = (record) =>
  normalizeTimestamp(record?.sleepTimestamp) || normalizeTimestamp(record?.bedTimestamp)

// 紀錄屬於哪一晚（YYYY-MM-DD），規則與統計卡相同：以入睡（沒有就上床、再沒有就起床）
// 時間套用早上 9 點分界。完全沒有時間戳時才退回存下來的 date。
export const recordNightDate = (record) => {
  const ts = anchorOf(record) || normalizeTimestamp(record?.wakeTimestamp)
  if (ts) return getLogicalDateString(ts)
  return record?.date || null
}

// 編輯表單上的「日期」：最早那個時間點的本地日曆日。
//
// buildRecordTimestamps 以表單日期為基準組出時間（入睡早於上床、起床早於入睡就往後加一天），
// 所以表單日期必須是最早那個時間點所在的那天，打開不改直接存，時間戳才會原樣寫回。
// 不能用 recordNightDate：凌晨的紀錄「屬於前一晚」，拿前一天當基準會把時間整個往前移一天。
export const formDateForRecord = (record) => {
  const times = [record?.bedTimestamp, record?.sleepTimestamp, record?.wakeTimestamp]
    .map(normalizeTimestamp)
    .filter(Boolean)
  if (times.length === 0) return record?.date || ''
  const earliest = times.reduce((a, b) => (a <= b ? a : b))
  return getLocalDateString(earliest)
}

// 進行中的睡眠：還沒有起床時間、有上床或入睡時間，而且那個時間在 now 之前
// OPEN_SESSION_MAX_HOURS 小時以內。有多筆時取最近的一筆。
//
// requireSleep：按「起床」時只接續已經記了入睡時間的那一筆。
export const findOpenSleepRecord = (records, now = new Date(), { requireSleep = false } = {}) => {
  const limit = OPEN_SESSION_MAX_HOURS * 60 * 60 * 1000
  let best = null
  let bestTime = null

  for (const record of records || []) {
    if (!record || record.wakeTimestamp) continue
    if (requireSleep && !record.sleepTimestamp) continue
    const t = anchorOf(record)
    if (!t) continue
    const age = now - t
    if (age < 0 || age > limit) continue
    if (!bestTime || t > bestTime) {
      best = record
      bestTime = t
    }
  }
  return best
}
