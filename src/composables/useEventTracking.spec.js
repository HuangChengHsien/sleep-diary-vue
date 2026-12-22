import { describe, it, expect, beforeEach, vi } from 'vitest'

const store = new Map()
vi.mock('./useLocalDB', () => ({
  useLocalDB: () => ({
    saveEventRecord: async (babyId, record) => {
      store.set(record.id, JSON.parse(JSON.stringify({ ...record, babyId })))
    },
    getEventRecord: async (id) => store.get(id) || null,
    deleteEventRecord: async (babyId, id) => store.delete(id),
  }),
}))

import { useEventTracking, eventDescriptionOf } from './useEventTracking'

const BABY = 'baby_1'
const CREATED = '2026-12-01T00:00:00.000Z'
const put = (fields) => {
  const r = { id: 'e1', type: 'event', timestamp: CREATED, created: CREATED, ...fields }
  store.set(r.id, r)
  return r
}
// 照編輯視窗的做法組表單
const edit = async (record, changes = {}) => {
  const t = useEventTracking()
  await t.editEventRecord(BABY, record.id, {
    eventDate: '2026-12-20',
    eventTime: '08:30',
    notes: eventDescriptionOf(record),
    ...changes,
  })
  const after = store.get(record.id)
  return { after, text: t.formatEventRecordForDisplay(after).description }
}

beforeEach(() => store.clear())

describe('編輯事件', () => {
  it('只改時間：類型、內容、建立時間都不變', async () => {
    for (const fields of [
      { quickEvent: '喝奶' },
      { eventType: '喝奶', notes: '150ml' },
      { eventType: '洗澡', notes: '' },
      { eventType: 'other', notes: '打針' },
    ]) {
      const before = put(fields)
      const { after } = await edit(before)
      expect(after).toMatchObject({ ...fields, created: CREATED })
      expect(new Date(after.timestamp).getTime()).toBe(new Date('2026-12-20T08:30:00').getTime())
    }
  })

  it('改說明：快速事件改文字，手動事件改備註並保留類型', async () => {
    expect((await edit(put({ quickEvent: '喝奶' }), { notes: '喝奶 150ml' })).text).toBe(
      '喝奶 150ml',
    )
    expect((await edit(put({ eventType: '喝奶', notes: '100ml' }), { notes: '150ml' })).text).toBe(
      '喝奶: 150ml',
    )
  })
})

it('餵奶次數包含快速按鈕與手動新增', () => {
  const timestamp = new Date().toISOString()
  const events = [
    { type: 'event', quickEvent: '喝奶', timestamp },
    { type: 'event', eventType: '喝奶', timestamp },
    { type: 'event', eventType: 'feed', timestamp },
    { type: 'event', eventType: '洗澡', timestamp },
  ]
  expect(useEventTracking().calculateTodaySummary(events, []).feedCount).toBe(3)
})
