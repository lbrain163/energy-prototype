<script setup>
const nodes = [
  ['项目','智慧能源一期','#5275ee'],
  ['站点','苏州光储站','#4099ea'],
  ['设备','储能柜 ESS-02','#5569dc'],
  ['信号量','柜温 41.5 ℃','#745adf'],
  ['告警','储能柜过温','#f38c42'],
  ['工单','WO2290','#17af93']
]
</script>

<template>
  <figure aria-label="能源业务本体关系示意图">
    <figcaption>能源业务本体关系</figcaption>
    <ol>
      <li v-for="([label,example,color],i) in nodes" :key="label" :style="{color}">
        <svg viewBox="0 0 100 88" aria-hidden="true">
          <defs>
            <linearGradient :id="'paint'+i" x1=".15" y1="0" x2=".85" y2="1">
              <stop stop-color="currentColor" stop-opacity=".5"/><stop offset=".86" stop-color="currentColor"/>
            </linearGradient>
          </defs>
          <g stroke-linejoin="round">
            <path d="M9 59 50 43 91 59V65Q91 67 87 69L55 83Q50 85 45 83L13 69Q9 67 9 65Z" fill="currentColor" opacity=".22"/>
            <path d="M10 61Q7 59 12 56L46 42Q50 40 54 42L88 56Q93 59 90 61L54 77Q50 79 46 77Z" fill="white"/>
            <path d="M10 61Q7 59 12 56L46 42Q50 40 54 42L88 56Q93 59 90 61L54 77Q50 79 46 77Z" fill="currentColor" opacity=".13"/>
            <ellipse cx="51" cy="59" rx="25" ry="8" fill="currentColor" opacity=".14"/>
            <g v-if="i===0">
              <path d="m25 22 23-10 17 7v36L43 65l-18-8Z" fill="#eaf1ff"/>
              <path d="m25 22 18 8 22-11-17-7Z" fill="#baccff"/>
              <path d="m43 30 22-11v36L43 65Z" :fill="'url(#paint'+i+')'"/>
              <path d="M29 30v23l10 5V35Z" fill="#b4caff"/>
              <path v-for="j in 5" :key="j" :d="'M47 '+(29+j*5)+'l13-6'" fill="none" stroke="#dceaff" stroke-width="2"/>
              <path d="m49 44 16-7 12 5v16l-16 8-12-6Z" fill="#d9e6ff"/>
              <path d="m49 44 12 5 16-7-12-5Z" fill="#aac8ff"/>
              <path d="m61 49 16-7v16l-16 8Z" fill="#4872dd"/>
              <path d="M66 53l7-3m-7 8 7-3" stroke="white" stroke-width="2"/>
            </g>
            <g v-else-if="i===1">
              <path d="M24 53 36 13l12 39M31 31h10m-13 9h16m-17 8 14-17m4 17L31 31M25 25h22M29 18h14" fill="none" stroke="#6081c3" stroke-width="2.5" stroke-linecap="round"/>
              <circle cx="68" cy="20" r="7" fill="#ffbc52"/>
              <g stroke="#6081c3" stroke-width="3"><path d="M48 49v14m20-20v14"/></g>
              <path d="M34 49 47 27l34 9-13 23Z" fill="#385fd7" stroke="white" stroke-width="2"/>
              <path d="M34 49 47 27l34 9-13 23Z" :fill="'url(#paint'+i+')'"/>
              <path d="M40 38l34 10M56 30 43 52m21-20L51 54m22-20L60 56" stroke="#d8faff" stroke-width="1.3"/>
            </g>
            <g v-else-if="i===2">
              <path d="M28 19 46 11 73 20v37L55 67 28 57Z" fill="#e0ebff" stroke="#b5c6ee"/>
              <path d="M28 19 46 11 73 20 55 29Z" fill="#b8cffd"/>
              <path d="M55 29 73 20v37L55 67Z" :fill="'url(#paint'+i+')'"/>
              <path d="M32 26 51 33v29L32 55Z" fill="#f7faff" stroke="#b9cff6"/>
              <path d="M35 31l13 5v6l-13-5Z" fill="#48588f"/>
              <path d="M37 34l4 1.5" stroke="#69e5ca" stroke-width="2"/>
              <path d="m43 43-6 6 4 1-1 6 6-7-4-1Z" fill="#ffb039"/>
              <path d="M60 34l8-4m-8 9 8-4m-8 9 8-4" stroke="#dbe8ff" stroke-width="2"/>
            </g>
            <g v-else-if="i===3">
              <path d="M45 46v12l-9 5 13 5 15-8-10-3V44Z" fill="#a5a7f4"/>
              <path d="M24 22 66 10q4-1 7 1l5 4v34L33 63l-9-5Z" fill="#a9b2f9"/>
              <path d="M30 28q0-4 4-5l40-12q5-1 5 4v30q0 4-3 5L35 63q-5 1-5-4Z" fill="#e4e4ff"/>
              <path d="M34 28 75 15v30L34 58Z" fill="#6151ce"/>
              <path d="M34 28 75 15v30L34 58Z" :fill="'url(#paint'+i+')'"/>
              <path d="m37 45 8-3 4-9 6 13 5-15 4 5 8-3" fill="none" stroke="#fff" stroke-width="2.7" stroke-linecap="round"/>
            </g>
            <g v-else-if="i===4">
              <ellipse cx="50" cy="56" rx="24" ry="10" fill="#aa633b"/>
              <circle cx="50" cy="58" r="8" fill="#ffc567"/>
              <path d="M26 55c0-5 6-6 6-19 0-11 7-19 18-19s18 8 18 19c0 13 6 14 6 19 0 7-48 7-48 0Z" fill="#ffcb72"/>
              <circle cx="50" cy="17" r="4" fill="#ffae47"/>
              <path d="M26 55c0-5 6-6 6-19 0-11 7-19 18-19s18 8 18 19c0 13 6 14 6 19 0 7-48 7-48 0Z" :fill="'url(#paint'+i+')'"/>
              <path d="M40 34q0-5 5-8M23 35q0-9 5-14m49 14q0-9-5-14" stroke="#ffdf9c" stroke-width="4" fill="none" stroke-linecap="round"/>
              <path d="M50 33v10m0 7v.1" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
            </g>
            <g v-else>
              <path d="m31 17 32-7q5-1 7 4l-1 41-34 10-7-4V22q0-4 3-5Z" fill="#6fcabb"/>
              <path d="m35 20 32-8q5-1 5 4v38q0 4-4 5l-32 8q-4 1-4-4V25q0-4 3-5Z" :fill="'url(#paint'+i+')'"/>
              <path d="M37 25 67 17v37L37 62Z" fill="#f2fffe"/>
              <path d="M43 16 59 12v8l-16 4Z" fill="#339d94"/>
              <path d="m43 33 17-5m-17 12 17-5m-17 12 9-3" stroke="#9dded6" stroke-width="3" stroke-linecap="round"/>
              <circle cx="66" cy="52" r="12" fill="#16b595" stroke="#e4fff7" stroke-width="2"/>
              <path d="m61 52 4 4 6-8" stroke="white" stroke-width="3" stroke-linecap="round" fill="none"/>
            </g>
          </g>
        </svg>
        <strong>{{ label }}</strong><span>{{ example }}</span>
      </li>
    </ol>
  </figure>
</template>

<style scoped>
figure {margin:clamp(16px,calc(14dvh - 69px),96px) 0 0}
figcaption {display:flex; align-items:center; justify-content:center; gap:16px; font-size:14px; font-weight:550; letter-spacing:1.5px; color:#7a87a2}
figcaption::before,figcaption::after {content:''; width:80px; height:1px; background:linear-gradient(90deg,transparent,#d5dcf0)}
figcaption::after {transform:rotate(180deg)}
ol {display:grid; grid-template-columns:repeat(6,1fr); padding:0; list-style:none; margin:clamp(8px,calc(6dvh - 31px),38px) 0 0}
li {position:relative; display:flex; align-items:center; flex-direction:column; gap:4px; --size:clamp(54px,calc(14dvh - 32px),100px)}
li:not(:last-child)::before {content:''; position:absolute; left:calc(50% + var(--size)*.49); top:calc(var(--size)*.54); width:calc(100% - var(--size)*.98); border-top:1.5px dashed #c4cee8}
li:not(:last-child)::after {content:''; position:absolute; right:calc(-50% + var(--size)*.5); top:calc(var(--size)*.54 - 2.5px); width:6px; height:6px; border-top:1.5px solid #aebddd; border-right:1.5px solid #aebddd; transform:rotate(45deg)}
li svg {width:var(--size); height:auto; filter:drop-shadow(0 5px 6px #5662ae13)}
strong {color:#35425b; margin-top:5px; font-size:15px; font-weight:600}
span {color:#7d89a2; font-size:13px}
@media (max-height:690px) {
  li {gap:2px}strong {margin-top:2px; font-size:14px}span {font-size:12px}
}
@container (max-width:760px) {li {--size:clamp(54px,calc(14dvh - 32px),70px)}span {font-size:12px}}
@container (max-width:590px) {
  ol {grid-template-columns:repeat(3,1fr); gap:13px 0; margin-top:13px}li {--size:65px; gap:1px}
  li:nth-child(3)::before,li:nth-child(3)::after {display:none}
  figure {margin-top:27px}strong {font-size:14px}figcaption {font-size:13px}
  @media (max-height:800px) {
    figure {margin-top:18px}
    ol {margin-top:9px; row-gap:9px}
    li {--size:54px}
  }
}
</style>
