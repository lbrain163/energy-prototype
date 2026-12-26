<script setup>
import { computed, ref, watch } from 'vue'
import Icon from './Icon.vue'
import { equipmentImage } from './equipment'
import { DEVICES, PROJECTS, SITES, deviceStatus } from './energy.js'

const props = defineProps({ energy: Object, deviceId: String })
const emit = defineEmits(['select'])
const query = ref(''), filter = ref('全部')
const folded = ref(new Set())
const statuses = computed(() => Object.fromEntries(DEVICES.map(d => [d.id, deviceStatus(props.energy, d)])))
const matches = computed(() => {
  const q = query.value.trim().toLowerCase()
  return DEVICES.filter(device => {
    const site = SITES.find(s => s.id === device.siteId)
    const project = PROJECTS.find(p => p.id === site.projectId)
    return [project.name, project.id, site.name, site.id, device.name, device.id, device.typeName, device.pointNo, device.protocol]
      .some(value => value.toLowerCase().includes(q))
  })
})
const states = computed(() => ['全部', '在线', '异常', '离线'].map(name => ({
  name, count: matches.value.filter(d => name === '全部' || statuses.value[d.id] === name).length
})))
const tree = computed(() => {
  const devices = matches.value.filter(d => filter.value === '全部' || statuses.value[d.id] === filter.value)
  return PROJECTS.map(project => ({
    ...project,
    sites: SITES.filter(s => s.projectId === project.id)
      .map(site => ({ ...site, devices: devices.filter(d => d.siteId === site.id) }))
      .filter(site => site.devices.length)
  })).filter(project => project.sites.length)
})

function toggle(id) {
  if (!folded.value.delete(id)) folded.value.add(id)
}
watch([query, filter], () => folded.value.clear())
watch(() => props.deviceId, id => {
  const site = SITES.find(s => s.id === DEVICES.find(d => d.id === id)?.siteId)
  if (site) {
    folded.value.delete(site.id)
    folded.value.delete(site.projectId)
  }
}, { immediate: true })
</script>

<template>
  <div class="device-browser">
    <label class="search">
      <Icon name="search" :size="15"/>
      <input v-model="query" aria-label="搜索项目、站点、设备" placeholder="搜索项目、站点、设备" @keydown.esc="query = ''">
      <button v-if="query" aria-label="清空搜索" @click="query = ''"><Icon name="close" :size="14"/></button>
    </label>
    <div class="stats" aria-label="设备状态筛选">
      <button v-for="s in states" :key="s.name" :class="{ fault:s.name === '异常' && s.count }" :aria-pressed="s.name === filter" @click="filter = s.name">
        <strong>{{ s.count }}</strong>{{ s.name }}
      </button>
    </div>
    <section v-for="project in tree" :key="project.id">
      <button class="group" :aria-expanded="!folded.has(project.id)" @click="toggle(project.id)">
        <Icon :name="folded.has(project.id) ? 'chevronRight' : 'chevronDown'" :size="13"/>
        <Icon name="folder" :size="16"/><span :title="project.name">{{ project.name }}</span>
      </button>
      <template v-if="!folded.has(project.id)">
        <div v-for="site in project.sites" :key="site.id">
          <button class="group site" :aria-expanded="!folded.has(site.id)" @click="toggle(site.id)">
            <Icon :name="folded.has(site.id) ? 'chevronRight' : 'chevronDown'" :size="13"/>
            <Icon name="site" :size="15"/><span :title="site.name">{{ site.name }}</span><small>{{ site.devices.length }}</small>
          </button>
          <div v-if="!folded.has(site.id)" class="branch">
            <button v-for="d in site.devices" :key="d.id" class="leaf" :aria-pressed="deviceId === d.id" @click="emit('select', d.id)">
              <span class="thumb">
                <img :src="equipmentImage(d)" alt="">
                <i :data-status="statuses[d.id]" :title="statuses[d.id]" role="img" :aria-label="statuses[d.id]"/>
              </span>
              <span :title="d.name + ' · ' + d.id">{{ d.name }}</span>
              <small>{{ d.protocol }} · {{ energy.onboarded.has(d.id) ? '已接入' : '待接入' }}</small>
            </button>
          </div>
        </div>
      </template>
    </section>
    <div v-if="!tree.length" class="empty">没有匹配的设备<button @click="query = ''; filter = '全部'">清除筛选</button></div>
  </div>
</template>

<style scoped>
.device-browser { padding:2px 12px 16px; font-size:13px; color:#26334b }
button { cursor:pointer; border-radius:7px }
button:hover { background:#f3f5fa }
button[aria-pressed="true"] { background:#eeefff; color:var(--accent,#5455e7) }
.search,.group { display:flex; align-items:center; gap:6px; width:100%; min-height:34px }
.search { border-radius:8px; padding:0 9px; border:1px solid var(--line,#e6eaf2); color:var(--muted,#758198); background:white }
.search:focus-within { border-color:var(--accent,#5455e7) }
.search input { flex:1; width:0; outline:none; color:#18243e }
.search button { display:grid }
.stats { display:grid; grid-template-columns:repeat(4,1fr); gap:3px; padding:12px 0; margin-bottom:8px; border-bottom:1px solid var(--line,#e6eaf2) }
.stats button { display:grid; justify-items:center; gap:1px; padding:5px 0; font-size:12px }
.stats strong { font-size:17px; font-variant-numeric:tabular-nums; line-height:21px }
.group { text-align:left; padding:0 5px; font-weight:600 }
.group span,.leaf span,.leaf small { overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.group svg { flex-shrink:0; color:var(--muted,#758198) }
.site { padding-left:18px; font-weight:500 }
.site small { margin-left:auto }
.branch { margin:1px 0 5px 24px; padding-left:5px; border-left:1px solid var(--line,#e6eaf2) }
.leaf { display:grid; grid-template-columns:30px minmax(0,1fr); gap:1px 7px; align-content:center; text-align:left; width:100%; min-height:52px; padding:4px 6px; line-height:18px }
.leaf .thumb { position:relative; align-self:center; grid-row:1/3; overflow:visible }
.thumb img { display:block; width:30px; height:30px; object-fit:contain }
.leaf[aria-pressed="true"] span { font-weight:600 }
small { font-size:11px; color:var(--muted,#758198) }
.leaf small { grid-column:2 }
.leaf i { position:absolute; right:-1px; bottom:-1px; width:8px; height:8px; border-radius:50%; background:#a9b1c0; box-shadow:0 0 0 1.5px white }
.leaf [data-status="在线"] { background:#21ae80 }
.leaf [data-status="异常"] { background:#ef2539 }
.stats .fault,.thumb:has([data-status="异常"]) + span { color:var(--danger) }
.stats .fault[aria-pressed="true"] { background:#ffebee }
@media (min-width:941px) and (max-width:1150px) {
  .branch { margin-left:13px; padding-left:3px }
  .leaf { padding-inline:4px; column-gap:6px }
}
.empty { display:grid; justify-items:center; gap:10px; color:var(--muted,#758198); padding:28px 0 }
.empty button { color:var(--accent,#5455e7) }
</style>
