// src/composables/useSleepTracking.spec.js
// 即時按鈕與編輯的整段流程。資料庫換成記憶體裡的 Map；整套測試固定在 Asia/Taipei。

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

const store = new Map()
vi.mock('./useLocalDB', () => ({
  useLocalDB: () => ({
    saveSleepRecord: async (babyId, record) => {
      store.set(record.id, JSON.parse(JSON.stringify({ ...record, babyId })))
    },
    getSleepRecord: async (id) => store.get(id) || null,
    deleteSleepRecord: async (babyId, id) => store.delete(id),
  }),
}))

import { useSleepTracking } from './useSleepTracking'
import { formDateForRecord } from '@/lib/sleep-session.js'

const BABY = 'baby_1'
const records = () => [...store.values()]
const hhmm = (iso) => (iso ? new Date(iso).toTimeString().slice(0, 5) : '')
const setNow = (s) => vi.setSystemTime(new Date(s))

beforeEach(() => {
  store.clear()
  vi.useFakeTimers()
})
afterEach(() => vi.useRealTimers())

describe('即時按鈕', () => {
  const pressNight = async (t, bed, sleep, wake) => {
    setNow(bed)
    await t.setBedtime(BABY, records())
    setNow(sleep)
    await t.setSleepTime(BABY, records())
    setNow(wake)
    return t.setWakeTime(BABY, records())
  }

  it('晚上上床、隔天 8 點後按起床可以存（舊版丟出「找不到對應的睡眠記錄」）', async () => {
    const t = useSleepTracking()
    await expect(
      pressNight(t, '2026-12-13T21:00:00', '2026-12-13T21:20:00', '2026-12-14T08:30:00'),
    ).resolves.toBe('已記錄起床時間')

    const [r] = records()
    expect(records()).toHaveLength(1)
    expect(new Date(r.wakeTimestamp).getTime()).toBe(new Date('2026-12-14T08:30:00').getTime())
    expect(r.date).toBe('2026-12-13')
  })

  it('重新整理後，8 點後仍還原成「睡眠中」', async () => {
    const t = useSleepTracking()
    setNow('2026-12-13T21:00:00')
    await t.setBedtime(BABY, records())
    setNow('2026-12-13T21:20:00')
    await t.setSleepTime(BABY, records())

    setNow('2026-12-14T08:30:00')
    const fresh = useSleepTracking()
    fresh.checkCurrentSleepStatus(records())
    expect(fresh.buttonStates.value.showWakeBtn).toBe(true)
  })

  it('7:50 上床、8:10 入睡仍是同一筆（舊版拆成兩筆）', async () => {
    const t = useSleepTracking()
    setNow('2026-12-14T07:50:00')
    await t.setBedtime(BABY, records())
    setNow('2026-12-14T08:10:00')
    await t.setSleepTime(BABY, records())
    expect(records()).toHaveLength(1)
  })

  it('前一晚忘了按起床，超過 18 小時後重新開始新的一筆', async () => {
    const t = useSleepTracking()
    setNow('2026-12-13T21:00:00')
    await t.setBedtime(BABY, records())
    setNow('2026-12-13T21:20:00')
    await t.setSleepTime(BABY, records())

    setNow('2026-12-14T20:30:00')
    const fresh = useSleepTracking()
    fresh.checkCurrentSleepStatus(records())
    expect(fresh.buttonStates.value.showBedtimeBtn).toBe(true)
    await fresh.setBedtime(BABY, records())
    expect(records()).toHaveLength(2)
  })
})

describe('手動新增的日期', () => {
  it('凌晨入睡歸前一晚，不再多減一天', async () => {
    setNow('2026-12-14T09:30:00')
    const t = useSleepTracking()
    await t.addManualSleepRecord(BABY, {
      date: '2026-12-13',
      bedtime: '23:30',
      sleepTime: '01:00',
      wakeTime: '07:00',
      wakeCount: 0,
      notes: '',
    })
    expect(records()[0].date).toBe('2026-12-13')
  })
})

it('手動新增：三個時間都沒填就不存', async () => {
  const form = { date: '2026-12-13', bedtime: '', sleepTime: '', wakeTime: '' }
  await expect(useSleepTracking().addManualSleepRecord(BABY, form)).rejects.toThrow('至少填一個時間')
  expect(records()).toHaveLength(0)
})

describe('編輯', () => {
  // 照編輯對話框的做法組表單：日期 = formDateForRecord，時間 = HH:mm
  const formFor = (r) => ({
    date: formDateForRecord(r),
    bedtime: hhmm(r.bedTimestamp),
    sleepTime: hhmm(r.sleepTimestamp),
    wakeTime: hhmm(r.wakeTimestamp),
    wakeCount: r.wakeCount || 0,
    notes: r.notes || '',
  })

  const manual = [
    ['2026-12-13', '23:30', '01:00', '07:00'],
    ['2026-12-13', '00:30', '01:00', '07:00'],
    ['2026-12-13', '10:00', '10:30', '11:30'],
  ]

  for (const [date, bedtime, sleepTime, wakeTime] of manual) {
    it(`打開不改直接存，時間不變：${date} ${bedtime}/${sleepTime}/${wakeTime}`, async () => {
      setNow('2026-12-15T12:00:00')
      const t = useSleepTracking()
      await t.addManualSleepRecord(BABY, {
        date,
        bedtime,
        sleepTime,
        wakeTime,
        wakeCount: 0,
        notes: '',
      })
      const before = records()[0]

      await t.editSleepRecord(BABY, before.id, formFor(before))
      const after = store.get(before.id)

      for (const key of ['bedTimestamp', 'sleepTimestamp', 'wakeTimestamp']) {
        expect(new Date(after[key]).getTime()).toBe(new Date(before[key]).getTime())
      }
      expect(after.date).toBe(before.date)
    })
  }

  it('舊版存錯的 date 不影響編輯', async () => {
    store.set('old', {
      id: 'old',
      babyId: BABY,
      date: '2026-12-11', // 舊版 UTC 算錯的值（應為 12-12）
      bedTimestamp: new Date('2026-12-13T00:30:00').toISOString(),
      sleepTimestamp: new Date('2026-12-13T01:00:00').toISOString(),
      wakeTimestamp: new Date('2026-12-13T07:00:00').toISOString(),
    })
    const t = useSleepTracking()
    const before = store.get('old')
    await t.editSleepRecord(BABY, 'old', formFor(before))
    const after = store.get('old')

    expect(new Date(after.sleepTimestamp).getTime()).toBe(new Date('2026-12-13T01:00:00').getTime())
    expect(after.date).toBe('2026-12-12')
  })
})

describe('首次填寫時間與記錄方式', () => {
  it('即時按鈕：上床那一下記下時間，方式為 live', async () => {
    setNow('2026-12-13T21:00:00')
    const t = useSleepTracking()
    await t.setBedtime(BABY, records())
    const [r] = records()
    expect(r.entryMethod).toBe('live')
    expect(new Date(r.firstEnteredAt).getTime()).toBe(new Date('2026-12-13T21:00:00').getTime())
  })

  it('手動輸入：存檔當下記下時間，方式為 manual', async () => {
    setNow('2026-12-16T10:00:00')
    const t = useSleepTracking()
    await t.addManualSleepRecord(BABY, {
      date: '2026-12-13',
      bedtime: '21:00',
      sleepTime: '21:20',
      wakeTime: '07:00',
      wakeCount: 0,
      notes: '',
    })
    const [r] = records()
    expect(r.entryMethod).toBe('manual')
    expect(new Date(r.firstEnteredAt).getTime()).toBe(new Date('2026-12-16T10:00:00').getTime())
  })

  it('編輯不改建立時間、首次填寫時間與方式，另記修改時間', async () => {
    setNow('2026-12-14T08:00:00')
    const t = useSleepTracking()
    await t.addManualSleepRecord(BABY, {
      date: '2026-12-13',
      bedtime: '21:00',
      sleepTime: '21:20',
      wakeTime: '07:00',
      wakeCount: 0,
      notes: '',
    })
    const before = records()[0]

    setNow('2026-12-20T09:00:00')
    await t.editSleepRecord(BABY, before.id, {
      date: '2026-12-13',
      bedtime: '21:10',
      sleepTime: '21:20',
      wakeTime: '07:00',
      wakeCount: 1,
      notes: '改過',
    })
    const after = store.get(before.id)
    expect(after.created).toBe(before.created)
    expect(after.firstEnteredAt).toBe(before.firstEnteredAt)
    expect(after.entryMethod).toBe('manual')
    expect(new Date(after.updatedAt).getTime()).toBe(new Date('2026-12-20T09:00:00').getTime())
  })
})
