// src/lib/record-completeness.spec.js
// 整套測試固定在 Asia/Taipei（見 vite.config.js 的 test.env）。

import { describe, it, expect } from 'vitest'
import {
  summarizeRecordCompleteness,
  formatRecordCompleteness,
  MAX_LISTED_MISSING_DATES,
} from './record-completeness.js'
import { recentSleepRecords } from './chart-calc.js'

const iso = (s) => new Date(s).toISOString()

// 一晚：dateStr 21:00 上床、21:20 入睡、隔天 07:00 起床
const night = (dateStr, extra = {}) => {
  const next = new Date(`${dateStr}T12:00:00`)
  next.setDate(next.getDate() + 1)
  const nextStr = next.toISOString().slice(0, 10) // 中午，不會跨日
  return {
    id: `n_${dateStr}`,
    bedTimestamp: iso(`${dateStr}T21:00:00`),
    sleepTimestamp: iso(`${dateStr}T21:20:00`),
    wakeTimestamp: iso(`${nextStr}T07:00:00`),
    ...extra,
  }
}
const live = (d, extra) =>
  night(d, { entryMethod: 'live', firstEnteredAt: iso(`${d}T21:00:00`), ...extra })
// 手動輸入，隔 hours 小時（從起床算）才存
const manual = (d, hours) => {
  const r = night(d)
  const entered = new Date(new Date(r.wakeTimestamp).getTime() + hours * 3600000)
  return { ...r, entryMethod: 'manual', firstEnteredAt: entered.toISOString() }
}

const NOW = new Date('2026-12-14T15:00:00') // 12/14 下午：今晚（12/14）還沒開始

describe('範圍', () => {
  it('7 天：含今天的 7 個日期，今晚沒紀錄就不算（6 晚）', () => {
    const records = ['2026-12-01', '2026-12-13'].map((d) => live(d))
    const s = summarizeRecordCompleteness(records, '7', NOW)
    expect(s.startDate).toBe('2026-12-08')
    expect(s.endDate).toBe('2026-12-13')
    expect(s.nightCount).toBe(6)
  })

  it('今晚已經有紀錄就算進去，起始日不變', () => {
    const records = [live('2026-12-01'), live('2026-12-13'), live('2026-12-14')]
    const s = summarizeRecordCompleteness(records, '7', new Date('2026-12-14T23:00:00'))
    expect(s.startDate).toBe('2026-12-08')
    expect(s.endDate).toBe('2026-12-14')
    expect(s.nightCount).toBe(7)
  })

  it('有紀錄的晚數與統計卡取到的晚數相同', () => {
    const records = Array.from({ length: 14 }, (_, i) =>
      live(`2026-12-${String(i + 1).padStart(2, '0')}`),
    )
    for (const time of ['2026-12-15T00:30:00', '2026-12-15T08:00:00', '2026-12-15T15:00:00']) {
      const now = new Date(time)
      expect(summarizeRecordCompleteness(records, '7', now).recordedCount).toBe(
        recentSleepRecords(records, '7', now).length,
      )
    }
  })

  it('第一筆紀錄之前的晚上不算', () => {
    const records = [live('2026-12-11'), live('2026-12-13')]
    const s = summarizeRecordCompleteness(records, '14', NOW)
    expect(s.startDate).toBe('2026-12-11')
    expect(s.nightCount).toBe(3)
    expect(s.missingDates).toEqual(['2026-12-12'])
  })

  it('全部：從第一筆夜晚紀錄開始', () => {
    const records = [live('2026-11-20'), live('2026-12-13')]
    const s = summarizeRecordCompleteness(records, 'all', NOW)
    expect(s.startDate).toBe('2026-11-20')
    expect(s.nightCount).toBe(24)
  })

  it('凌晨入睡的紀錄歸前一晚', () => {
    const r = {
      bedTimestamp: iso('2026-12-13T23:30:00'),
      sleepTimestamp: iso('2026-12-14T01:00:00'),
      wakeTimestamp: iso('2026-12-14T07:00:00'),
      entryMethod: 'live',
    }
    const s = summarizeRecordCompleteness([r], '7', NOW)
    expect(s.endDate).toBe('2026-12-13')
    expect(s.recordedCount).toBe(1)
  })

  it('只有白天小睡的日子算沒有紀錄', () => {
    const nap = {
      bedTimestamp: iso('2026-12-12T13:00:00'),
      sleepTimestamp: iso('2026-12-12T13:20:00'),
      wakeTimestamp: iso('2026-12-12T14:30:00'),
      entryMethod: 'live',
    }
    const s = summarizeRecordCompleteness([live('2026-12-11'), nap, live('2026-12-13')], '7', NOW)
    expect(s.missingDates).toEqual(['2026-12-12'])
  })

  it('上床時間上下午選錯（白天上床、夜裡入睡）仍算這晚有紀錄', () => {
    const r = {
      bedTimestamp: iso('2026-12-13T09:30:00'),
      sleepTimestamp: iso('2026-12-13T21:40:00'),
      wakeTimestamp: iso('2026-12-14T07:00:00'),
    }
    const s = summarizeRecordCompleteness([live('2026-12-12'), r], '7', NOW)
    expect(s.missingDates).toEqual([])
  })

  it('沒有任何夜晚紀錄時回傳 null', () => {
    expect(summarizeRecordCompleteness([], '7', NOW)).toBeNull()
    expect(formatRecordCompleteness(null)).toBeNull()
  })
})

describe('記錄方式', () => {
  it('即時、手動（依起床後多久輸入）、舊資料分開計', () => {
    const records = [
      live('2026-12-07'),
      manual('2026-12-08', 2), // 起床後 2 小時
      manual('2026-12-09', 24), // 剛好 24 小時：算 24 小時內
      manual('2026-12-10', 30), // 1–3 天
      manual('2026-12-11', 100), // 超過 3 天
      night('2026-12-12'), // 舊資料：沒有記錄方式
      live('2026-12-13'),
    ]
    const s = summarizeRecordCompleteness(records, '14', NOW)
    expect(s.live).toBe(2)
    expect(s.manual).toEqual({ soon: 2, later: 1, late: 1 })
    expect(s.unknown).toBe(1)
    expect(s.recordedCount).toBe(7)
  })

  it('手動但沒有首次填寫時間（例如舊備份）算無法得知', () => {
    const r = { ...night('2026-12-13'), entryMethod: 'manual' }
    expect(summarizeRecordCompleteness([r], '7', NOW).unknown).toBe(1)
  })

  it('一晚多筆時看第一筆', () => {
    const first = live('2026-12-13')
    const backToBed = {
      bedTimestamp: iso('2026-12-14T03:00:00'),
      sleepTimestamp: iso('2026-12-14T03:30:00'),
      wakeTimestamp: iso('2026-12-14T07:00:00'),
      entryMethod: 'manual',
      firstEnteredAt: iso('2026-12-20T09:00:00'),
    }
    const s = summarizeRecordCompleteness([backToBed, first], '7', NOW)
    expect(s.recordedCount).toBe(1)
    expect(s.live).toBe(1)
    expect(s.manual).toEqual({ soon: 0, later: 0, late: 0 })
  })

  it('整晚都標為不列入分析才算「標為不列入分析」', () => {
    const records = [live('2026-12-12', { excludedFromAnalysis: true }), live('2026-12-13')]
    const s = summarizeRecordCompleteness(records, '7', NOW)
    expect(s.excludedCount).toBe(1)
    expect(s.recordedCount).toBe(2)
  })
})

describe('報告文字', () => {
  it('完整範例', () => {
    const records = [
      live('2026-12-07'),
      live('2026-12-08', { excludedFromAnalysis: true }),
      manual('2026-12-10', 2),
      manual('2026-12-11', 30),
      night('2026-12-13'),
    ]
    const text = formatRecordCompleteness(summarizeRecordCompleteness(records, '14', NOW))
    expect(text.title).toBe('12/7–12/13，共 7 晚；一晚以早上 9 點為分界')
    expect(text.lines).toEqual([
      '有紀錄 5 晚（含 1 晚標為不列入分析），沒有紀錄 2 晚（12/9、12/12）。',
      '即時按鈕記錄 2 晚；手動輸入 2 晚：起床後 24 小時內 1 晚、1–3 天後 1 晚。',
      '另有 1 晚是功能更新前的紀錄，無法得知填寫時間與方式。',
      '這一段只說明紀錄是什麼時候寫的，沒有評分。',
    ])
  })

  it('每晚都有、全部即時：只寫有的分項', () => {
    const records = ['2026-12-11', '2026-12-12', '2026-12-13'].map((d) => live(d))
    const text = formatRecordCompleteness(summarizeRecordCompleteness(records, '7', NOW))
    expect(text.title).toBe('12/11–12/13，共 3 晚；一晚以早上 9 點為分界')
    expect(text.lines).toEqual([
      '有紀錄 3 晚。',
      '即時按鈕記錄 3 晚。',
      '這一段只說明紀錄是什麼時候寫的，沒有評分。',
    ])
  })

  it(`沒有紀錄的日期最多列 ${MAX_LISTED_MISSING_DATES} 個，其餘寫「等」`, () => {
    const records = [live('2026-11-15'), live('2026-12-13')]
    const text = formatRecordCompleteness(summarizeRecordCompleteness(records, '28', NOW))
    expect(text.lines[0]).toBe(
      '有紀錄 1 晚，沒有紀錄 26 晚（11/17、11/18、11/19、11/20、11/21、11/22、11/23等）。',
    )
  })

  it('不用評價或責備的字眼', () => {
    const records = [manual('2026-12-11', 200), night('2026-12-13')]
    const text = formatRecordCompleteness(summarizeRecordCompleteness(records, '7', NOW))
    const all = [text.title, ...text.lines].join('')
    for (const word of ['缺漏', '良好', '需改善', '不完整', '補登', '太晚', '錯']) {
      expect(all).not.toContain(word)
    }
  })
})
