// src/lib/local-date.spec.js
// 整套測試固定在 Asia/Taipei（見 vite.config.js 的 test.env）。

import { describe, it, expect } from 'vitest'
import { getLocalDateString, getLogicalDateString, getTodayString } from './local-date.js'

describe('測試環境', () => {
  it('跑在台灣時區（UTC+8）', () => {
    expect(new Date('2026-12-14T00:00:00').getTimezoneOffset()).toBe(-480)
  })
})

describe('getLocalDateString', () => {
  it('台灣早上 8 點前仍是當天（UTC 已經是前一天）', () => {
    const d = new Date('2026-12-14T07:30:00')
    expect(d.toISOString().slice(0, 10)).toBe('2026-12-13') // 舊寫法的錯
    expect(getLocalDateString(d)).toBe('2026-12-14')
  })

  it('深夜也是當天', () => {
    expect(getLocalDateString(new Date('2026-12-13T23:59:00'))).toBe('2026-12-13')
  })
})

describe('getTodayString', () => {
  it('用傳入的時間取本地日期', () => {
    expect(getTodayString(new Date('2026-12-14T00:10:00'))).toBe('2026-12-14')
  })
})

describe('getLogicalDateString', () => {
  it('早上 9 點前歸前一晚', () => {
    expect(getLogicalDateString(new Date('2026-12-14T01:00:00'))).toBe('2026-12-13')
    expect(getLogicalDateString(new Date('2026-12-14T08:59:00'))).toBe('2026-12-13')
  })

  it('9 點起算當天', () => {
    expect(getLogicalDateString(new Date('2026-12-14T09:00:00'))).toBe('2026-12-14')
  })
})
