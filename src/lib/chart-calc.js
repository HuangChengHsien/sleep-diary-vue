// src/lib/chart-calc.js
// 睡眠圖表相關的純計算函式。與 Chart.js / DOM 無依賴，可獨立測試。

import {
  getLatencyRating,
  getTotalSleepRating,
  getSleepOnsetRating,
} from './sleep-references.js'
// 與存檔前提示所用的是同一個門檻（見 sleep-record-input.js）
import { MAX_PLAUSIBLE_LATENCY_MINUTES } from './sleep-record-input.js'
import { getLocalDateString, getLogicalDateString } from './local-date.js'

// ── 基本工具 ──────────────────────────────────────

export const normalizeTimestamp = (ts) => {
  if (!ts) return null
  if (typeof ts.toDate === 'function') {
    return ts.toDate()
  }
  const date = new Date(ts)
  return isNaN(date.getTime()) ? null : date
}

// 本地日期與「邏輯日」（早上 9 點分界）的定義在 local-date.js；這裡轉出，既有的 import 路徑不必改
export { getLocalDateString, getLogicalDateString }

// ── 月齡計算 ──────────────────────────────────────
// 只用 year+month 相減，忽略 day-of-month（見 useChartAnalysis.spec.js 中的釘住測試）

export const calculateAgeInMonths = (dob) => {
  if (!dob) return null
  const birthDate = normalizeTimestamp(dob)
  if (!birthDate) return null

  const today = new Date()
  let months = (today.getFullYear() - birthDate.getFullYear()) * 12
  months -= birthDate.getMonth()
  months += today.getMonth()
  return months <= 0 ? 0 : months
}

// ── 睡眠統計 ──────────────────────────────────────

export const calculateSleepStatistics = (sleepData, baby) => {
  if (!sleepData || sleepData.length === 0) {
    return {
      totalRecords: 0,
      avgDailySleep: '0.0',
      avgSleepLatency: 0,
      extremeLatencyNights: 0,
      recordsExcludedFromNightStats: 0,
      avgNightBedtime: '--:--',
      avgSleepOnset: '--:--',
      avgWakeUpTime: '--:--',
      dateRange: '-',
    }
  }

  const records = sleepData
    .map((r) => ({
      ...r,
      bedTime: normalizeTimestamp(r.bedTimestamp),
      sleepTime: normalizeTimestamp(r.sleepTimestamp),
      wakeTime: normalizeTimestamp(r.wakeTimestamp),
    }))
    .filter((r) => r.sleepTime && r.wakeTime)
    .sort((a, b) => a.sleepTime - b.sleepTime)

  if (records.length === 0) {
    return {
      totalRecords: 0,
      avgDailySleep: '0.0',
      avgSleepLatency: 0,
      extremeLatencyNights: 0,
      recordsExcludedFromNightStats: 0,
      avgNightBedtime: '--:--',
      avgSleepOnset: '--:--',
      avgWakeUpTime: '--:--',
      dateRange: '-',
    }
  }

  // 計算每日總睡眠時間（含小睡）。整段時長掛在入睡當下所屬的「邏輯日」，不切午夜。
  const dailyTotals = {}
  records.forEach((r) => {
    const durationHours = (r.wakeTime - r.sleepTime) / 3600000
    const dateKey = getLogicalDateString(r.sleepTime)
    dailyTotals[dateKey] = (dailyTotals[dateKey] || 0) + durationHours
  })

  const dailySleepValues = Object.values(dailyTotals)
  const avgDailySleep =
    dailySleepValues.length > 0
      ? dailySleepValues.reduce((a, b) => a + b, 0) / dailySleepValues.length
      : 0

  // 分析邏輯夜晚數據
  const logicalNights = {}
  records.forEach((r) => {
    if (!r.bedTime) return
    const bedHour = r.bedTime.getHours()
    if (bedHour >= 9 && bedHour < 18) return // 排除白天睡眠

    const logicalDateStr = getLogicalDateString(r.bedTime)

    if (!logicalNights[logicalDateStr]) {
      logicalNights[logicalDateStr] = {
        firstBedtime: r.bedTime,
        firstSleepTime: r.sleepTime,
        lastWakeTime: r.wakeTime,
        // 一晚只取第一次就寢的入睡耗時，後續回床上的記錄不計入
        latencyMinutes: (r.sleepTime - r.bedTime) / 60000,
      }
    } else {
      logicalNights[logicalDateStr].lastWakeTime = r.wakeTime
    }
  })

  // 上面用「上床時間」判定日/夜，落在 09:00–18:00 的整筆當午睡排除。
  // 絕大多數情況正確，但如果上床判為白天、入睡卻在夜晚，那顯然不是午睡 ——
  // 午睡不會睡到隔天早上八點。多半是輸入上床時間時上下午選錯。
  //
  // 這種紀錄整晚不計入夜晚統計，而且原本沒有任何跡象。這裡不動判定規則
  //（改判定會牽動所有紀錄的日/夜分類），只把筆數報出來交給畫面揭露。
  const recordsExcludedFromNightStats = records.filter((r) => {
    if (!r.bedTime) return false
    const bedHour = r.bedTime.getHours()
    if (bedHour < 9 || bedHour >= 18) return false // 本來就算夜晚，沒被排除
    const sleepHour = r.sleepTime.getHours()
    return sleepHour >= 18 || sleepHour < 9
  }).length

  const nightsArray = Object.values(logicalNights)
  if (nightsArray.length === 0) {
    return {
      totalRecords: records.length,
      avgDailySleep: avgDailySleep.toFixed(1),
      avgSleepLatency: 0,
      extremeLatencyNights: 0,
      recordsExcludedFromNightStats,
      avgNightBedtime: '--:--',
      avgSleepOnset: '--:--',
      avgWakeUpTime: '--:--',
      dateRange: '-',
    }
  }

  // 計算平均入睡延遲。
  //
  // 這裡刻意「不」排除極端值：丟掉資料會讓平均看起來比實際好，而且無跡可循。
  // 但平均值本身也藏不住問題 —— 圖表上的離群點看得見，混進平均裡的看不見。
  // 所以照算全部夜晚，另外回報有幾晚是極端值，交給畫面揭露。
  //
  // 注意這裡只陳述「有極端值」，不判斷成因。超過三小時可能是輸入時上下午選錯，
  // 也可能是真的躺了三小時睡不著（見 lib/charts/latency.js），
  // 兩者對「這個平均值不代表典型狀況」的結論是一樣的。
  const totalLatency = nightsArray.reduce((sum, night) => sum + night.latencyMinutes, 0)
  const avgSleepLatency = Math.round(totalLatency / nightsArray.length)

  const extremeLatencyNights = nightsArray.filter(
    (night) => night.latencyMinutes > MAX_PLAUSIBLE_LATENCY_MINUTES,
  ).length

  // 計算平均時間的輔助函數
  const toTimeValue = (date) =>
    (date.getHours() < 12 ? date.getHours() + 24 : date.getHours()) * 60 + date.getMinutes()

  const calculateAverageTime = (dates) => {
    if (dates.length === 0) return '--:--'
    const avgValue = dates.reduce((sum, date) => sum + toTimeValue(date), 0) / dates.length
    const finalMinutes = Math.round(avgValue) % 1440
    const hours = Math.floor(finalMinutes / 60)
    const minutes = finalMinutes % 60
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
  }

  const avgNightBedtime = calculateAverageTime(nightsArray.map((n) => n.firstBedtime))
  const avgSleepOnset = calculateAverageTime(nightsArray.map((n) => n.firstSleepTime))
  const avgWakeUpTime = calculateAverageTime(nightsArray.map((n) => n.lastWakeTime))

  // 計算日期範圍
  const allDates = records.map((r) => r.sleepTime).sort((a, b) => a - b)
  const dateRange =
    allDates.length > 0
      ? `${getLocalDateString(allDates[0])} ~ ${getLocalDateString(allDates[allDates.length - 1])}`
      : '-'

  const stats = {
    totalRecords: records.length,
    avgDailySleep: avgDailySleep.toFixed(1),
    avgSleepLatency: avgSleepLatency >= 0 ? avgSleepLatency : 0,
    extremeLatencyNights,
    recordsExcludedFromNightStats,
    avgNightBedtime,
    avgSleepOnset,
    avgWakeUpTime,
    dateRange,
  }

  const ageInMonths = calculateAgeInMonths(baby?.dob)

  const ratings = {
    totalSleepRating: getTotalSleepRating(parseFloat(stats.avgDailySleep), ageInMonths),
    latencyRating: getLatencyRating(stats.avgSleepLatency),
    onsetRating: getSleepOnsetRating(stats.avgSleepOnset, ageInMonths),
    // 起床時間評級：6:00–8:00 為理想範圍
    wakeupRating: (() => {
      const wakeupTime = stats.avgWakeUpTime
      if (wakeupTime === '--:--') return { level: 'unknown', message: '數據不足' }

      const [hours, minutes] = wakeupTime.split(':').map(Number)
      const totalMinutes = hours * 60 + minutes

      if (totalMinutes >= 360 && totalMinutes <= 480) {
        return { level: 'good', message: '起床時間適中' }
      } else if (totalMinutes < 360) {
        return { level: 'early', message: '起床時間較早' }
      } else {
        return { level: 'late', message: '起床時間較晚' }
      }
    })(),
  }

  return { ...stats, ...ratings }
}

// ── 每日睡眠處理 ──────────────────────────────────

// 顯示範圍的第一天：「最近 N 天」＝含今天的 N 個日期。'all' 回傳 null（不限）。
// 統計卡、圖表、事件、小目標與每日明細都用這一個起點，不要各自計算。
export const rangeStartDate = (dayRange, now = new Date()) => {
  if (dayRange === 'all') return null
  const start = new Date(now)
  start.setDate(start.getDate() - parseInt(dayRange, 10) + 1)
  return getLocalDateString(start)
}

// 睡眠紀錄以「邏輯日」（早上 9 點分界）判斷是否在範圍內，與統計卡的分桶規則相同。
// 若改用午夜切，範圍外那一晚半夜醒來再睡的後半段會被留下，被當成凌晨才就寢的一晚。
// 沒有入睡時間的紀錄無從判斷，一律保留。
export const recentSleepRecords = (records, dayRange, now = new Date()) => {
  const from = rangeStartDate(dayRange, now)
  if (!from) return records || []
  return (records || []).filter((r) => {
    if (!r.sleepTimestamp) return true
    const sleepTime = normalizeTimestamp(r.sleepTimestamp)
    return sleepTime !== null && getLogicalDateString(sleepTime) >= from
  })
}

// 事件是單一時間點，直接看日曆日。沒有時間的保留，由呼叫端處理。
export const recentEvents = (events, dayRange, now = new Date()) => {
  const from = rangeStartDate(dayRange, now)
  if (!from) return events || []
  return (events || []).filter((e) => {
    if (!e.timestamp) return true
    const time = normalizeTimestamp(e.timestamp)
    return time !== null && getLocalDateString(time) >= from
  })
}

// 每日明細只留範圍內的日曆日，依日期由舊到新。
// 不能用「最後 N 筆」：中間沒記錄時會撈到更早的日子，和標題的「最近 N 天」不符。
export const recentDailyData = (dailyData, dayRange, now = new Date()) => {
  const sorted = [...(dailyData || [])].sort((a, b) => a.date.localeCompare(b.date))
  const from = rangeStartDate(dayRange, now)
  return from ? sorted.filter((d) => d.date >= from) : sorted
}

export const processDailySleepData = (sleepData) => {
  const dailyTotals = {}

  sleepData.forEach((record) => {
    const sleepTime = normalizeTimestamp(record.sleepTimestamp)
    const wakeTime = normalizeTimestamp(record.wakeTimestamp)

    if (!sleepTime || !wakeTime || wakeTime <= sleepTime) {
      return
    }

    const sleepDateStr = getLocalDateString(sleepTime)
    const wakeDateStr = getLocalDateString(wakeTime)
    const isOvernight = sleepDateStr !== wakeDateStr

    if (isOvernight) {
      // 跨夜睡眠處理
      const midnight = new Date(sleepTime)
      midnight.setHours(24, 0, 0, 0)
      const durationOnFirstDay = (midnight - sleepTime) / 3600000
      const durationOnSecondDay = (wakeTime - midnight) / 3600000

      if (!dailyTotals[sleepDateStr]) {
        dailyTotals[sleepDateStr] = {
          date: sleepDateStr,
          daySleep: 0,
          nightSleep: 0,
          totalSleep: 0,
        }
      }
      dailyTotals[sleepDateStr].nightSleep += durationOnFirstDay
      dailyTotals[sleepDateStr].totalSleep += durationOnFirstDay

      if (!dailyTotals[wakeDateStr]) {
        dailyTotals[wakeDateStr] = {
          date: wakeDateStr,
          daySleep: 0,
          nightSleep: 0,
          totalSleep: 0,
        }
      }
      dailyTotals[wakeDateStr].nightSleep += durationOnSecondDay
      dailyTotals[wakeDateStr].totalSleep += durationOnSecondDay
    } else {
      // 同日睡眠處理
      const durationHours = (wakeTime - sleepTime) / 3600000
      const dateKey = sleepDateStr

      if (!dailyTotals[dateKey]) {
        dailyTotals[dateKey] = { date: dateKey, daySleep: 0, nightSleep: 0, totalSleep: 0 }
      }

      const sleepHour = sleepTime.getHours()
      const isNightSleep = sleepHour >= 18 || sleepHour < 9

      if (isNightSleep) {
        dailyTotals[dateKey].nightSleep += durationHours
      } else {
        dailyTotals[dateKey].daySleep += durationHours
      }
      dailyTotals[dateKey].totalSleep += durationHours
    }
  })

  return Object.values(dailyTotals).sort((a, b) => new Date(a.date) - new Date(b.date))
}
