<script setup>
import { computed, ref, useId, watch } from 'vue'
import Icon from './Icon.vue'

const props = defineProps({ label:String, options:{ type:Array, required:true } })
const model = defineModel([Number, String])
const selected = computed(() => props.options.findIndex(item => item.value === model.value))
const listId = 'metric-list-' + useId()
const trigger = ref(null), list = ref(null)
const open = ref(false), active = ref(0)

function position() {
  const box = trigger.value.getBoundingClientRect()
  const menu = list.value
  const gap = 6, edge = 8
  const below = innerHeight - box.bottom - gap - edge
  const above = box.top - gap - edge
  const up = below < menu.scrollHeight + 2 && above > below
  menu.style.minWidth = Math.max(104, box.width) + 'px'
  menu.style.left = Math.max(edge, Math.min(box.right, innerWidth - edge) - menu.offsetWidth) + 'px'
  menu.style.top = up ? 'auto' : box.bottom + gap + 'px'
  menu.style.bottom = up ? innerHeight - box.top + gap + 'px' : 'auto'
  menu.style.maxHeight = Math.max(0, up ? above : below) + 'px'
}

// 保留按钮焦点，由浏览器的弹出层处理外部点击，避免被图表卡片裁切。
watch(open, (visible, _, onCleanup) => {
  if (!visible) return
  trigger.value.focus({ preventScroll:true })
  position()
  highlight(active.value)
  window.addEventListener('resize', position)
  window.addEventListener('scroll', position, true)
  onCleanup(() => {
    window.removeEventListener('resize', position)
    window.removeEventListener('scroll', position, true)
  })
}, { flush:'post' })

function highlight(i) {
  active.value = i
  list.value.children[i]?.scrollIntoView({ block:'nearest' })
}
function toggle() {
  active.value = Math.max(0, selected.value)
  list.value.togglePopover()
}
function choose(i) {
  model.value = props.options[i].value
  list.value.hidePopover()
}
function keydown(event) {
  const key = event.key
  if (key === 'Tab') {
    if (open.value) list.value.hidePopover()
    return
  }
  if (['ArrowDown','ArrowUp','Home','End'].includes(key)) {
    event.preventDefault()
    if (!open.value) toggle()
    const last = props.options.length - 1
    if (key === 'Home') highlight(0)
    else if (key === 'End') highlight(last)
    else highlight(Math.min(last, Math.max(0, active.value + (key === 'ArrowDown' ? 1 : -1))))
  } else if (open.value && ['Escape','Enter',' '].includes(key)) {
    event.preventDefault()
    event.stopPropagation()
    if (key === 'Escape') list.value.hidePopover()
    else choose(active.value)
  }
}
</script>

<template>
  <div class="metric-select">
    <button ref="trigger" type="button" role="combobox" :aria-label="label" :title="label"
            :disabled="!options.length" aria-haspopup="listbox" :aria-expanded="open"
            :popovertarget="listId" :aria-controls="listId" @click.prevent="toggle"
            :aria-activedescendant="open ? listId + '-' + active : null" @keydown="keydown">
      <span>{{ options[selected]?.label ?? label }}</span>
      <Icon name="chevronDown" :size="14"/>
    </button>
    <div ref="list" :id="listId" popover="auto" role="listbox" aria-label="可选指标"
         @beforetoggle="open = $event.newState === 'open'" @mousedown.prevent>
      <div v-for="(option,i) in options" :id="listId + '-' + i" :key="option.value"
           role="option" :aria-selected="i === selected" :class="{ active:i === active }"
           @pointermove="active = i" @click="choose(i)">
        {{ option.label }}<Icon v-if="i === selected" name="check" :size="14"/>
      </div>
    </div>
  </div>
</template>

<style scoped>
.metric-select { width:100px; flex:none; font-size:12px }
button,[role=option] { display:flex; align-items:center; justify-content:space-between; cursor:pointer; white-space:nowrap; color:#344563 }
button { width:100%; height:30px; padding:0 5px 0 7px; gap:2px; background:white; border:1px solid var(--line); border-radius:7px; font:inherit }
button span { overflow:hidden; text-overflow:ellipsis }
button svg { color:var(--muted) }
button:hover { border-color:#bbc1e7 }
button:focus-visible,button[aria-expanded=true] { outline:none; border-color:var(--accent) }
button[aria-expanded=true] svg { color:var(--accent); transform:rotate(180deg) }
[role=listbox] { position:fixed; inset:auto; margin:0; width:max-content; max-width:calc(100vw - 16px); overflow:auto; overscroll-behavior:contain; padding:4px; border:1px solid var(--line); border-radius:9px; background:white; box-shadow:0 6px 20px #1724421a }
[role=option] { height:30px; padding:0 7px; gap:6px; border-radius:5px }
[role=option].active { background:#f4f6fc }
[aria-selected=true] { color:var(--accent); font-weight:550 }
[aria-selected=true].active { background:var(--wash) }
</style>
