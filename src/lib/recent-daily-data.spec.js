import { it, expect } from 'vitest'
import { recentDailyData } from './chart-calc.js'

const now = new Date('2026-12-22T00:30:00')
const days = ['2026-12-22', '2026-11-01', '2026-12-16', '2026-12-15'].map((date) => ({ date }))
const dates = (range) => recentDailyData(days, range, now).map((d) => d.date)

it('最近 7 天＝含今天的 7 個日曆日，不會用更早的日子補滿', () => {
  expect(dates('7')).toEqual(['2026-12-16', '2026-12-22'])
})

it('全部：由舊到新', () => {
  expect(dates('all')).toEqual(['2026-11-01', '2026-12-15', '2026-12-16', '2026-12-22'])
})
