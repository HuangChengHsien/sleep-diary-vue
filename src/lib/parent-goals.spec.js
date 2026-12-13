// src/lib/parent-goals.spec.js
// 整套測試固定在 Asia/Taipei（見 vite.config.js 的 test.env）。

import { describe, it, expect } from 'vitest'
import {
  GOAL_TEXT_MAX,
  sortGoals,
  validateGoalInput,
  buildGoal,
  goalsOverlapping,
  formatGoalPeriod,
  shortGoalText,
  goalPointRanges,
} from './parent-goals.js'
import { goalBandAnnotations } from './charts/goal-bands.js'
import { nightlyFinalWakes } from './charts/wake-time.js'

const goal = (id, startDate, endDate = null, text = `目標${id}`) => ({
  id,
  text,
  startDate,
  endDate,
  created: `2026-12-01T00:00:0${id}.000Z`,
})

describe('表單檢查', () => {
  const ok = { text: '早上固定時間起床', startDate: '2026-12-01', endDate: '' }
  it('目標文字與開始日期是必填，結束日期可留空', () => {
    expect(validateGoalInput(ok)).toBeNull()
    expect(validateGoalInput({ ...ok, text: '   ' })).toBe('請寫下目標')
    expect(validateGoalInput({ ...ok, startDate: '' })).toBe('請選開始日期')
  })
  it('結束日期不能早於開始日期', () => {
    expect(validateGoalInput({ ...ok, endDate: '2026-11-30' })).toBe('結束日期不能早於開始日期')
    expect(validateGoalInput({ ...ok, endDate: '2026-12-01' })).toBeNull()
  })
  it(`目標最多 ${GOAL_TEXT_MAX} 個字`, () => {
    expect(validateGoalInput({ ...ok, text: '字'.repeat(GOAL_TEXT_MAX) })).toBeNull()
    expect(validateGoalInput({ ...ok, text: '字'.repeat(GOAL_TEXT_MAX + 1) })).toMatch(/最多/)
  })
  it('建立時去掉前後空白，沒有結束日期存 null', () => {
    const g = buildGoal({ text: '  睡前一起看書  ', startDate: '2026-12-01', endDate: '' })
    expect(g.text).toBe('睡前一起看書')
    expect(g.endDate).toBeNull()
    expect(g.id).toMatch(/^goal_\d+$/)
  })
})

describe('期間', () => {
  it('依開始日期排序，略過壞掉的資料', () => {
    const goals = [goal(1, '2026-12-05'), { text: '沒有日期' }, null, goal(2, '2026-12-01')]
    expect(sortGoals(goals).map((g) => g.id)).toEqual([2, 1])
    expect(sortGoals(undefined)).toEqual([])
  })

  it('列出和範圍有重疊的目標', () => {
    const goals = [
      goal(1, '2026-11-01', '2026-11-20'), // 範圍前就結束
      goal(2, '2026-11-25', '2026-12-03'), // 跨進範圍
      goal(3, '2026-12-05'), // 範圍內開始、沒有結束
      goal(4, '2026-12-20'), // 範圍後才開始
    ]
    const ids = goalsOverlapping(goals, '2026-12-01', '2026-12-14').map((g) => g.id)
    expect(ids).toEqual([2, 3])
    expect(goalsOverlapping(goals, null, '2026-12-14').map((g) => g.id)).toEqual([1, 2, 3])
  })

  it('期間文字', () => {
    expect(formatGoalPeriod(goal(1, '2026-12-01'))).toBe('2026/12/1 起')
    expect(formatGoalPeriod(goal(1, '2026-12-01', '2026-12-14'))).toBe('2026/12/1–12/14')
    expect(formatGoalPeriod(goal(1, '2026-12-20', '2027-01-03'))).toBe('2026/12/20–2027/1/3')
    expect(formatGoalPeriod(goal(1, '2026-12-01', '2026-12-01'))).toBe('2026/12/1')
  })

  it('圖上的標籤太長就截短', () => {
    expect(shortGoalText('睡前一起看書')).toBe('睡前一起看書')
    const long = shortGoalText('一二三四五六七八九十一二三四五六七八')
    expect(long).toHaveLength(16)
    expect(long.endsWith('…')).toBe(true)
  })
})

describe('趨勢圖的目標期間', () => {
  const dates = ['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05', '2026-12-08']

  it('找出落在期間內的第一點與最後一點', () => {
    const ranges = goalPointRanges(dates, [
      goal(1, '2026-12-02', '2026-12-05'),
      goal(2, '2026-12-06'),
      goal(3, '2026-12-10'), // 圖上沒有點落在期間內
    ])
    expect(ranges.map(({ goal: g, from, to }) => [g.id, from, to])).toEqual([
      [1, 1, 3],
      [2, 4, 4],
    ])
  })

  it('底色涵蓋整個期間、標上原文，不帶任何比對結果', () => {
    const theme = { borderStrong: '#877b6a', surface: '#ffffff', ink: '#594f44' }
    const ann = goalBandAnnotations(dates, [goal(1, '2026-12-02', '2026-12-05', '固定起床')], theme)
    expect(Object.keys(ann)).toEqual(['goal_0'])
    expect(ann.goal_0).toMatchObject({ type: 'box', xMin: 0.5, xMax: 3.5 })
    // 頭尾不超出圖框
    const edge = goalBandAnnotations(dates, [goal(1, '2026-12-01')], theme)
    expect(edge.goal_0).toMatchObject({ xMin: 0, xMax: 4 })
    expect(ann.goal_0.label.content).toBe('目標：固定起床')
    // 中性色，不用成功或警示色
    expect(ann.goal_0.backgroundColor).toBe('rgba(135, 123, 106, 0.14)')
  })
})

describe('起床時間趨勢：每晚最後一次起床', () => {
  const iso = (s) => new Date(s).toISOString()
  it('一晚多筆取最晚的起床；白天小睡不算；日期是起床那天', () => {
    const records = [
      // 12/13 晚上：先睡到 02:00，再睡到 06:50
      {
        bedTimestamp: iso('2026-12-13T21:00:00'),
        wakeTimestamp: iso('2026-12-14T02:00:00'),
      },
      {
        bedTimestamp: iso('2026-12-14T02:30:00'),
        wakeTimestamp: iso('2026-12-14T06:50:00'),
      },
      // 午睡
      { bedTimestamp: iso('2026-12-14T13:00:00'), wakeTimestamp: iso('2026-12-14T14:30:00') },
      // 12/14 晚上
      { bedTimestamp: iso('2026-12-14T21:10:00'), wakeTimestamp: iso('2026-12-15T07:20:00') },
      // 沒有起床時間
      { bedTimestamp: iso('2026-12-15T21:00:00') },
    ]
    const wakes = nightlyFinalWakes(records)
    expect(wakes.map((w) => [w.date, w.display])).toEqual([
      ['2026-12-14', '06:50'],
      ['2026-12-15', '07:20'],
    ])
  })
})
