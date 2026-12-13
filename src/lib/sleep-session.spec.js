// src/lib/sleep-session.spec.js
// 整套測試固定在 Asia/Taipei（見 vite.config.js 的 test.env）。

import { describe, it, expect } from 'vitest'
import {
  recordNightDate,
  formDateForRecord,
  findOpenSleepRecord,
  OPEN_SESSION_MAX_HOURS,
} from './sleep-session.js'
import { buildRecordTimestamps } from './sleep-record-input.js'

const at = (s) => new Date(s)

describe('recordNightDate', () => {
  it('凌晨入睡歸前一晚', () => {
    expect(recordNightDate({ sleepTimestamp: '2026-12-14T01:00:00' })).toBe('2026-12-13')
  })

  it('晚上入睡就是當晚', () => {
    expect(recordNightDate({ sleepTimestamp: '2026-12-13T21:30:00' })).toBe('2026-12-13')
  })

  it('白天小睡是當天', () => {
    expect(recordNightDate({ sleepTimestamp: '2026-12-13T10:30:00' })).toBe('2026-12-13')
  })

  it('不採用存下來的 date（舊版可能用 UTC 存錯）', () => {
    expect(recordNightDate({ date: '2026-12-11', sleepTimestamp: '2026-12-13T01:00:00' })).toBe(
      '2026-12-12',
    )
  })

  it('沒有入睡時間時用上床時間，再沒有用起床時間', () => {
    expect(recordNightDate({ bedTimestamp: '2026-12-13T21:00:00' })).toBe('2026-12-13')
    expect(recordNightDate({ wakeTimestamp: '2026-12-14T07:00:00' })).toBe('2026-12-13')
  })

  it('完全沒有時間戳時退回 date，再沒有回傳 null', () => {
    expect(recordNightDate({ date: '2026-12-13' })).toBe('2026-12-13')
    expect(recordNightDate({})).toBeNull()
    expect(recordNightDate(null)).toBeNull()
  })
})

describe('formDateForRecord', () => {
  it('用最早那個時間點的本地日期', () => {
    expect(
      formDateForRecord({
        bedTimestamp: '2026-12-13T23:30:00',
        sleepTimestamp: '2026-12-14T01:00:00',
      }),
    ).toBe('2026-12-13')
    expect(formDateForRecord({ bedTimestamp: '2026-12-14T00:30:00' })).toBe('2026-12-14')
  })

  it('沒有時間戳時退回 date', () => {
    expect(formDateForRecord({ date: '2026-12-13' })).toBe('2026-12-13')
    expect(formDateForRecord({})).toBe('')
  })

  // 編輯對話框的行為：表單日期 = formDateForRecord，時間 = 各時間戳的 HH:mm。
  // 打開不改直接存，buildRecordTimestamps 組回來的時間必須和原本一模一樣。
  const hhmm = (iso) => (iso ? new Date(iso).toTimeString().slice(0, 5) : '')
  const roundTrip = (record) =>
    buildRecordTimestamps({
      date: formDateForRecord(record),
      bedtime: hhmm(record.bedTimestamp),
      sleepTime: hhmm(record.sleepTimestamp),
      wakeTime: hhmm(record.wakeTimestamp),
    })

  const cases = {
    '晚上睡、早上起': ['2026-12-13T21:00:00', '2026-12-13T21:30:00', '2026-12-14T07:00:00'],
    '午夜前上床、午夜後入睡': ['2026-12-13T23:30:00', '2026-12-14T01:00:00', '2026-12-14T07:00:00'],
    '凌晨上床（舊版會往前移 48 小時）': [
      '2026-12-14T00:30:00',
      '2026-12-14T01:00:00',
      '2026-12-14T07:00:00',
    ],
    '早上小睡（舊版會往前移 24 小時）': [
      '2026-12-13T10:00:00',
      '2026-12-13T10:30:00',
      '2026-12-13T11:30:00',
    ],
    '只有上床和入睡（還沒起床）': ['2026-12-14T00:30:00', '2026-12-14T00:50:00', null],
  }

  for (const [name, [bed, sleep, wake]] of Object.entries(cases)) {
    it(`打開不改直接存，時間不變：${name}`, () => {
      const record = { bedTimestamp: bed, sleepTimestamp: sleep, wakeTimestamp: wake }
      const rebuilt = roundTrip(record)
      expect(rebuilt.bedTimestamp?.getTime()).toBe(at(bed).getTime())
      expect(rebuilt.sleepTimestamp?.getTime()).toBe(at(sleep).getTime())
      expect(rebuilt.wakeTimestamp?.getTime() ?? null).toBe(wake ? at(wake).getTime() : null)
    })
  }
})

describe('findOpenSleepRecord', () => {
  const night = {
    id: 'n',
    bedTimestamp: '2026-12-13T21:00:00',
    sleepTimestamp: '2026-12-13T21:20:00',
  }

  it('晚上睡、隔天 8 點後仍找得到（舊版在這裡找不到）', () => {
    expect(findOpenSleepRecord([night], at('2026-12-14T08:30:00'))?.id).toBe('n')
    expect(findOpenSleepRecord([night], at('2026-12-14T11:00:00'))?.id).toBe('n')
  })

  it('已經有起床時間的不算', () => {
    const done = { ...night, wakeTimestamp: '2026-12-14T07:00:00' }
    expect(findOpenSleepRecord([done], at('2026-12-14T08:00:00'))).toBeNull()
  })

  it(`超過 ${OPEN_SESSION_MAX_HOURS} 小時視為忘了按起床`, () => {
    expect(findOpenSleepRecord([night], at('2026-12-14T15:19:00'))?.id).toBe('n')
    expect(findOpenSleepRecord([night], at('2026-12-14T15:21:00'))).toBeNull()
  })

  it('時間在未來的不算', () => {
    expect(findOpenSleepRecord([night], at('2026-12-13T20:00:00'))).toBeNull()
  })

  it('多筆時取最近的一筆', () => {
    const nap = { id: 'nap', bedTimestamp: '2026-12-14T13:00:00' }
    expect(findOpenSleepRecord([night, nap], at('2026-12-14T13:05:00'))?.id).toBe('nap')
  })

  it('requireSleep：只接續已經記了入睡的', () => {
    const inBed = { id: 'b', bedTimestamp: '2026-12-13T21:00:00' }
    expect(findOpenSleepRecord([inBed], at('2026-12-13T22:00:00'))?.id).toBe('b')
    expect(
      findOpenSleepRecord([inBed], at('2026-12-13T22:00:00'), { requireSleep: true }),
    ).toBeNull()
  })
})
