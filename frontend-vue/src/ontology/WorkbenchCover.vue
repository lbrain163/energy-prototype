<script setup>
import { computed } from 'vue'
import Icon from './Icon.vue'
import { projectList } from './projects'
import hospital from './scenes/hospital.webp'
import office from './scenes/office.webp'
import wuhan from './scenes/wuhan.webp'
import solar from './equipment/solar.webp'
import storage from './equipment/storage.webp'

const props = defineProps({template:Object, item:Object})
const art = { hospital, office, wuhan, grid:storage }
const image = computed(() => art[props.item?.scope[0] || 'hospital'])
const scope = computed(() => {
  if (!props.item) return props.template.intro
  return props.template.id === 'panorama'
    ? props.item.scope.length + ' 个项目'
    : props.template.scopes.find(s => s.id === props.item.scope[0]).name
})
</script>

<template>
  <div class="cover" :class="template.id" :style="{ '--tint':template.tint, '--tone':template.color }">
    <div class="caption">
      <span><Icon :name="template.icon" :size="16"/>{{ item ? template.title : template.tag }}</span>
      <strong :title="item?.name">{{ item?.name || template.title }}</strong>
      <small>{{ scope }}</small>
    </div>
    <div aria-hidden="true" class="art">
      <img v-if="template.id==='project'" :src="image" alt="" :class="{grid:image===storage}">
      <template v-else-if="template.id==='solar'">
        <i></i><img :src="solar" alt="">
      </template>
      <template v-else-if="template.id==='panorama'">
        <div class="stack" v-for="p in projectList.filter(p=>p.id!=='grid')" :key="p.id">
          <img :src="art[p.id]" alt="">
        </div>
      </template>
      <div v-else class="chart">
        <span v-for="h in [32,50,40,75,57,90,36,45]" :key="h" :style="{height:h+'%'}"></span>
        <b><Icon name="bell" :size="24"/></b>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cover { position:relative; isolation:isolate; display:flex; align-items:center; min-height:156px; overflow:hidden; padding:22px 0 22px 22px; background:linear-gradient(120deg,color-mix(in srgb,var(--tint) 60%,white),var(--tint)) }
.caption { width:59%; z-index:1 }
.caption span { display:flex; align-items:center; gap:6px; font-size:12px; font-weight:550; color:var(--tone) }
strong { display:block; font-weight:650; font-size:21px; margin:8px 0 5px; letter-spacing:.2px; line-height:1.4; text-overflow:ellipsis; white-space:nowrap; overflow:hidden }
small { text-wrap:balance; color:#54637c; font-size:13px; display:block; max-width:16em; line-height:1.7 }
.art { position:absolute; inset:0 0 0 58%; display:grid; place-items:center; isolation:isolate }
img { width:100%; height:100%; object-fit:cover }
.project .art { left:47% }
.project img { position:absolute; mask-image:linear-gradient(90deg,transparent 1%,#000 50%); object-position:48% 50% }
.project img.grid { object-fit:contain; mask-image:none; right:4%; width:74%; height:85% }
.solar img { position:absolute; width:91%; height:85%; right:6%; bottom:5%; object-fit:contain; filter:drop-shadow(0 6px 5px #104a5520) }
.solar i { position:absolute; right:24%; top:14%; border-radius:50%; width:42px; height:42px; background:linear-gradient(#ffdb7b,#fdba51); box-shadow:0 0 0 8px #fff9df73,0 0 0 16px #fffbea5e }
.panorama .stack { position:absolute; width:63%; aspect-ratio:1.62; border-radius:10px; overflow:hidden; border:4px solid white; box-shadow:0 6px 19px #2f609a26; transform:rotate(-7deg); translate:-20% 20%; z-index:2 }
.panorama .stack:nth-child(2) { transform:rotate(3deg); translate:-3% 0; z-index:1 }
.panorama .stack:nth-child(3) { transform:rotate(12deg); translate:15% -27%; z-index:0 }
.chart { position:relative; right:6%; display:flex; justify-content:space-between; align-items:end; gap:5px; width:73%; height:51%; padding:12px; border-radius:11px; background:#fffb; box-shadow:0 9px 20px #9d2a3e13; transform:rotate(-4deg); border:1px solid white }
.chart span { flex:1; border-radius:3px; background:#ffb8ae }
.chart span:nth-child(2n) { background:#fa716f }
.chart b { display:grid; place-items:center; width:42px; height:42px; position:absolute; right:-8px; top:-17px; border-radius:14px; transform:rotate(13deg); color:white; background:linear-gradient(140deg,#ff917f,#ea495e); box-shadow:0 4px 12px #d4344333 }
@container cover (max-width:450px) {
  .cover { min-height:145px; padding:18px 0 18px 16px }
  strong { font-size:19px }
  small { font-size:12px }
  .caption { width:55% }
  .project .art { left:53% }
  .project .caption { width:50% }
  .chart { gap:4px; padding:8px }
}
</style>
