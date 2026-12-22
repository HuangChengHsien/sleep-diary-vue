// src/composables/useEventTracking.js
// 事件記錄追蹤 - 本地儲存版（不需要帳號）

import { ref } from 'vue'
import { useLocalDB } from './useLocalDB'
import { useDiaryUtils } from './useDiaryUtils'
import { getLocalDateString, getTodayString } from '@/lib/local-date.js'

// 舊版英文代碼的顯示名稱；其餘類型直接存中文
const EVENT_NAMES = {
  feed: '餵奶',
  diaper: '換尿布',
  play: '玩耍',
  cry: '哭泣',
  medicine: '餵藥',
  bath: '洗澡',
  other: '其他',
}
const eventTypeName = (type) => EVENT_NAMES[type] || type || '其他事件'

// 編輯視窗「事件說明」欄的初始內容
export const eventDescriptionOf = (record) =>
  record.quickEvent || record.notes || (record.eventType ? eventTypeName(record.eventType) : '')

export function useEventTracking() {
  const { getEventRecord, saveEventRecord, deleteEventRecord } = useLocalDB()
  const { normalizeTimestamp, getCurrentTime, formatTime, formatShortDate } = useDiaryUtils()

  const currentFilter = ref('today')

  // icon 是 AppIcon 的名稱（Lucide 線條圖示）；介面不用 emoji。資料庫只存 event 純文字
  const quickEventButtons = ref([
    { id: 'feed', icon: 'milk', text: '喝奶', event: '喝奶' },
    { id: 'breakfast', icon: 'croissant', text: '早餐', event: '早餐' },
    { id: 'lunch', icon: 'sandwich', text: '午餐', event: '午餐' },
    { id: 'dinner', icon: 'soup', text: '晚餐', event: '晚餐' },
    { id: 'snack', icon: 'cookie', text: '宵夜', event: '宵夜' },
    { id: 'eat', icon: 'utensils', text: '進食', event: '進食' },
    { id: 'cry', icon: 'frown', text: '哭泣', event: '哭' },
    { id: 'toilet', icon: 'toilet', text: '上廁所', event: '上廁所' },
    { id: 'diaper', icon: 'baby', text: '換尿布', event: '換尿布' },
    { id: 'bath', icon: 'bath', text: '洗澡', event: '洗澡' },
    { id: 'lotion', icon: 'droplet', text: '塗乳液', event: '塗乳液' },
    { id: 'massage', icon: 'hand', text: '按摩', event: '按摩' },
    { id: 'music', icon: 'music', text: '聽音樂', event: '聽音樂' },
    { id: 'story', icon: 'book-open', text: '說故事', event: '說故事' },
    { id: 'reading', icon: 'book-heart', text: '親子共讀', event: '親子共讀' },
    { id: 'exercise', icon: 'bike', text: '運動', event: '運動' },
    { id: 'play', icon: 'toy-brick', text: '玩耍', event: '玩耍' },
    { id: 'tutor', icon: 'school', text: '補習/家教', event: '補習/家教' },
    { id: 'study', icon: 'book-open-text', text: '讀書', event: '讀書' },
    { id: 'homework', icon: 'pencil', text: '寫作業', event: '寫作業' },
    { id: 'medicine', icon: 'pill', text: '藥物', event: '藥物' },
    { id: 'tea', icon: 'coffee', text: '喝茶或咖啡', event: '喝茶或咖啡' },
    { id: 'screen', icon: 'smartphone', text: '使用3C產品', event: '使用3C產品' },
  ])

  const eventTypeOptions = ref([
    { value: 'other', text: '其他' },
    { value: '喝奶', text: '喝奶' },
    { value: '早餐', text: '早餐' },
    { value: '午餐', text: '午餐' },
    { value: '晚餐', text: '晚餐' },
    { value: '宵夜', text: '宵夜' },
    { value: '進食', text: '進食' },
    { value: '哭', text: '哭泣' },
    { value: '上廁所', text: '上廁所' },
    { value: '換尿布', text: '換尿布' },
    { value: '洗澡', text: '洗澡' },
    { value: '塗乳液', text: '塗乳液' },
    { value: '按摩', text: '按摩' },
    { value: '聽音樂', text: '聽音樂' },
    { value: '說故事', text: '說故事' },
    { value: '親子共讀', text: '親子共讀' },
    { value: '補習/家教', text: '補習/家教' },
    { value: '讀書', text: '讀書' },
    { value: '寫作業', text: '寫作業' },
    { value: '藥物', text: '藥物' },
    { value: '喝茶或咖啡', text: '喝茶或咖啡' },
    { value: '使用3C產品', text: '使用3C產品' },
    { value: '運動', text: '運動' },
    { value: '玩耍', text: '玩耍' },
  ])

  // 快速新增事件
  const addQuickEvent = async (currentBabyId, eventText, updateCallback) => {
    if (!currentBabyId) throw new Error('請先選擇個案')

    const { timestamp } = getCurrentTime()
    const record = {
      type: 'event',
      quickEvent: eventText,
      timestamp: timestamp.toISOString(),
      created: new Date(),
    }

    await saveEventRecord(currentBabyId, record)
    updateCallback?.()
    return `已記錄: ${eventText}`
  }

  // 手動新增事件
  const addManualEvent = async (currentBabyId, formData, updateCallback) => {
    if (!currentBabyId) throw new Error('請先選擇個案')

    const { eventType, eventDate, eventTime, notes } = formData
    if (!eventDate || !eventTime) throw new Error('請設定日期和時間')

    const record = {
      type: 'event',
      eventType,
      timestamp: new Date(`${eventDate}T${eventTime}`).toISOString(),
      notes,
      created: new Date(),
    }

    await saveEventRecord(currentBabyId, record)
    updateCallback?.()
    return '事件已成功記錄'
  }

  // 編輯事件記錄
  const editEventRecord = async (currentBabyId, recordId, formData, updateCallback) => {
    if (!currentBabyId) throw new Error('請先選擇個案')

    const { eventDate, eventTime, notes } = formData
    if (!eventDate || !eventTime) throw new Error('請設定日期和時間')

    const timestamp = new Date(`${eventDate}T${eventTime}:00`)
    if (isNaN(timestamp.getTime())) throw new Error('日期時間格式錯誤')

    // db.put 是整筆取代，先取回原紀錄，事件類型與建立時間才不會在編輯時被清掉
    const existing = (await getEventRecord(recordId)) || { type: 'event', eventType: 'other' }
    const text = (notes || '').trim()
    const updatedData = {
      ...existing,
      id: recordId,
      timestamp: timestamp.toISOString(),
      updated: new Date().toISOString(),
    }
    // 說明沒改（例如只改時間）就不動類型與內容
    if (text !== eventDescriptionOf(existing)) {
      if (existing.quickEvent) updatedData.quickEvent = text
      else updatedData.notes = text
    }

    await saveEventRecord(currentBabyId, updatedData)
    updateCallback?.()
    return '事件記錄已更新'
  }

  // 刪除事件記錄
  const removeEventRecord = async (currentBabyId, recordId, updateCallback) => {
    if (!currentBabyId) throw new Error('請先選擇個案')
    await deleteEventRecord(currentBabyId, recordId)
    updateCallback?.()
    return '事件記錄已刪除'
  }

  // 篩選事件記錄
  const filterEventRecords = (records, filterDate = currentFilter.value) => {
    if (filterDate === 'all') return [...records]

    const targetDate = filterDate === 'today' ? getTodayString() : filterDate

    return records.filter((record) => {
      const dt = normalizeTimestamp(record.timestamp)
      return dt ? getLocalDateString(dt) === targetDate : false
    })
  }

  // 格式化事件記錄顯示
  const formatEventRecordForDisplay = (record) => {
    let eventText = ''
    if (record.quickEvent) {
      eventText = record.quickEvent
    } else {
      eventText = eventTypeName(record.eventType)
      if (record.notes) eventText += `: ${record.notes}`
    }

    const recordTimestamp = normalizeTimestamp(record.timestamp)
    return {
      id: record.id,
      date: formatShortDate(recordTimestamp),
      time: formatTime(recordTimestamp),
      description: eventText,
      fullTimestamp: recordTimestamp,
    }
  }

  // 計算今日摘要
  const calculateTodaySummary = (eventRecords, sleepRecords) => {
    const today = getTodayString()

    const todayEvents = eventRecords.filter((r) => {
      const dt = normalizeTimestamp(r.timestamp)
      return dt ? getLocalDateString(dt) === today : false
    })

    let feedCount = 0
    todayEvents.forEach((r) => {
      if (
        (r.type === 'event' && ['feed', '喝奶'].includes(r.eventType)) ||
        (r.quickEvent && r.quickEvent.includes('奶'))
      )
        feedCount++
    })

    const todaySleep = sleepRecords.filter((r) => {
      const dt = normalizeTimestamp(r.sleepTimestamp) || normalizeTimestamp(r.created)
      return dt ? getLocalDateString(dt) === today : false
    })

    let totalSleepMinutes = 0,
      sleepCount = 0
    todaySleep.forEach((r) => {
      if (r.sleepTimestamp && r.wakeTimestamp) {
        const s = normalizeTimestamp(r.sleepTimestamp)
        const w = normalizeTimestamp(r.wakeTimestamp)
        if (s && w) {
          const mins = Math.floor((w - s) / 60000)
          if (mins > 0) {
            totalSleepMinutes += mins
            sleepCount++
          }
        }
      }
    })

    return { totalSleepMinutes, sleepCount, feedCount }
  }

  const setFilterDate = (date) => {
    currentFilter.value = date
  }
  const setFilterToToday = () => {
    const today = getTodayString()
    currentFilter.value = today
    return today
  }

  return {
    currentFilter,
    quickEventButtons,
    eventTypeOptions,
    addQuickEvent,
    addManualEvent,
    editEventRecord,
    removeEventRecord,
    filterEventRecords,
    formatEventRecordForDisplay,
    calculateTodaySummary,
    setFilterDate,
    setFilterToToday,
  }
}
