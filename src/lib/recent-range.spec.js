import { describe, it, expect } from 'vitest'
import {
  rangeStartDate,
  recentSleepRecords,
  recentEvents,
  calculateSleepStatistics,
} from './chart-calc.js'

const sleep = (id, bed, wake) => ({
  id,
  bedTimestamp: bed,
  sleepTimestamp: bed,
  wakeTimestamp: wake,
})
const ids = (list) => list.map((r) => r.id)

describe('最近 N 天＝含今天的 N 個日期', () => {
  it('起始日不受查看時間影響，跨月也正確', () => {
    expect(rangeStartDate('7', new Date('2026-12-22T00:05:00'))).toBe('2026-12-16')
    expect(rangeStartDate('7', new Date('2026-12-22T23:55:00'))).toBe('2026-12-16')
    expect(rangeStartDate('14', new Date('2026-12-05T12:00:00'))).toBe('2026-11-22')
    expect(rangeStartDate('all')).toBe(null)
  })

  const records = [
    sleep('前一晚', '2026-12-15T21:00:00', '2026-12-16T02:00:00'),
    sleep('前一晚再睡', '2026-12-16T03:00:00', '2026-12-16T07:00:00'),
    sleep('首日小睡', '2026-12-16T13:00:00', '2026-12-16T14:00:00'),
    sleep('首日夜晚', '2026-12-16T21:00:00', '2026-12-17T07:00:00'),
    sleep('今天', '2026-12-22T13:00:00', '2026-12-22T14:00:00'),
  ]

  it('同一天早上和晚上查看，取到的紀錄相同', () => {
    const expected = ['首日小睡', '首日夜晚', '今天']
    expect(ids(recentSleepRecords(records, '7', new Date('2026-12-22T08:00:00')))).toEqual(expected)
    expect(ids(recentSleepRecords(records, '7', new Date('2026-12-22T22:00:00')))).toEqual(expected)
  })

  it('範圍外那一晚的後半段不會被當成凌晨 3 點就寢', () => {
    const recent = recentSleepRecords(records, '7', new Date('2026-12-22T15:00:00'))
    expect(calculateSleepStatistics(recent, null).avgNightBedtime).toBe('21:00')
  })

  it('全部：不篩選；沒有入睡時間的保留；沒有資料回傳空陣列', () => {
    expect(recentSleepRecords(records, 'all')).toHaveLength(5)
    expect(recentSleepRecords([{ id: 'x' }], '7')).toHaveLength(1)
    expect(recentSleepRecords(undefined, '7')).toEqual([])
    expect(recentEvents(undefined, 'all')).toEqual([])
  })

  it('事件以日曆日判斷', () => {
    const events = [
      { id: 'a', timestamp: '2026-12-15T23:59:00' },
      { id: 'b', timestamp: '2026-12-16T00:00:00' },
    ]
    expect(ids(recentEvents(events, '7', new Date('2026-12-22T15:00:00')))).toEqual(['b'])
  })
})
