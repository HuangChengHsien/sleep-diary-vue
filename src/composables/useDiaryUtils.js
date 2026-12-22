// src/composables/useDiaryUtils.js

import {
  getLocalDateString as toLocalDateString,
  getTodayString as todayString,
} from '@/lib/local-date.js'

export function useDiaryUtils() {
  // 計算年齡
  const calculateAge = (birthDate) => {
    if (!birthDate) return '未設定'
    const birth = new Date(birthDate)
    if (isNaN(birth.getTime())) return '未設定'
    const today = new Date()
    const diffTime = Math.abs(today - birth)
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))


    // 滿幾個月照曆法算。用天數除以 365、30 會出現「1 歲 12 個月」，生日前幾天也會多算一歲
    let months =
      (today.getFullYear() - birth.getFullYear()) * 12 + today.getMonth() - birth.getMonth()
    let days = today.getDate() - birth.getDate()
    if (days < 0) {
      months -= 1
      // 從上個月的同一天算起；上個月沒有那一天（例如 31 日）就從月底算
      const prevMonthDays = new Date(today.getFullYear(), today.getMonth(), 0).getDate()
      days = today.getDate() + Math.max(prevMonthDays - birth.getDate(), 0)
    }
    if (months < 1) return `${diffDays} 天`
    if (months < 12) return `${months} 個月 ${days} 天`
    return `${Math.floor(months / 12)} 歲 ${months % 12} 個月`
  }

  // 格式化時間長度
  const formatDuration = (minutes) => {
    if (!minutes || minutes < 0) return '0小時0分鐘'
    return `${Math.floor(minutes / 60)}小時${minutes % 60}分鐘`
  }

  // 正規化時間戳
  const normalizeTimestamp = (ts) => {
    if (!ts) return null
    if (typeof ts.toDate === 'function') {
      return ts.toDate()
    }
    const date = new Date(ts)
    return isNaN(date.getTime()) ? null : date
  }

  // 獲取本地日期字符串（裝置本地時間，不是 UTC）
  const getLocalDateString = (date) => {
    if (!date) return ''
    const d = date instanceof Date ? date : new Date(date)
    return isNaN(d.getTime()) ? '' : toLocalDateString(d)
  }

  // 格式化時間顯示
  const formatTime = (timestamp) => {
    const date = normalizeTimestamp(timestamp)
    return date
      ? date.toLocaleTimeString('zh-TW', {
          hour: '2-digit',
          minute: '2-digit',
        })
      : '-'
  }

  // 格式化日期顯示
  const formatDate = (timestamp) => {
    const date = normalizeTimestamp(timestamp)
    return date ? date.toLocaleDateString('zh-TW') : '-'
  }

  // 格式化日期顯示（簡短版）
  const formatShortDate = (timestamp) => {
    const date = normalizeTimestamp(timestamp)
    return date
      ? date.toLocaleDateString('zh-TW', {
          month: '2-digit',
          day: '2-digit',
        })
      : '-'
  }

  // 獲取當前時間
  const getCurrentTime = () => {
    const now = new Date()
    return {
      date: toLocalDateString(now),
      time: now.toTimeString().slice(0, 5),
      timestamp: now,
    }
  }

  // 獲取今天的日期字符串
  const getTodayString = () => todayString()

  // 計算睡眠時長
  const calculateSleepDuration = (sleepTime, wakeTime) => {
    if (!sleepTime || !wakeTime) return null

    const sleep = normalizeTimestamp(sleepTime)
    const wake = normalizeTimestamp(wakeTime)

    if (!sleep || !wake) return null

    // 處理跨日情況
    let wakeDateTime = new Date(wake)
    if (wakeDateTime < sleep) {
      wakeDateTime.setDate(wakeDateTime.getDate() + 1)
    }

    const minutes = Math.round((wakeDateTime - sleep) / 60000)
    return minutes >= 0 ? minutes : null
  }

  // 計算入睡時間
  const calculateFallAsleepDuration = (bedTime, sleepTime) => {
    if (!bedTime || !sleepTime) return null

    const bed = normalizeTimestamp(bedTime)
    const sleep = normalizeTimestamp(sleepTime)

    if (!bed || !sleep) return null

    // 處理跨日情況
    let sleepDateTime = new Date(sleep)
    if (sleepDateTime < bed) {
      sleepDateTime.setDate(sleepDateTime.getDate() + 1)
    }

    const minutes = Math.round((sleepDateTime - bed) / 60000)
    return minutes >= 0 ? minutes : null
  }

  // 檢查是否為夜間睡眠
  const isNightSleep = (timestamp) => {
    const date = normalizeTimestamp(timestamp)
    if (!date) return false

    const hour = date.getHours()
    return hour >= 18 || hour < 9
  }

  // 生成備份檔案名稱
  const generateBackupFilename = (babyName) => {
    const now = new Date()
    const dateStr = toLocalDateString(now)
    const timeStr = now.toTimeString().slice(0, 5).replace(':', '')
    return `${babyName}_sleep_backup_${dateStr}_${timeStr}.json`
  }

  return {
    calculateAge,
    formatDuration,
    normalizeTimestamp,
    getLocalDateString,
    formatTime,
    formatDate,
    formatShortDate,
    getCurrentTime,
    getTodayString,
    calculateSleepDuration,
    calculateFallAsleepDuration,
    isNightSleep,
    generateBackupFilename,
  }
}
