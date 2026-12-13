// src/lib/charts/wake-time.js
// 起床時間趨勢圖：每一晚最後一次起床的時間（與統計卡「夜晚平均起床時間」同一規則：
// 上床在 18:00–09:00 的紀錄算夜晚，以早上 9 點為一晚的分界，取這晚最晚的起床時間）。
// 家長自填的小目標：目標期間加底色、標上原文（goal-bands.js），不比對。
// 橫軸日期是起床那天早上。

import { Chart } from './chart-setup.js'
import {
  chartManager,
  resolveRenderOptions,
  animationOption,
  CHART_FONT_FAMILY,
} from './chart-manager.js'
import { withAlpha } from '@/lib/chart-theme.js'
import { drawNoDataMessage } from './no-data.js'
import { normalizeTimestamp, getLocalDateString, getLogicalDateString } from '@/lib/chart-calc.js'
import { goalBandAnnotations } from './goal-bands.js'

const pad = (n) => String(n).padStart(2, '0')

// 每晚最後一次起床（依時間排序）。抽出來方便測試。
export const nightlyFinalWakes = (sleepData) => {
  const nights = new Map()
  for (const r of sleepData || []) {
    const bed = normalizeTimestamp(r.bedTimestamp)
    const wake = normalizeTimestamp(r.wakeTimestamp)
    if (!bed || !wake) continue
    const bedHour = bed.getHours()
    if (bedHour >= 9 && bedHour < 18) continue // 白天的小睡
    const key = getLogicalDateString(bed)
    const prev = nights.get(key)
    if (!prev || wake > prev) nights.set(key, wake)
  }
  return [...nights.values()]
    .sort((a, b) => a - b)
    .map((wake) => ({
      date: getLocalDateString(wake),
      hours: wake.getHours() + wake.getMinutes() / 60,
      display: `${pad(wake.getHours())}:${pad(wake.getMinutes())}`,
      timestamp: wake,
    }))
}

export const renderWakeTimeChart = (sleepData, goals = [], options) => {
  const { theme, animate } = resolveRenderOptions(options)
  const canvas = document.getElementById('wakeTimeCanvas')
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  chartManager.destroyChart('wakeTime')

  const wakes = nightlyFinalWakes(sleepData).slice(-50)
  if (wakes.length === 0) {
    drawNoDataMessage(ctx, canvas, '沒有夜晚起床時間記錄', theme)
    return
  }

  // 預設 04:00–12:00；超出的紀錄（例如睡到中午）就把範圍放寬，不裁掉
  const yMin = Math.min(4, Math.floor(Math.min(...wakes.map((w) => w.hours))))
  const yMax = Math.max(12, Math.ceil(Math.max(...wakes.map((w) => w.hours))))
  const color = theme.series[0]

  const chart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: wakes.map((w, i) => `${w.date.slice(-5)}-${i}`),
      datasets: [
        {
          label: '起床時間',
          data: wakes.map((w) => w.hours),
          borderColor: color,
          backgroundColor: withAlpha(color, 0.1),
          tension: 0.2,
          pointRadius: 6,
          pointHoverRadius: 8,
          pointBackgroundColor: color,
          pointBorderColor: theme.surface,
          pointBorderWidth: 2,
          fill: false,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      ...animationOption(animate),
      // 最右邊一點的時間標籤才不會被切掉
      layout: { padding: { right: 18 } },
      scales: {
        x: {
          title: { display: true, text: '起床日期' },
          ticks: {
            maxTicksLimit: 10,
            callback: (value, index) => (wakes[index] ? wakes[index].date.slice(-5) : ''),
          },
        },
        y: {
          min: yMin,
          max: yMax,
          title: { display: true, text: '時間' },
          ticks: {
            stepSize: 1,
            callback: (value) => `${pad(Math.floor(value) % 24)}:00`,
          },
        },
      },
      plugins: {
        title: { display: true, text: '起床時間趨勢' },
        legend: { display: false },
        annotation: {
          annotations: goalBandAnnotations(
            wakes.map((w) => w.date),
            goals,
            theme,
          ),
        },
        tooltip: {
          callbacks: {
            title: (context) => wakes[context[0].dataIndex].date,
            label: (context) => `起床時間: ${wakes[context.dataIndex].display}`,
          },
        },
      },
    },
    plugins: [
      {
        id: 'wakeTimeLabels',
        afterDatasetsDraw(c) {
          const meta = c.getDatasetMeta(0)
          const g = c.ctx
          wakes.forEach((w, index) => {
            const element = meta.data[index]
            if (!element) return
            const { x, y } = element.tooltipPosition()
            g.save()
            g.font = `bold 10px ${CHART_FONT_FAMILY}`
            g.textAlign = 'center'
            g.textBaseline = 'bottom'
            const width = g.measureText(w.display).width
            g.fillStyle = theme.surface
            g.fillRect(x - width / 2 - 2, y - 16, width + 4, 12)
            g.fillStyle = theme.ink
            g.fillText(w.display, x, y - 6)
            g.restore()
          })
        },
      },
    ],
  })

  chartManager.setChart('wakeTime', chart)
}
