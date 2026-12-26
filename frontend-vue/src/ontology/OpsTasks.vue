<script setup>
import { nextTick, ref } from 'vue'
import Icon from './Icon.vue'
import { log } from './opsLog.js'
import { DEVICES } from './signals.js'
import { makeTask, periods, kinds, runTask } from './opsTasks.js'

const props = defineProps({ energy: Object })
const draft = ref(null), nameInput = ref(null)
const time = ms => new Date(ms).toLocaleTimeString('zh-CN', { hour12: false })

async function start() {
  draft.value = { name: '', kind: 'inspection', deviceId: DEVICES[0].id, intervalMs: 60000 }
  await nextTick()
  nameInput.value?.focus()
}
function create() {
  if (!draft.value.name) return
  const tasks = props.energy.tasks
  tasks.unshift(makeTask(tasks.length + 1, draft.value))
  log(props.energy,'已创建并启用任务 · ' + draft.value.name,'任务管理')
  draft.value = null
}
function toggle(task) {
  task.enabled = !task.enabled
  log(props.energy,(task.enabled ? '已启用任务' : '已停用任务') + ' · ' + task.name,'任务管理')
  task.nextAt = task.enabled ? Date.now() + task.intervalMs : null
}
</script>

<template>
  <section class="ops-tasks">
    <div class="intro">
      <span>仅在本页打开期间定时读取模拟数据，可在日志中心查看运行结果。</span>
      <button v-if="!draft" class="primary" @click="start"><Icon name="plus" :size="15"/>创建任务</button>
    </div>
    <form v-if="draft" @submit.prevent="create" @keydown.esc="draft = null">
      <label>任务名称<input ref="nameInput" v-model.trim="draft.name" required maxlength="32" placeholder="例如，储能柜温度巡检"></label>
      <label>任务类型<select v-model="draft.kind"><option v-for="(label,key) in kinds" :key="key" :value="key">{{ label }}</option></select></label>
      <label>目标设备<select v-model="draft.deviceId">
        <option value="">全部设备</option>
        <option v-for="d in DEVICES" :key="d.id" :value="d.id">{{ d.name }}{{ d.name.includes(d.id) ? '' : ' · ' + d.id }}</option>
      </select></label>
      <label>执行周期<select v-model="draft.intervalMs"><option v-for="(label,ms) in periods" :key="ms" :value="Number(ms)">{{ label }}</option></select></label>
      <div class="controls">
        <button type="button" @click="draft = null">取消</button>
        <button class="primary" :disabled="!draft.name">保存并启用</button>
      </div>
    </form>
    <div class="list">
      <div class="row headings"><span>任务 / 目标</span><span>执行周期</span><span>最近结果</span><span>状态</span><span>操作</span></div>
      <article v-for="task in energy.tasks" :key="task.id" class="row" :aria-label="task.name">
        <div><strong>{{ task.name }}</strong><small>{{ kinds[task.kind] }} · {{ task.deviceId || '全部设备' }}</small></div>
        <div>{{ periods[task.intervalMs] }}<small>{{ task.enabled ? '下次 ' + time(task.nextAt) : '已暂停调度' }}</small></div>
        <div aria-live="polite" class="result">
          <template v-if="task.lastAt !== null">{{ task.result }}<small>最近运行 {{ time(task.lastAt) }}</small></template>
          <span v-else class="muted">尚未运行</span>
        </div>
        <span class="status" :class="{ enabled: task.enabled }">{{ task.enabled ? '已启用' : '已停用' }}</span>
        <div class="controls">
          <button @click="toggle(task)">{{ task.enabled ? '停用' : '启用' }}</button>
          <button class="run" @click="runTask(energy, task)">立即运行</button>
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
.ops-tasks { container-type:inline-size; font-size:13px; line-height:1.5; color:#263652; font-variant-numeric:tabular-nums }
.intro,.controls,button,.status { display:flex; align-items:center; gap:8px }
.intro { justify-content:space-between; gap:12px; flex-wrap:wrap; margin-bottom:16px }
.intro span,.muted,small,.headings,.status { color:var(--muted,#758198) }
button,input,select { border:1px solid var(--line,#e6eaf2); background:white; color:inherit; border-radius:7px; padding:6px 10px; font:inherit }
button { cursor:pointer; white-space:nowrap }
button:hover { color:var(--accent,#5455e7); border-color:currentColor }
button.primary { background:var(--accent,#5455e7); color:white; border-color:transparent; gap:5px; padding-inline:13px }
button.primary:hover { filter:brightness(.94) }
button:disabled { opacity:.5; cursor:default }
.run { background:#f1f2ff; color:var(--accent,#5455e7); border-color:transparent }
form { display:grid; gap:12px; grid-template-columns:1.3fr 1fr 1.4fr 1fr; margin-bottom:16px; padding:16px; background:#f7f9fd; border-radius:10px }
label { min-width:0; display:grid; gap:6px }
input,select { width:100%; min-width:0 }
form .controls { grid-column:1/-1; justify-content:flex-end }
.list { border:1px solid var(--line,#e6eaf2); border-radius:10px; overflow:hidden }
.row { display:grid; align-items:center; grid-template-columns:1.2fr 110px 1.5fr 64px 136px; gap:16px; padding:18px 16px; overflow-wrap:anywhere }
.headings { background:#f7f9fd; font-size:12px; padding-block:11px }
article { border-top:1px solid var(--line,#e6eaf2) }
strong { font-size:14px; font-weight:600; color:#18243e }
small { display:block; font-size:12px; margin-top:4px }
.status { gap:6px; white-space:nowrap }
.status::before { content:''; width:6px; height:6px; border-radius:50%; background:currentColor }
.enabled { color:#168264 }
@container (max-width:790px) {
  .headings { display:none }
  article.row { grid-template-columns:1fr auto; gap:12px; padding:16px }
  article:first-of-type { border-top:none }
  .status { grid-area:1/2; justify-self:end }
  .controls { justify-self:end }
  .result { grid-column:1/-1; grid-row:3; background:#f7f9fd; border-radius:7px; padding:9px 12px }
  form { grid-template-columns:1fr 1fr }
}
@container (max-width:400px) {
  form { grid-template-columns:1fr }
  article.row { padding:13px }
  article > div:nth-child(2) { grid-column:1/-1; display:flex; gap:12px; flex-wrap:wrap; align-items:center }
  article > div:nth-child(2) small { margin:0 }
  .controls { grid-column:1/-1; justify-self:start }
}
</style>
