<script setup>
import {computed, onMounted, onBeforeUnmount} from 'vue'
import {prepareReply} from './replyMarkdown.js'

const props = defineProps({text:String, playback:Object})
const emit = defineEmits(['progress','complete'])
const body = computed(()=>prepareReply(props.text))
const Preview = () => body.value.render(props.playback?.visible,props.playback?.active)

// 进度属于消息。离开会话即清理定时器，回来时按经过的时间追上进度，不重发问题。
let timer
function advance() {
  const playback = props.playback
  if (!playback?.active || playback.live) return
  const size = body.value.length
  const duration = Math.min(8000,Math.max(550,size*22))
  const visible = Math.ceil(size * (performance.now()-playback.started) / duration)
  if (visible>=size) {
    emit('complete')
    return
  }
  if (visible>playback.visible) {
    playback.visible = visible
    emit('progress')
  }
  timer = setTimeout(advance, 32)
}
onMounted(advance)
onBeforeUnmount(()=>clearTimeout(timer))
</script>

<template>
  <div class="reply" :aria-busy="!!playback?.active"><Preview/></div>
</template>

<style scoped>
.reply { min-width:0; overflow-wrap:anywhere; white-space:pre-wrap }
.reply :deep(p), .reply :deep(blockquote), .reply :deep(pre), .reply :deep(ul),
.reply :deep(ol), .reply :deep(.table-scroll) { margin: .72em 0 }
.reply :deep(:is(h1,h2,h3,h4,h5,h6)) {
  font-weight:650; color:var(--ink); line-height:1.5; font-size:1.07em; margin:1.2em 0 .5em
}
.reply :deep(h1) { font-size:1.28em }
.reply :deep(h2) { font-size:1.16em }
.reply :deep(strong) { font-weight:650; color:var(--ink) }
.reply :deep(a) { color:var(--accent); text-decoration:underline; text-underline-offset:3px }
.reply :deep(ol), .reply :deep(ul) { padding-left:1.5em }
.reply :deep(ol) { list-style:decimal }
.reply :deep(ul) { list-style:disc }
.reply :deep(li) { padding-left:.18em; margin:.28em 0 }
.reply :deep(li::marker) { color:var(--accent); font-weight:600 }
.reply :deep(blockquote) {
  padding:.55em 1em; border-left:3px solid #989cff; border-radius:0 7px 7px 0;
  background:#f6f7ff; color:#465779
}
.reply :deep(hr) { border:none; border-top:1px solid var(--line); margin:1em 0 }
.reply :deep(code) {
  font: .93em/1.65 ui-monospace,Consolas,monospace;
  background:#eef1fa; color:#3b449a; padding:.12em .35em; border-radius:4px
}
.reply :deep(pre) { background:#1d2944; padding:.9em 1em; overflow:auto; border-radius:9px; white-space:pre }
.reply :deep(pre code) { padding:0; background:none; color:#edf2ff }
.reply :deep(.table-scroll) { overflow-x:auto; border:1px solid var(--line); border-radius:9px }
.reply :deep(table) { width:100%; border-collapse:collapse; font-size:.95em; font-variant-numeric:tabular-nums }
.reply :deep(th), .reply :deep(td) { padding:.5em .9em; text-align:left; white-space:nowrap }
.reply :deep(th) { font-weight:600; color:#455281; background:#f3f5fe }
.reply :deep(td) { border-top:1px solid var(--line) }
.reply :deep(tr:nth-child(even) td) { background:#fafbff }
.reply :deep(:is(p,ul,ol,pre,blockquote,.table-scroll,h1,h2,h3,h4,h5,h6):first-child) { margin-top:0 }
.reply :deep(:is(p,ul,ol,pre,blockquote,.table-scroll,h1,h2,h3,h4,h5,h6):last-child) { margin-bottom:0 }
.reply :deep(.typing) {
  display:inline-block; height:1em; width:3px; margin-left:3px; vertical-align:-.12em;
  background:var(--accent); border-radius:3px; animation:blink .85s ease-in-out infinite alternate
}
@keyframes blink { to { opacity:.3 } }
</style>
