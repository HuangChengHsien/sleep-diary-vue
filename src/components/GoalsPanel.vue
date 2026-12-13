<template>
  <!-- 家長自填的小目標。眠手帳只提供記下來的地方：不建議目標、不比對紀錄（見 lib/parent-goals.js） -->
  <section class="goals-panel no-print" aria-labelledby="goals-panel-title">
    <h2 id="goals-panel-title"><AppIcon name="pencil-line" class="title-icon" />小目標</h2>
    <p class="info-box">{{ INTRO }}</p>

    <ul v-if="sortedGoals.length > 0" class="goal-items">
      <li v-for="goal in sortedGoals" :key="goal.id" class="goal-item">
        <div class="goal-body">
          <span class="goal-period">{{ formatGoalPeriod(goal) }}</span>
          <span class="goal-text">{{ goal.text }}</span>
        </div>
        <div class="goal-actions">
          <button type="button" class="btn-small" @click="startEdit(goal)">編輯</button>
          <button type="button" class="btn-small" @click="removeGoal(goal)">刪除</button>
        </div>
      </li>
    </ul>

    <form v-if="form" class="goal-form" @submit.prevent="submit">
      <h3>{{ form.id ? '修改小目標' : '新增小目標' }}</h3>
      <div class="form-row">
        <div class="form-group wide">
          <label for="goal-text">目標</label>
          <input
            id="goal-text"
            v-model="form.text"
            type="text"
            :maxlength="GOAL_TEXT_MAX"
            autocomplete="off"
          />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label for="goal-start">開始日期</label>
          <input id="goal-start" v-model="form.startDate" type="date" />
        </div>
        <div class="form-group">
          <label for="goal-end">結束日期（可留空）</label>
          <input id="goal-end" v-model="form.endDate" type="date" :min="form.startDate" />
        </div>
      </div>
      <p v-if="formError" class="form-error" role="alert">{{ formError }}</p>
      <div class="form-buttons">
        <button type="submit" class="btn-primary" :disabled="saving">儲存</button>
        <button type="button" class="btn-small" @click="cancel">取消</button>
      </div>
    </form>

    <p v-if="!form && formError" class="form-error" role="alert">{{ formError }}</p>

    <button v-if="!form" type="button" class="btn-small add-goal" @click="startAdd">
      <AppIcon name="plus" />
      記下小目標
    </button>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import AppIcon from '@/components/ui/AppIcon.js'
import { getTodayString } from '@/lib/local-date.js'
import {
  GOAL_TEXT_MAX,
  sortGoals,
  validateGoalInput,
  buildGoal,
  formatGoalPeriod,
} from '@/lib/parent-goals.js'

// 中文句子不能在模板裡換行（換行會變成空格），所以放成字串
const INTRO =
  '回診時和醫師談好的目標可以記在這裡。眠手帳不建議目標，也不比對紀錄是否達成；' +
  '趨勢頁與列印報告會照你寫的原文列出，就寢與起床趨勢圖也會標出目標期間。'

const props = defineProps({
  goals: { type: Array, default: () => [] },
  // 存檔：收到整組新的目標陣列，回傳 Promise；失敗時丟出錯誤
  saveGoals: { type: Function, required: true },
})

const sortedGoals = computed(() => sortGoals(props.goals))

const form = ref(null)
const formError = ref('')
const saving = ref(false)

const startAdd = () => {
  formError.value = ''
  form.value = { id: null, text: '', startDate: getTodayString(), endDate: '' }
}

const startEdit = (goal) => {
  formError.value = ''
  form.value = {
    id: goal.id,
    text: goal.text,
    startDate: goal.startDate,
    endDate: goal.endDate || '',
  }
}

const cancel = () => {
  form.value = null
  formError.value = ''
}

// 存檔成功回傳 true；失敗時把訊息顯示在表單上
const save = async (goals) => {
  saving.value = true
  formError.value = ''
  try {
    await props.saveGoals(goals)
    return true
  } catch (err) {
    formError.value = `儲存失敗：${err.message}`
    return false
  } finally {
    saving.value = false
  }
}

const submit = async () => {
  const error = validateGoalInput(form.value)
  if (error) {
    formError.value = error
    return
  }
  const { id, text, startDate, endDate } = form.value
  const goals = id
    ? props.goals.map((g) =>
        g.id === id ? { ...g, text: text.trim(), startDate, endDate: endDate || null } : g,
      )
    : [...props.goals, buildGoal({ text, startDate, endDate })]
  if (await save(goals)) cancel()
}

const removeGoal = async (goal) => {
  if (!confirm(`確定要刪除這個小目標嗎？\n「${goal.text}」`)) return
  await save(props.goals.filter((g) => g.id !== goal.id))
}
</script>

<style scoped>
.goals-panel {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-1);
  padding: var(--space-5);
  margin-bottom: var(--space-5);
  box-sizing: border-box;
  color: var(--text);
}

.goals-panel h2 {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--text);
  border-bottom: 1px solid var(--border);
  padding-bottom: 10px;
  margin: 0 0 var(--space-4);
  font-size: 18px;
  font-weight: 600;
}

.title-icon {
  color: var(--primary);
}

.info-box {
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 10px 14px;
  margin: 0 0 var(--space-4);
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-2);
}

.goal-items {
  list-style: none;
  margin: 0 0 var(--space-4);
  padding: 0;
}

.goal-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: 10px 0;
  border-bottom: 1px solid var(--border);
}

.goal-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.goal-period {
  font-size: 12px;
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
}

.goal-text {
  font-size: 15px;
  overflow-wrap: anywhere;
}

.goal-actions {
  display: flex;
  gap: var(--space-2);
  flex-shrink: 0;
}

.goal-form {
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 18px;
}

.goal-form h3 {
  margin: 0 0 14px;
  color: var(--text-2);
  font-size: 14px;
  font-weight: 500;
}

.form-row {
  display: flex;
  gap: 15px;
  margin-bottom: 14px;
  flex-wrap: wrap;
}

.form-group {
  flex: 1;
  min-width: 160px;
}

.form-group.wide {
  flex-basis: 100%;
}

.form-group label {
  display: block;
  margin-bottom: 5px;
  font-size: 12px;
  font-weight: 500;
  color: var(--text-2);
}

.form-group input {
  width: 100%;
  min-height: var(--tap-min);
  padding: 8px 10px;
  background: var(--surface-2);
  color: var(--text);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  font: inherit;
  font-size: 16px;
  box-sizing: border-box;
}

.form-group input:focus {
  border-color: var(--primary);
}

.form-error {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--warning);
}

.form-buttons {
  display: flex;
  gap: var(--space-2);
  align-items: center;
}

.btn-small {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: var(--tap-min);
  padding: 6px 14px;
  font-size: 14px;
  background: transparent;
  color: var(--text);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  cursor: pointer;
  font-family: inherit;
}

.btn-small:hover {
  background: var(--surface-2);
}

.btn-primary {
  min-height: var(--tap-min);
  padding: 10px 18px;
  background: var(--primary);
  color: var(--on-primary);
  border: none;
  border-radius: var(--radius-sm);
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}

.btn-primary:hover:not(:disabled) {
  background: var(--primary-hover);
}

.btn-primary:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

@media (max-width: 768px) {
  .form-row {
    flex-direction: column;
    gap: 10px;
  }
  .goal-item {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
