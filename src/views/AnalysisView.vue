<template>
  <div class="analysis-container">
    <!-- 頁首在載入中與錯誤狀態也顯示，隨時可以切回記錄頁；列印時整個隱藏，改用下方的 print-header -->
    <AppPageHeader title="趨勢" class="no-print">
      <template #actions>
        <button
          type="button"
          class="header-action"
          :disabled="isLoading || !!errorMessage || !selectedBabyId"
          @click="printReport"
        >
          <AppIcon name="printer" />
          列印報告
        </button>
        <AppMenu label="外觀" :items="themeMenuItems" @select="handleThemeSelect" />
      </template>
      <DiarySwitcher :baby-id="selectedBabyId" />
    </AppPageHeader>

    <div v-if="isLoading" class="loading-container">
      <div class="loading-spinner"></div>
      <h3>正在載入數據分析...</h3>
      <p>請稍候，正在載入個案資料</p>
    </div>

    <div v-else-if="errorMessage" class="error-container">
      <AppIcon name="info" class="error-icon" />
      <h3>無法載入數據</h3>
      <p>{{ errorMessage }}</p>
      <button type="button" @click="reloadData">重新載入</button>
    </div>

    <div v-else class="main-content">
      <div class="subject-bar no-print">
        <label for="analysis-subject" class="subject-label">個案</label>
        <select
          id="analysis-subject"
          v-model="selectedBabyId"
          @change="handleBabyChange"
          :disabled="isLoading"
        >
          <option value="">請選擇個案...</option>
          <option v-for="baby in babyList" :key="baby.id" :value="baby.id">
            {{ baby.displayName }}
          </option>
        </select>
      </div>

      <!-- 列印專用。螢幕上的頁首與個案選單在列印時隱藏，
           少了這塊，印出來的報告沒有個案姓名，也看不出是哪個版本算的。 -->
      <div class="print-header">
        <h1>眠手帳 · 數據分析報告</h1>
        <dl>
          <div>
            <dt>個案</dt>
            <dd>{{ printBabyLabel }}</dd>
          </div>
          <div>
            <dt>統計期間</dt>
            <dd>{{ filteredStatistics.dateRange }}</dd>
          </div>
          <div>
            <dt>顯示範圍</dt>
            <dd>{{ getFilterDisplayText() }}</dd>
          </div>
          <div>
            <dt>列印日期</dt>
            <dd>{{ printedOn }}</dd>
          </div>
          <div>
            <dt>程式版本</dt>
            <dd>{{ buildDate }}</dd>
          </div>
        </dl>
        <p class="print-header-note">
          統計方式可能隨版本調整。若需比對不同時間列印的報告，請以「程式版本」為準。
        </p>
      </div>

      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-value">{{ filteredStatistics.totalRecords }}</div>
          <div class="stat-label">睡眠記錄總數</div>
          <div class="stat-subtitle">期間: {{ filteredStatistics.dateRange }}</div>
        </div>

        <div class="stat-card print-exact" :class="getRatingClass('dailySleep')">
          <div class="stat-value">{{ filteredStatistics.avgDailySleep }}</div>
          <div class="stat-label">每日平均總睡眠</div>
          <div class="stat-subtitle">小時 (含小睡)</div>
        </div>

        <div class="stat-card print-exact" :class="getRatingClass('latency')">
          <div class="stat-value">{{ filteredStatistics.avgSleepLatency }}</div>
          <div class="stat-label">平均要多久才會入睡</div>
          <div class="stat-subtitle">分鐘 (僅限夜晚首次就寢)</div>
          <div v-if="filteredStatistics.extremeLatencyNights > 0" class="stat-caveat print-exact">
            <AppIcon name="info" class="notice-icon" />
            <span
              >含 {{ filteredStatistics.extremeLatencyNights }} 晚超過
              {{ extremeLatencyHours }} 小時， 平均值已被拉高，不代表典型狀況</span
            >
          </div>
        </div>

        <div class="stat-card">
          <div class="stat-value">{{ filteredStatistics.avgNightBedtime }}</div>
          <div class="stat-label">夜晚平均就寢時間</div>
          <div class="stat-subtitle">基於每次夜晚首次就寢時間計算</div>
        </div>

        <div class="stat-card print-exact" :class="getRatingClass('onset')">
          <div class="stat-value">{{ filteredStatistics.avgSleepOnset }}</div>
          <div class="stat-label">夜晚平均入睡時間</div>
          <div class="stat-subtitle">基於每次夜晚首次入睡時間計算</div>
        </div>

        <div class="stat-card print-exact" :class="getRatingClass('wakeup')">
          <div class="stat-value">{{ filteredStatistics.avgWakeUpTime }}</div>
          <div class="stat-label">夜晚平均起床時間</div>
          <div class="stat-subtitle">基於每次夜晚最終醒來時間計算</div>
        </div>
      </div>

      <!-- 已排除期間是中性標記（使用者自己的選擇），不是警告（規劃 §8.7） -->
      <div v-if="excludedInRangeCount > 0" class="stats-notice excluded print-exact">
        <AppIcon name="info" class="notice-icon" />
        <p>
          這個範圍內有 {{ excludedInRangeCount }} 筆記錄被標記為「不列入分析」<template
            v-if="excludedPeriodLabels"
            >（{{ excludedPeriodLabels }}）</template
          >。 上方統計與趨勢圖表都不含這些記錄；時間軸圖表仍會以淡色畫出，方便對照前後文。
          可到日誌頁面調整。
        </p>
      </div>

      <div
        v-if="filteredStatistics.recordsExcludedFromNightStats > 0"
        class="stats-notice warning print-exact"
      >
        <AppIcon name="info" class="notice-icon" />
        <p>
          有 {{ filteredStatistics.recordsExcludedFromNightStats }} 筆記錄的上床時間落在白天
          (09:00–18:00) 但入睡時間在夜晚，因此未計入上方四項夜晚統計。
          常見原因是輸入上床時間時上下午選錯，可到日誌頁面確認該筆記錄。
        </p>
      </div>

      <!-- 小目標：家長自填，照原文列出；眠手帳不建議也不比對（見 lib/parent-goals.js） -->
      <section
        v-if="reportGoals.length > 0"
        class="stats-notice goals print-exact"
        aria-labelledby="goals-title"
      >
        <AppIcon name="pencil-line" class="notice-icon" />
        <div>
          <p id="goals-title" class="goals-title"><strong>小目標</strong>（家長記下的原文）</p>
          <ul class="goal-list">
            <li v-for="goal in reportGoals" :key="goal.id">
              <span class="goal-period">{{ formatGoalPeriod(goal) }}</span>
              <span class="goal-text">「{{ goal.text }}」</span>
            </li>
          </ul>
          <p>眠手帳不建議目標，也不比對紀錄是否達成。</p>
        </div>
      </section>

      <!-- 紀錄填寫情形：只陳述哪幾晚有紀錄、怎麼記、隔多久記，不評分（見 lib/record-completeness.js） -->
      <section
        v-if="recordCompleteness"
        class="stats-notice completeness print-exact"
        aria-labelledby="completeness-title"
      >
        <AppIcon name="clipboard-list" class="notice-icon" />
        <div>
          <p id="completeness-title" class="completeness-title">
            <strong>紀錄填寫情形</strong>（{{ recordCompleteness.title }}）
          </p>
          <p v-for="line in recordCompleteness.lines" :key="line">{{ line }}</p>
        </div>
      </section>

      <div class="legend-container">
        <h3>指標邊框顏色說明</h3>
        <p class="legend-intro">卡片左側邊框顏色代表該數據與同齡兒童青少年參考值的比較結果：</p>
        <div class="legend-list">
          <div class="legend-entry">
            <span class="color-box good print-exact"></span>
            <b>理想 / 良好:</b> 數據落在最建議的範圍內。
          </div>
          <div class="legend-entry">
            <span class="color-box acceptable print-exact"></span>
            <b>可接受:</b> 數據仍在健康範圍內，但可持續觀察。
          </div>
          <div class="legend-entry">
            <span class="color-box improvement print-exact"></span>
            <b>需注意 / 改善:</b> 數據已偏離建議範圍，建議多加留意。
          </div>
          <div class="legend-entry">
            <span class="color-box default print-exact"></span>
            <b>無評級:</b> 該指標暫無適用於此年齡段的參考資料。
          </div>
        </div>
        <div class="legend-source-footer">
          <b>參考來源:</b> 每日總睡眠、入睡耗時 (National Sleep Foundation)・入睡/起床時間 (Galland
          et al.)
        </div>
      </div>

      <div class="daily-list-container">
        <div class="daily-list-header">
          <h3>每日睡眠時長明細 (白天/夜晚)</h3>
          <div class="daily-filter-info">
            <span class="filter-badge">{{ getFilterDisplayText() }}</span>
          </div>
        </div>
        <div class="daily-sleep-list">
          <div
            v-if="!filteredDailySleepData || filteredDailySleepData.length === 0"
            class="no-data"
          >
            請先選擇寶寶以生成列表...
          </div>
          <table v-else>
            <thead>
              <tr>
                <th>日期</th>
                <th>總計</th>
                <th>夜晚</th>
                <th>白天</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="data in filteredDailySleepData" :key="data.date">
                <td>{{ data.date }}</td>
                <td>{{ data.totalSleep.toFixed(1) }}h</td>
                <td>{{ data.nightSleep.toFixed(1) }}h</td>
                <td>{{ data.daySleep.toFixed(1) }}h</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="control-panel no-print">
        <h3>圖表設定</h3>

        <div class="filter-section">
          <div class="filter-header">
            <h4>顯示範圍篩選</h4>
            <div class="filter-status">
              <span class="status-text">{{ getFilterStatusText() }}</span>
            </div>
          </div>

          <div class="filter-controls">
            <div class="quick-buttons">
              <button
                v-for="option in quickFilterOptions"
                :key="option.value"
                type="button"
                @click="setQuickFilter(option.value)"
                :class="['quick-btn', { active: chartFilter.dayRange === option.value }]"
                :aria-pressed="chartFilter.dayRange === option.value ? 'true' : 'false'"
              >
                {{ option.label }}
              </button>
            </div>

            <button type="button" @click="resetFilter" class="outline-btn" title="重置為預設值">
              <AppIcon name="refresh-cw" />
              重置
            </button>
          </div>
        </div>

        <div class="control-row">
          <div class="control-group">
            <label>圖表類型</label>
            <select v-model="chartType" @change="updateChart">
              <option value="timeline">時間軸圖表</option>
              <option value="duration">每次睡眠時間長度趨勢</option>
              <option value="dailyDuration">每日睡眠長度分析</option>
              <option value="bedtime">就寢時間趨勢</option>
              <option value="wakeTime">起床時間趨勢</option>
              <option value="latency">入睡耗時趨勢</option>
              <option value="wakeCount">清醒次數趨勢</option>
              <option value="weekly">週統計圖</option>
            </select>
          </div>

          <div class="control-group">
            <label>顯示睡眠</label>
            <select v-model="showSleep" @change="updateChart">
              <option value="true">顯示</option>
              <option value="false">隱藏</option>
            </select>
          </div>

          <div class="control-group">
            <label>顯示事件</label>
            <select v-model="showEvents" @change="updateChart">
              <option value="true">顯示</option>
              <option value="false">隱藏</option>
            </select>
          </div>
        </div>
      </div>

      <div class="chart-container">
        <div class="chart-header">
          <h3 class="chart-title">{{ chartTitle }}</h3>
          <div class="chart-actions no-print">
            <button
              type="button"
              @click="downloadChart"
              class="outline-btn"
              :disabled="!hasChartData"
            >
              <AppIcon name="download" />
              下載圖片
            </button>
            <button
              type="button"
              @click="refreshChart"
              class="outline-btn"
              :disabled="!hasChartData"
            >
              <AppIcon name="refresh-cw" />
              重繪
            </button>
          </div>
        </div>

        <!-- canvas 一律保持掛載（v-show 而非 v-if），renderXxxChart 靠 getElementById 取得 -->
        <div v-show="hasChartData">
          <canvas
            v-show="chartType === 'timeline'"
            id="timelineCanvas"
            ref="timelineCanvas"
            width="1200"
            height="2000"
            style="width: 100%; height: 2000px"
          >
          </canvas>

          <canvas
            v-show="chartType === 'duration'"
            id="durationCanvas"
            ref="durationCanvas"
            width="1200"
            height="800"
            style="width: 100%; height: 800px"
          >
          </canvas>

          <canvas
            v-show="chartType === 'dailyDuration'"
            id="dailyDurationCanvas"
            ref="dailyDurationCanvas"
            width="1200"
            height="800"
            style="width: 100%; height: 800px"
          >
          </canvas>

          <canvas
            v-show="chartType === 'bedtime'"
            id="bedtimeCanvas"
            ref="bedtimeCanvas"
            width="1200"
            height="400"
            style="width: 100%; height: 400px"
          >
          </canvas>

          <canvas
            v-show="chartType === 'wakeTime'"
            id="wakeTimeCanvas"
            width="1200"
            height="400"
            style="width: 100%; height: 400px"
          >
          </canvas>

          <canvas
            v-show="chartType === 'latency'"
            id="latencyCanvas"
            ref="latencyCanvas"
            width="1200"
            height="400"
            style="width: 100%; height: 400px"
          >
          </canvas>

          <canvas
            v-show="chartType === 'wakeCount'"
            id="wakeCountCanvas"
            ref="wakeCountCanvas"
            width="1200"
            height="400"
            style="width: 100%; height: 400px"
          >
          </canvas>

          <canvas
            v-show="chartType === 'weekly'"
            id="weeklyCanvas"
            ref="weeklyCanvas"
            width="1200"
            height="400"
            style="width: 100%; height: 400px"
          >
          </canvas>
        </div>

        <p v-if="chartType === 'timeline' && excludedInRangeCount > 0" class="chart-legend-note">
          淡色加外框的區段是標記「不列入分析」的記錄，圖上照實呈現，但不計入上方統計。
        </p>

        <div v-show="!hasChartData" class="chart-empty">
          <AppIcon name="chart-line" class="chart-empty-icon" />
          <p>{{ chartEmptyMessage }}</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, onUnmounted, nextTick, watch } from 'vue'
import { useBabyManagement } from '@/composables/useBabyManagement'
import { useChartAnalysis } from '@/composables/useChartAnalysis'
import { useThemeMenu } from '@/composables/useThemeMenu'
import AppPageHeader from '@/components/ui/AppPageHeader.vue'
import AppMenu from '@/components/ui/AppMenu.vue'
import AppIcon from '@/components/ui/AppIcon.js'
import DiarySwitcher from '@/components/ui/DiarySwitcher.vue'
import {
  calculateSleepStatistics,
  processDailySleepData,
  calculateAgeInMonths,
} from '@/lib/chart-calc'
import { readChartTheme, applyChartTheme } from '@/lib/chart-theme'
import { onThemeChange, onMediaQueryChange } from '@/lib/theme'
import { withRenderOptions } from '@/lib/charts/chart-manager.js'
import { MAX_PLAUSIBLE_LATENCY_MINUTES } from '@/lib/sleep-record-input'
import { getTodayString } from '@/lib/local-date.js'
import {
  analysableRecords,
  excludedRecords,
  excludedPeriods,
  formatPeriodLabel,
} from '@/lib/record-exclusion'
import {
  summarizeRecordCompleteness,
  formatRecordCompleteness,
} from '@/lib/record-completeness.js'
import { goalsOverlapping, formatGoalPeriod } from '@/lib/parent-goals.js'
import { getLocalDateString } from '@/lib/local-date.js'
import {
  getLatencyRating,
  getTotalSleepRating,
  getSleepOnsetRating,
  getSleepOffsetRating,
} from '@/lib/sleep-references.js'

const {
  babies,
  currentBabyId,
  currentBaby,
  babyList,
  sleepRecords,
  eventRecords,
  loadAllBabies,
  selectBaby,
} = useBabyManagement()

const { renderChart, renderDailyDurationChart, destroyChart } = useChartAnalysis()
const { themeMenuItems, handleThemeSelect } = useThemeMenu()

// 響應式數據
const isLoading = ref(true)
const errorMessage = ref('')
const selectedBabyId = ref('')
const chartType = ref('timeline')
const showSleep = ref('true')
const showEvents = ref('true')
// 🆕 圖表篩選器相關數據
const chartFilter = ref({
  dayRange: '7', // 預設顯示7天
})

const quickFilterOptions = [
  { label: '7天', value: '7' },
  { label: '14天', value: '14' },
  { label: '28天', value: '28' },
  { label: '全部', value: 'all' },
]

// 🆕 數據篩選輔助函數
const filterDataByDays = (records, dayRange) => {
  if (!records || records.length === 0) return []
  if (dayRange === 'all') return records

  const days = parseInt(dayRange)
  const cutoffDate = new Date()
  cutoffDate.setDate(cutoffDate.getDate() - days)

  return records.filter((record) => {
    const recordDate = record.sleepTimestamp
      ? new Date(
          record.sleepTimestamp.seconds ? record.sleepTimestamp.toDate() : record.sleepTimestamp,
        )
      : new Date()
    return recordDate >= cutoffDate
  })
}

// 🆕 事件數據專用篩選函數
const filterEventsByDays = (events, dayRange) => {
  if (!events || events.length === 0) return []
  if (dayRange === 'all') return events

  const days = parseInt(dayRange)
  const cutoffDate = new Date()
  cutoffDate.setDate(cutoffDate.getDate() - days)

  return events.filter((event) => {
    // 事件記錄使用 timestamp 字段
    const eventDate = event.timestamp
      ? new Date(event.timestamp.seconds ? event.timestamp.toDate() : event.timestamp)
      : new Date()
    return eventDate >= cutoffDate
  })
}

const filterDailyDataByDays = (dailyData, dayRange) => {
  if (!dailyData || dailyData.length === 0) return []

  // 確保數據按日期正序排列（舊→新）
  const sortedData = [...dailyData].sort((a, b) => new Date(a.date) - new Date(b.date))

  if (dayRange === 'all') {
    return sortedData
  }

  const days = parseInt(dayRange)
  const recentData = sortedData.slice(-days) // 取最後N天
  return recentData
}

// 🆕 篩選後的數據
// 使用者標記「不列入分析」的紀錄，在進入任何統計與圖表之前就先濾掉。
// 只有這一個入口，統計卡、明細表、所有圖表都從這裡取資料，不會有漏網的路徑。
const analysableSleepRecords = computed(() => analysableRecords(sleepRecords.value))

const filteredSleepRecords = computed(() => {
  return filterDataByDays(analysableSleepRecords.value, chartFilter.value.dayRange)
})

// 目前顯示範圍內被排除的筆數 —— 排除必須看得見，否則就是另一種無聲丟資料
const excludedInRangeCount = computed(
  () => filterDataByDays(excludedRecords(sleepRecords.value), chartFilter.value.dayRange).length,
)

// 排除了哪幾段期間。印出來的報告要交到醫師手上，只講「排除 12 筆」沒有意義，
// 得說明是哪幾天 —— 否則讀報告的人無從判斷這份統計涵蓋什麼。
const excludedPeriodLabels = computed(() =>
  excludedPeriods(filterDataByDays(excludedRecords(sleepRecords.value), chartFilter.value.dayRange))
    .map(formatPeriodLabel)
    .join('、'),
)

// 小目標：列出和顯示範圍有重疊的目標（全部範圍就全列）
const reportGoals = computed(() => {
  const goals = currentBaby.value?.goals || []
  const today = getLocalDateString(new Date())
  const range = chartFilter.value.dayRange
  if (range === 'all') return goalsOverlapping(goals, null, today)
  const start = new Date()
  start.setDate(start.getDate() - parseInt(range, 10))
  return goalsOverlapping(goals, getLocalDateString(start), today)
})

// 紀錄填寫情形：看全部紀錄（含不列入分析的），範圍跟著顯示範圍走
const recordCompleteness = computed(() =>
  formatRecordCompleteness(
    summarizeRecordCompleteness(sleepRecords.value, chartFilter.value.dayRange),
  ),
)

// 時間軸專用：只套日期範圍，不濾掉已排除的紀錄。
// 這張圖是用來看前後文的，挖掉生病／出差那幾天反而看不出那段期間發生過什麼；
// 被排除的區段會以淡色加外框畫出，並在圖下方註明未計入統計。
const timelineSleepRecords = computed(() =>
  filterDataByDays(sleepRecords.value, chartFilter.value.dayRange),
)

const filteredDailySleepData = computed(() => {
  if (analysableSleepRecords.value.length === 0) {
    return []
  }
  const dailyData = processDailySleepData(analysableSleepRecords.value)
  return filterDailyDataByDays(dailyData, chartFilter.value.dayRange)
})

// 🆕 基於篩選數據的統計
const filteredStatistics = computed(() => {
  if (!filteredSleepRecords.value || filteredSleepRecords.value.length === 0) {
    return {
      totalRecords: 0,
      avgDailySleep: '0.0',
      avgSleepLatency: 0,
      avgNightBedtime: '--:--',
      avgSleepOnset: '--:--',
      avgWakeUpTime: '--:--',
      dateRange: '-',
    }
  }

  const babyData = currentBaby.value
    ? {
        ...currentBaby.value,
        dob: currentBaby.value.dob || currentBaby.value.birthDate,
      }
    : null
  return calculateSleepStatistics(filteredSleepRecords.value, babyData)
})

// ── 報告戳記 ──────────────────────────────────────
// 統計算法會隨版本改變，同一份資料在不同版本印出的數字可能不同。
// 報告會離開這個系統被拿去門診討論，所以必須自己說明是哪個版本算的。
const buildDate = import.meta.env.VITE_BUILD_DATE || '開發版本'

const printedOn = ref(new Date().toLocaleDateString('zh-TW'))
const stampPrintDate = () => {
  printedOn.value = new Date().toLocaleDateString('zh-TW')
}

const printBabyLabel = computed(() => {
  const baby = currentBaby.value
  if (!baby) return '—'
  const entry = babyList.value.find((b) => b.id === currentBabyId.value)
  return entry?.age ? `${baby.name}（${entry.age}）` : baby.name
})

// 提示文案裡的「超過 N 小時」，與 chart-calc 判定用的門檻同源
const extremeLatencyHours = Math.round(MAX_PLAUSIBLE_LATENCY_MINUTES / 60)

const hasChartData = computed(() => {
  // 全部紀錄都被排除時，時間軸仍有東西可畫（淡色），其他圖表則是真的空的
  const records =
    chartType.value === 'timeline' ? timelineSleepRecords.value : filteredSleepRecords.value
  return records.length > 0
})

// 沒有圖可畫時，說明是哪一種「沒有」，避免使用者以為功能壞了
const chartEmptyMessage = computed(() => {
  if (!currentBaby.value) return '請先選擇個案'
  if (!sleepRecords.value || sleepRecords.value.length === 0) {
    return '這個個案還沒有睡眠記錄'
  }
  if (excludedInRangeCount.value > 0) {
    return `這個範圍內的 ${excludedInRangeCount.value} 筆記錄都被標記為「不列入分析」，可到日誌頁面恢復`
  }
  if (chartFilter.value.dayRange === 'all') return '沒有可顯示的睡眠記錄'
  return `最近 ${chartFilter.value.dayRange} 天沒有睡眠記錄，可以放寬上方的顯示範圍`
})

const chartTitle = computed(() => {
  const titles = {
    timeline: '睡眠時間軸圖表',
    duration: '睡眠時間長度趨勢',
    dailyDuration: '每日睡眠分析 (白天/夜晚/總計)',
    bedtime: '就寢時間趨勢',
    wakeTime: '起床時間趨勢',
    latency: '入睡耗時趨勢',
    wakeCount: '清醒次數趨勢',
    weekly: '週統計分析',
  }
  const baseTitle = titles[chartType.value] || '睡眠分析圖表'

  // 添加篩選信息到標題
  if (chartFilter.value.dayRange === 'all') {
    return `${baseTitle} (全部記錄)`
  } else {
    return `${baseTitle} (最近 ${chartFilter.value.dayRange} 天)`
  }
})

// 🆕 篩選器相關方法
const handleFilterChange = () => {
  // 保存用戶偏好到 localStorage
  localStorage.setItem('sleepAnalysis_chartFilter', JSON.stringify(chartFilter.value))

  // 更新圖表
  updateChart()
}

const setQuickFilter = (value) => {
  if (chartFilter.value.dayRange !== value) {
    chartFilter.value.dayRange = value
    handleFilterChange()
  }
}

const resetFilter = () => {
  chartFilter.value.dayRange = '7'
  handleFilterChange()
}

const getFilterDisplayText = () => {
  if (chartFilter.value.dayRange === 'all') {
    return '顯示全部記錄'
  }
  return `顯示最近 ${chartFilter.value.dayRange} 天`
}

const getFilterStatusText = () => {
  // 數的是「會被分析的」筆數，與圖表內容一致；被排除的另由橫幅說明
  const totalRecords = analysableSleepRecords.value.length
  const filteredRecords = filteredSleepRecords.value?.length || 0

  if (chartFilter.value.dayRange === 'all') {
    return `顯示全部 ${totalRecords} 筆記錄`
  } else {
    return `顯示最近 ${chartFilter.value.dayRange} 天的 ${filteredRecords} 筆記錄`
  }
}

// 評級功能（使用篩選後的統計數據）
const getRatingClass = (type) => {
  const stats = filteredStatistics.value // 🆕 使用篩選後的統計數據
  const baby = currentBaby.value

  if (!stats || (!baby?.birthDate && !baby?.dob) || stats.totalRecords === 0) {
    return 'default'
  }

  const birthDate = baby.dob || baby.birthDate
  const ageInMonths = calculateAgeInMonths(birthDate)
  let rating = ''

  switch (type) {
    case 'dailySleep':
      rating = getTotalSleepRating(parseFloat(stats.avgDailySleep), ageInMonths)
      break
    case 'latency':
      rating = getLatencyRating(stats.avgSleepLatency)
      break
    case 'onset':
      rating = getSleepOnsetRating(stats.avgSleepOnset, ageInMonths)
      break
    case 'wakeup':
      rating = getSleepOffsetRating(stats.avgWakeUpTime, ageInMonths)
      break
    default:
      return 'default'
  }

  switch (rating) {
    case 'good':
      return 'good'
    case 'acceptable':
      return 'acceptable'
    case 'improvement':
      return 'improvement'
    default:
      return 'default'
  }
}

// 處理事件記錄格式
const formattedEventData = computed(() => {
  if (!eventRecords.value) return []

  // 🆕 使用事件專用的篩選函數
  const filteredEvents = filterEventsByDays(eventRecords.value, chartFilter.value.dayRange)

  return filteredEvents
    .filter((event) => {
      if (!event.timestamp) {
        console.warn('發現無效的事件資料（缺少 timestamp）:', event)
        return false
      }

      const eventDate = new Date(event.timestamp)
      if (isNaN(eventDate.getTime())) {
        console.warn('發現無效的事件資料（日期無效）:', event)
        return false
      }

      return true
    })
    .map((event) => ({
      ...event,
      dateTime: new Date(event.timestamp || event.dateTime),
      description:
        event.quickEvent ||
        `${getEventTypeName(event.eventType)}${event.notes ? ': ' + event.notes : ''}`,
    }))
    .filter((event) => {
      return event.dateTime && !isNaN(event.dateTime.getTime())
    })
})

const getEventTypeName = (eventType) => {
  const eventNames = {
    feed: '餵奶',
    diaper: '換尿布',
    play: '玩耍',
    cry: '哭泣',
    medicine: '餵藥',
    bath: '洗澡',
    other: '其他',
  }
  return eventNames[eventType] || eventType || '其他事件'
}

// 方法
const handleBabyChange = async () => {
  if (selectedBabyId.value) {
    try {
      await selectBaby(selectedBabyId.value)
      await updateChart()
    } catch (error) {
      console.error('選擇個案失敗:', error)
      errorMessage.value = '選擇個案失敗'
    }
  }
}

const updateChart = async () => {
  // 沒有資料時必須主動清掉圖表。早期版本在這裡直接 return，於是切換到沒有記錄的
  // 個案時，畫面上留著的是「上一個個案」的圖 —— 看圖的人不會發現張冠李戴。
  if (!hasChartData.value) {
    destroyChart()
    return
  }

  await nextTick()

  try {
    renderCurrentChart()
  } catch (error) {
    console.error('圖表渲染失敗:', error)
  }
}

// 同步畫出目前選的那張圖（一次只顯示一張）。主題切換與列印都靠它重畫。
const renderCurrentChart = () => {
  // 特別處理 dailyDuration 圖表
  if (chartType.value === 'dailyDuration') {
    renderDailyDurationChart(
      filteredDailySleepData.value, // 使用每日匯總數據
      currentBaby.value,
      chartFilter.value.dayRange, // 傳入篩選範圍
    )
  } else {
    renderChart(
      null,
      chartType.value,
      // 時間軸刻意吃完整資料（含已排除），其餘圖表沿用排除後的集合
      chartType.value === 'timeline' ? timelineSleepRecords.value : filteredSleepRecords.value,
      formattedEventData.value,
      showEvents.value,
      showSleep.value,
      currentBaby.value,
      chartFilter.value,
    )
  }
}

// 用指定的繪圖設定（{ theme, animate }）同步重畫目前的圖。
// renderChart 經過 useChartAnalysis，無法直接傳參數，所以用 withRenderOptions 包住。
const rerenderChart = (options) => {
  if (!hasChartData.value) return
  try {
    withRenderOptions(options, renderCurrentChart)
  } catch (error) {
    console.error('圖表重繪失敗:', error)
  }
}

// ── 圖表主題：跟著畫面主題換色；列印與下載一律用淺色 ──
// canvas 不吃 CSS 變數，主題一變就要重畫。chart-setup 已在同一個事件裡重設 Chart.defaults，
// 這裡再呼叫一次 applyChartTheme() 確保順序無關。
let printingInLight = false

const handleThemeChange = () => {
  if (printingInLight) return // 列印中維持淺色，afterprint 時再依當下主題恢復
  applyChartTheme()
  rerenderChart({ animate: false })
}

// 列印前：用淺色圖表主題、不跑動畫同步重畫（window.print() 前必須已經畫完）
const renderChartForPrint = () => {
  stampPrintDate()
  if (printingInLight) return
  printingInLight = true
  try {
    const light = readChartTheme({ forceLight: true })
    applyChartTheme(light)
    rerenderChart({ theme: light, animate: false })
  } catch (error) {
    // 換色失敗就維持目前主題列印，不要讓 printingInLight 卡住
    console.error('列印前重畫圖表失敗:', error)
    printingInLight = false
    applyChartTheme()
  }
}

// 列印後：恢復目前的畫面主題
const restoreChartAfterPrint = () => {
  if (!printingInLight) return
  printingInLight = false
  applyChartTheme()
  rerenderChart({ animate: false })
}

// afterprint 的備援：部分瀏覽器（舊版 Safari）只發 matchMedia('print') 的變化
const printMedia =
  typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('print') : null
let removePrintMediaListener = () => {}
const handlePrintMediaChange = (e) => {
  if (e.matches) renderChartForPrint()
  else restoreChartAfterPrint()
}

// Watch 監聽器
// 以下 watcher 一律呼叫 updateChart，不再自己判斷有沒有資料 ——
// 「沒有資料」也是一種需要更新畫面的狀態（要把舊個案的圖清掉）。
watch(
  currentBaby,
  () => {
    setTimeout(() => {
      updateChart()
    }, 100)
  },
  { deep: true },
)

const refreshChart = () => {
  updateChart()
}

const downloadChart = () => {
  const canvasId = `${chartType.value}Canvas`
  const canvas = document.getElementById(canvasId)

  if (!canvas) return

  try {
    const babyName = currentBaby.value?.name || '個案'
    const chartTypeName = chartTitle.value.trim()
    const currentDate = getTodayString()
    const filterSuffix =
      chartFilter.value.dayRange === 'all' ? '全部' : `${chartFilter.value.dayRange}天`

    // 下載的 PNG 一律是淺色（同列印），方便傳給醫師或印出：
    // 先用淺色主題同步重畫，再用 off-screen canvas 合成白底，最後恢復目前主題。
    // 全程同步，畫面不會閃一下淺色。
    const light = readChartTheme({ forceLight: true })
    const offscreen = document.createElement('canvas')
    try {
      applyChartTheme(light)
      // 直接呼叫（不經 rerenderChart），重畫失敗時才會進外層 catch、不會下載到壞圖
      withRenderOptions({ theme: light, animate: false }, renderCurrentChart)
      offscreen.width = canvas.width
      offscreen.height = canvas.height
      const ctx = offscreen.getContext('2d')
      ctx.fillStyle = light.surface
      ctx.fillRect(0, 0, offscreen.width, offscreen.height)
      ctx.drawImage(canvas, 0, 0)
    } finally {
      if (!printingInLight) {
        applyChartTheme()
        rerenderChart({ animate: false })
      }
    }

    const link = document.createElement('a')
    link.download = `${babyName}_${chartTypeName}_${filterSuffix}_${currentDate}.png`
    link.href = offscreen.toDataURL('image/png', 1.0)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  } catch {
    alert('下載圖表失敗，請稍後再試')
  }
}

const printReport = async () => {
  stampPrintDate()
  await nextTick() // 讓戳記先進 DOM，再開列印對話框
  renderChartForPrint()
  window.print()
  // 恢復靠 afterprint（或 matchMedia 備援）；window.print() 在部分瀏覽器不會阻塞，不能在這裡直接恢復。
  // iOS Safari／PWA 取消列印時兩者都可能不發：回到前景（focus／visibilitychange）時再恢復一次。
  // restoreChartAfterPrint 有防重入，已經恢復過就什麼都不做。
  const restoreOnReturn = () => {
    if (document.visibilityState === 'hidden') return
    window.removeEventListener('focus', restoreOnReturn)
    document.removeEventListener('visibilitychange', restoreOnReturn)
    restoreChartAfterPrint()
  }
  window.addEventListener('focus', restoreOnReturn)
  document.addEventListener('visibilitychange', restoreOnReturn)
}

const reloadData = async () => {
  errorMessage.value = ''
  isLoading.value = true

  try {
    await loadAllBabies()
    isLoading.value = false
  } catch (error) {
    console.error('載入數據失敗:', error)
    errorMessage.value = error.message || '載入數據失敗'
    isLoading.value = false
  }
}

// 監聽器
watch(currentBabyId, (newId) => {
  selectedBabyId.value = newId
})

watch(
  () => sleepRecords.value,
  () => {
    updateChart()
  },
  { deep: true, immediate: true },
)

watch([chartType, showSleep, showEvents], () => {
  updateChart()
})

watch(
  () => chartFilter.value.dayRange,
  () => {
    updateChart()
  },
)

// 生命周期
let stopThemeListener = null

onMounted(async () => {
  // 使用者也可能直接用瀏覽器列印（Cmd/Ctrl+P），不經過我們的按鈕：
  // beforeprint 一樣蓋戳記並改用淺色重畫圖表，afterprint 恢復
  window.addEventListener('beforeprint', renderChartForPrint)
  window.addEventListener('afterprint', restoreChartAfterPrint)
  removePrintMediaListener = onMediaQueryChange(printMedia, handlePrintMediaChange)
  // 主題切換（含系統深淺自動切換）時重畫圖表
  stopThemeListener = onThemeChange(handleThemeChange)

  try {
    // 載入用戶的篩選偏好
    const savedFilter = localStorage.getItem('sleepAnalysis_chartFilter')
    if (savedFilter) {
      try {
        const parsedFilter = JSON.parse(savedFilter)
        chartFilter.value = { ...chartFilter.value, ...parsedFilter }
      } catch (error) {
        console.warn('篩選偏好解析失敗:', error)
      }
    }

    await loadAllBabies()

    // 檢查 URL 參數或本地存儲的寶寶 ID
    const urlParams = new URLSearchParams(window.location.search)
    const urlBabyId = urlParams.get('babyId')
    const savedBabyId = localStorage.getItem('selectedBabyId')

    if (urlBabyId && babies.value[urlBabyId]) {
      selectedBabyId.value = urlBabyId
      await selectBaby(urlBabyId)
    } else if (savedBabyId && babies.value[savedBabyId]) {
      selectedBabyId.value = savedBabyId
      await selectBaby(savedBabyId)
    } else if (Object.keys(babies.value).length > 0) {
      const firstBabyId = Object.keys(babies.value)[0]
      selectedBabyId.value = firstBabyId
      await selectBaby(firstBabyId)
    }

    if (Object.keys(babies.value).length === 0) {
      errorMessage.value = '您還沒有添加任何個案資料，請先到日誌頁面添加個案'
    }

    isLoading.value = false

    // 初始化完成後更新一次圖表。沒有資料也要跑，讓空狀態正確顯示。
    setTimeout(() => {
      updateChart()
    }, 500)
  } catch (error) {
    console.error('AnalysisView 初始化失敗:', error)
    errorMessage.value = error.message || '初始化失敗'
    isLoading.value = false
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('beforeprint', renderChartForPrint)
  window.removeEventListener('afterprint', restoreChartAfterPrint)
  removePrintMediaListener()
  // 列印狀態還沒恢復就離開頁面時，把全域 Chart.defaults 還原成目前主題
  if (printingInLight) {
    printingInLight = false
    applyChartTheme()
  }
  stopThemeListener?.()
  stopThemeListener = null
})

onUnmounted(() => {
  destroyChart()
})
</script>

<style scoped>
/* 顏色一律用 tokens.css 的語意 token；列印時 tokens.css 會把 token 全部換成淺色值 */

/* ── Base ─────────────────────────────────────────── */
.analysis-container {
  width: 100%;
  min-height: 100vh;
  background: var(--bg);
  color: var(--text);
}

/* ── Header actions ───────────────────────────────── */
.header-action {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  min-height: var(--tap-min);
  padding: 0 var(--space-3);
  background: transparent;
  color: var(--text);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  font: inherit;
  font-size: 0.9375rem;
  white-space: nowrap;
  cursor: pointer;
}

.header-action:hover:not(:disabled) {
  background: var(--surface-2);
}

.header-action:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* ── 個案選單（頁首下方） ─────────────────────────── */
.subject-bar {
  max-width: 1200px;
  margin: var(--space-4) auto 0;
  padding: 0 20px;
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.subject-label {
  font-size: 0.875rem;
  color: var(--text-2);
  flex-shrink: 0;
}

.subject-bar select,
.control-group select {
  background: var(--surface-2);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 10px 14px;
  min-height: var(--tap-min);
  font-size: 16px;
  font-family: inherit;
  cursor: pointer;
}

.subject-bar select {
  flex: 1;
  max-width: 420px;
}

.subject-bar select:hover:not(:disabled),
.control-group select:hover {
  border-color: var(--border-strong);
}

.subject-bar select:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* ── Loading / Error ──────────────────────────────── */
.loading-container,
.error-container {
  min-height: 60vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  text-align: center;
  padding: 20px;
}

.loading-spinner {
  width: 40px;
  height: 40px;
  border: 2px solid var(--border);
  border-top-color: var(--primary);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.error-icon {
  font-size: 40px;
  color: var(--text-3);
}

.loading-container h3,
.error-container h3 {
  font-size: 18px;
  font-weight: 600;
  color: var(--text);
  margin: 0;
}

.loading-container p,
.error-container p {
  font-size: 13px;
  color: var(--text-2);
  margin: 0;
}

.error-container button {
  margin-top: 8px;
  min-height: var(--tap-min);
  padding: 0 24px;
  background: var(--primary);
  color: var(--on-primary);
  border: none;
  border-radius: var(--radius-sm);
  font-size: 14px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
}

.error-container button:hover {
  background: var(--primary-hover);
}

/* ── Stats grid ───────────────────────────────────── */
.stats-grid {
  max-width: 1200px;
  margin: 16px auto 0;
  padding: 0 20px;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 10px;
}

.stat-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-1);
  padding: 16px;
  position: relative;
}

/* 評級邊框：理想＝success、可接受＝中性、需注意＝warning（圖例色塊同色，且一定有文字標籤） */
.stat-card.good {
  border-left: 4px solid var(--success);
}
.stat-card.acceptable {
  border-left: 4px solid var(--border-strong);
}
.stat-card.improvement {
  border-left: 4px solid var(--warning);
}

.stat-value {
  font-size: 26px;
  font-weight: 500;
  color: var(--text);
  letter-spacing: -0.5px;
  line-height: 1;
}

.stat-label {
  font-size: 13px;
  color: var(--text-2);
  margin-top: 8px;
  line-height: 1.4;
}

.stat-subtitle {
  font-size: 11px;
  color: var(--text-3);
  margin-top: 3px;
}

/* 數值可信度的提醒，不是評級：警示底色＋圖示，不單靠顏色 */
.stat-caveat {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-top: 8px;
  padding: 6px 8px;
  font-size: 11px;
  line-height: 1.5;
  color: var(--text);
  background: var(--warning-container);
  border-radius: 6px;
}

.notice-icon {
  flex-shrink: 0;
  margin-top: 0.2em;
  font-size: 1.15em;
}

.stat-caveat .notice-icon,
.stats-notice.warning .notice-icon {
  color: var(--warning);
}

/* 影響多張卡片的資料揭露；版面對齊 .legend-container（max-width 1200 + 20px 內距） */
.stats-notice {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  max-width: 1200px;
  margin: 12px auto 0;
  padding: 12px 20px;
  font-size: 12px;
  line-height: 1.7;
  border-radius: var(--radius-md);
}

.stats-notice p {
  margin: 0;
}

.stats-notice.warning {
  color: var(--text);
  background: var(--warning-container);
  border: 1px solid var(--warning-container);
}

/* 已排除期間：中性標記（--surface-2 ＋ 虛線 --border-strong ＋ --text-2） */
.stats-notice.excluded {
  color: var(--text-2);
  background: var(--surface-2);
  border: 1px dashed var(--border-strong);
}

/* 小目標：家長自填的原文，中性樣式 */
.stats-notice.goals {
  color: var(--text-2);
  background: var(--surface-2);
  border: 1px solid var(--border);
}

.stats-notice.goals .goals-title strong {
  color: var(--text);
}

.goal-list {
  margin: 4px 0;
  padding: 0;
  list-style: none;
}

.goal-list li {
  display: flex;
  flex-wrap: wrap;
  gap: 0 10px;
  padding: 2px 0;
}

.goal-period {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.goal-text {
  color: var(--text);
  overflow-wrap: anywhere;
}

/* 紀錄填寫情形：中性資料揭露，不用警示色、不評分 */
.stats-notice.completeness {
  color: var(--text-2);
  background: var(--surface-2);
  border: 1px solid var(--border);
}

.stats-notice.completeness .completeness-title strong {
  color: var(--text);
}

/* ── Legend ───────────────────────────────────────── */
.legend-container {
  max-width: 1200px;
  margin: 16px auto 0;
  padding: 16px 20px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-1);
}

.legend-container h3 {
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
  margin: 0 0 6px;
}

.legend-intro {
  font-size: 12px;
  color: var(--text-2);
  margin-bottom: 12px;
}

.legend-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.legend-entry {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  color: var(--text-2);
}

.legend-entry b {
  color: var(--text);
}

.color-box {
  width: 12px;
  height: 20px;
  border-radius: 3px;
  flex-shrink: 0;
}

.color-box.good {
  background: var(--success);
}
.color-box.acceptable {
  background: var(--border-strong);
}
.color-box.improvement {
  background: var(--warning);
}
.color-box.default {
  background: var(--surface-2);
  border: 1px dashed var(--border-strong);
}

.legend-source-footer {
  margin-top: 12px;
  font-size: 11px;
  color: var(--text-3);
  border-top: 1px solid var(--border);
  padding-top: 10px;
}

/* ── Daily list ───────────────────────────────────── */
.daily-list-container {
  max-width: 1200px;
  margin: 16px auto 0;
  padding: 0 20px;
}

.daily-list-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.daily-list-header h3 {
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
  margin: 0;
}

.daily-filter-info {
  display: flex;
  align-items: center;
}

.filter-badge {
  font-size: 11px;
  color: var(--text-2);
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: 100px;
  padding: 3px 10px;
}

.daily-sleep-list {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  overflow: hidden;
}

.no-data {
  padding: 32px;
  text-align: center;
  font-size: 13px;
  color: var(--text-3);
}

table {
  width: 100%;
  border-collapse: collapse;
}

table th {
  background: var(--surface-2);
  color: var(--text-2);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 1px;
  text-align: left;
  padding: 12px 14px;
  border-bottom: 1px solid var(--border);
}

table td {
  padding: 12px 14px;
  font-size: 14px;
  color: var(--text);
  border-bottom: 1px solid var(--border);
}

table tr:last-child td {
  border-bottom: none;
}

table tr:hover td {
  background: var(--surface-2);
}

/* ── Control panel ────────────────────────────────── */
.control-panel {
  max-width: 1200px;
  margin: 16px auto 0;
  padding: 16px 20px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-1);
}

.control-panel h3 {
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
  margin: 0 0 14px;
}

.filter-section {
  margin-bottom: 16px;
}

.filter-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 0 10px;
}

.filter-header h4 {
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
  margin: 0;
}

.filter-status .status-text {
  font-size: 12px;
  color: var(--text-2);
}

.filter-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.quick-buttons {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.quick-btn {
  padding: 10px 18px;
  border-radius: 100px;
  min-height: var(--tap-min);
  font-size: 14px;
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  background: transparent;
  color: var(--text);
  border: 1px solid var(--border-strong);
  transition:
    background 0.15s,
    color 0.15s;
}

.quick-btn.active {
  background: var(--primary);
  border-color: var(--primary);
  color: var(--on-primary);
  font-weight: 600;
}

.quick-btn:hover:not(.active) {
  background: var(--surface-2);
}

/* 次要操作：外框 --border-strong ＋ --text */
.outline-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0 16px;
  min-height: var(--tap-min);
  border-radius: var(--radius-sm);
  font-size: 14px;
  font-family: inherit;
  cursor: pointer;
  background: transparent;
  color: var(--text);
  border: 1px solid var(--border-strong);
  transition: background 0.15s;
}

.outline-btn:hover:not(:disabled) {
  background: var(--surface-2);
}

.outline-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.control-row {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  align-items: flex-end;
}

.control-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 160px;
}

.control-group label {
  font-size: 12px;
  letter-spacing: 1px;
  color: var(--text-2);
}

/* ── Chart container ──────────────────────────────── */
.chart-container {
  max-width: 1200px;
  margin: 16px auto 0;
  padding: 0 20px 60px;
}

.chart-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
  flex-wrap: wrap;
  gap: 10px;
}

.chart-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
  margin: 0;
}

.chart-actions {
  display: flex;
  gap: 8px;
}

/* Chart.js 的 canvas 是透明底，卡片底色由 CSS 給（列印時自動變白） */
canvas {
  display: block;
  border-radius: var(--radius-md);
  background: var(--surface) !important;
  border: 1px solid var(--border);
}

.chart-legend-note {
  margin: 10px 0 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-2);
}

.chart-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 280px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  text-align: center;
  padding: 24px;
}

.chart-empty-icon {
  font-size: 32px;
  color: var(--text-3);
}

.chart-empty p {
  margin: 0;
  font-size: 13px;
  color: var(--text-2);
  line-height: 1.6;
  max-width: 30em;
}

/* 非 timeline 圖表固定高度，!important 防止 Chart.js resize loop */
#durationCanvas,
#dailyDurationCanvas {
  height: 800px !important;
}
#bedtimeCanvas,
#wakeTimeCanvas,
#latencyCanvas,
#wakeCountCanvas,
#weeklyCanvas {
  height: 400px !important;
}
/* #timelineCanvas 高度由 src/lib/charts/timeline.js 動態注入 <style> 控制 */

/* 列印專用表頭：螢幕上不顯示 */
.print-header {
  display: none;
}

/* ── Print ────────────────────────────────────────────
 * 列印永遠是淺色紙本：tokens.css 在 @media print 已把所有 token 換成淺色值，這裡不寫色碼。
 * 圖表（canvas）由 printReport / beforeprint 先用淺色圖表主題重畫，不再用 filter: invert。
 * 螢幕上才有的操作區一律掛 .no-print（main.css）。 */
@media print {
  .print-header {
    display: block;
    margin: 0 0 16px;
    padding: 0 0 12px;
    border-bottom: 2px solid var(--text);
    color: var(--text);
  }

  .print-header h1 {
    font-size: 18px;
    font-weight: 600;
    margin: 0 0 10px;
    color: var(--text);
  }

  .print-header dl {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 2px 24px;
    margin: 0;
  }

  .print-header dl > div {
    display: flex;
    gap: 8px;
    font-size: 12px;
  }

  .print-header dt {
    color: var(--text-2);
    min-width: 5em;
  }

  .print-header dd {
    margin: 0;
    color: var(--text);
    font-weight: 500;
  }

  .print-header-note {
    margin: 10px 0 0;
    font-size: 10px;
    color: var(--text-2);
  }

  .stats-grid,
  .stats-notice,
  .legend-container,
  .daily-list-container {
    page-break-inside: avoid;
  }

  .stat-card,
  .legend-container,
  .daily-sleep-list {
    box-shadow: none;
  }

  canvas {
    page-break-inside: avoid;
  }
}

/* ── RWD ──────────────────────────────────────────── */
@media (max-width: 768px) {
  .stats-grid {
    grid-template-columns: 1fr 1fr;
    padding: 0 14px;
  }
  .control-row {
    flex-direction: column;
  }
  .control-group {
    min-width: 100%;
  }
  .subject-bar,
  .stats-notice,
  .legend-container,
  .daily-list-container,
  .control-panel,
  .chart-container {
    padding-left: 14px;
    padding-right: 14px;
  }
  .quick-buttons {
    gap: 8px;
  }
  .filter-controls {
    gap: 10px;
  }
}

@media (max-width: 480px) {
  .stats-grid {
    grid-template-columns: 1fr;
  }
  .stat-value {
    font-size: 24px;
  }
  .header-action {
    padding: 0 var(--space-2);
  }
  .chart-actions {
    width: 100%;
    justify-content: flex-end;
  }
}
</style>
