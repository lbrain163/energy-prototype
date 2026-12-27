<script>
const paths = {
  plug:'M8 3v5m8-5v5M5 8h14v3a7 7 0 0 1-14 0V8Zm7 10v4',
  bars:'M3 3v18h18M8 17v-5m5 5V4m5 13V8',
  donut:'M10 3a9 9 0 1 0 11 11h-5a4 4 0 1 1-6-6ZM14 3v7h7a9 9 0 0 0-7-7Z',
  gauge:'M4 18a10 10 0 1 1 16 0H4Zm8-4 5-6M5 12h1m12 0h1M12 5v1',
  workbench:'M3 4h8v7H3zM15 4h6v4h-6zM3 15h8v5H3zM15 12h6v8h-6z',
  knowledge:'M12 6Q9 3 3 4a1 1 0 0 0-1 1v13q6-1 10 2 4-3 10-2V5a1 1 0 0 0-1-1q-6-1-9 2v14M5 8l4 1M5 12l4 1',
  prompt:'M4 4h16v12H9l-5 4zM8 8h8m-8 4h4',
  file:'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h4',
  memory:'M9 21h6m-6-4h6v-1a5 5 0 0 1 1.6-3.2 6.5 6.5 0 1 0-9.2 0A5 5 0 0 1 9 16zM10 9l2 2 2-2m-2 2v6',
  projects:'M3 7h18v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 11q9 5 18 0M12 12v4',
  hospital:'M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16M3 21h18M9 21v-6h6v6M12 6v5M9.5 8.5h5',
  office:'M2 21h20M4 21V4l10-2v19m0-13 6 1v12M8 7h2m-2 4h2m-2 4h2',
  grid:'M13 2 5 13h6l-1 9 9-12h-7zM4.5 5A10 10 0 0 0 4 18m15.5 1a10 10 0 0 0 .5-13',
  water:'M12 2C9 6.4 5 10.5 5 14a7 7 0 1 0 14 0c0-3.5-4-7.6-7-12ZM8.5 14a3.5 3.5 0 0 0 3.5 3.5',
  gas:'M11 2c1 5-5 7-5 13a7 7 0 1 0 14 0c0-3-1.5-5-3.5-7 .5 2.5-1 4-2.5 4C16 7 13 4 11 2ZM10 18c0-1.5 1.5-3 2.5-4 .1 1.8 2.5 2.6 2.5 4a2.5 2.5 0 1 1-5 0Z',
  solar:'M5 11h14l3 9H2zM9.5 11l-1 9m6-9 1 9M4 15h16M9 8a3 3 0 0 1 6 0m-3-6v1m-5 0 1 1m9-1-1 1M4 8h1m14 0h1',
  cost:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM9 8l3 4 3-4m-6 4h6m-6 3h6m-3-3v5',
  storage:'M4 6h14q2 0 2 2v8q0 2-2 2H4q-2 0-2-2V8q0-2 2-2Zm19 4v4M6 10v4m4-4v4m4-4v4',
  load:'M2 20h20M4 20V9l6-5v16M10 12l5-4v4l5-4v12m-6-4v1m3-1v1',
  line:'M5 21 11 3h2l6 18M4 8h16M2 13h20M4 8v2m16-2v2m-9 4 6 5m-4-5-6 5',
  diesel:'M2 18h20M4 18V8h16v10M7 8V5h3v3m5 0V4h3M7 11v4m3-4v4m4-2h3',
  ac:'M2 4h20v10H2zM6 11h12M7 17q-1 3-3 3m8-3v4m5-4q1 3 3 3',
  refresh:'M20 11a8 8 0 0 0-14-5L3 9m0-6v6h6M4 13a8 8 0 0 0 14 5l3-3m0 6v-6h-6',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  rules:'M4 6h3m4 0h9M4 12h9m4 0h3M4 18h3m4 0h9M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM17 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM11 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  expand:'M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5',
  warning:'M10.2 4.5a2 2 0 0 1 3.6 0l8 13.6a2 2 0 0 1-1.8 3H4a2 2 0 0 1-1.8-3ZM12 9v5m0 3v.1',
  search: 'M17 10.5a6.8 6.8 0 1 1-13.6 0 6.8 6.8 0 0 1 13.6 0ZM15.4 15.5l5.3 5.3',
  chevronDown: 'm6 9 6 6 6-6', chevronRight:'m9 6 6 6-6 6',
  plus:'M12 4v16M4 12h16', close:'m6 6 12 12M6 18 18 6',
  upload:'M4 20h16M12 15V3m-5 5 5-5 5 5',
  book:'M12 6Q9 3 3 4a1 1 0 0 0-1 1v13q6-1 10 2 4-3 10-2V5a1 1 0 0 0-1-1q-6-1-9 2v14',
  check:'m4 12 5 5L20 6', arrowRight:'M4 12h16m-7-7 7 7-7 7', up:'M12 20V4m-7 7 7-7 7 7',
  panel:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM9 4v16m7-11-3 3 3 3',
  work:'M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 15h7v6h-7z',
  chat:'M6 3.5h12a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H9l-5.5 3v-4.7a3 3 0 0 1-.5-1.6V6.5a3 3 0 0 1 3-3ZM7.5 9h9m-9 4h5.5',
  devices:'M5 3h14q2 0 2 2v3q0 2-2 2H5q-2 0-2-2V5q0-2 2-2Zm0 11h14q2 0 2 2v3q0 2-2 2H5q-2 0-2-2v-3q0-2 2-2ZM7 6.5h.01M7 17.5h.01M15 6.5h2m-2 11h2',
  ops:'M21 8a6.3 6.3 0 0 1-8 6l-6 6a2.5 2.5 0 0 1-3.5-3.5l6-6a6.3 6.3 0 0 1 7.4-8L13 6.4l4.4 4.4L21 7.2Z',
  bell:'M4.5 17h15c1 0 1-1 .5-1.5-1.4-1.6-1.5-3-1.5-5.4 0-3.6-2.2-6.3-6.5-6.3s-6.5 2.7-6.5 6.3c0 2.4-.1 3.8-1.5 5.4-.5.5-.5 1.5.5 1.5ZM10 20c.6 2 3.4 2 4 0M12 2v1.5',
  user:'M16.3 8a4.3 4.3 0 1 1-8.6 0 4.3 4.3 0 0 1 8.6 0ZM4.5 21v-1.5c0-5.7 15-5.7 15 0V21',
  orders:'M9 5H6a1 1 0 0 0-1 1v14q0 1 1 1h12q1 0 1-1V6q0-1-1-1h-3M9 3h6v4H9zM9 12h6m-6 4h4',
  folder:'M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 10h18',
  site:'M3 21h18M5 21V4l9-2v19m0-13 5 2v11M9 8h1m-1 4h1m-1 4h1',
  chart:'M3 4v16h18M7 14l4-5 4 3 5-7',activity:'M2 12h5l3-9 4 18 3-9h5',
  bolt:'m14 2-11 12h8l-1 8 11-12h-8Z',
  settings:'M9 5 10 2h4l1 3 2 1 3-.5 2 3.5-2 2v2l2 2-2 3.5-3-.5-2 1-1 3h-4l-1-3-2-1-3 .5L2 15l2-2v-2L2 9l2-3.5L7 6ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  link:'m10 14 4-4m-5 0-3 1-2 2a5 5 0 0 0 7 7l3-3 1-2m0-1 3-1 2-2a5 5 0 0 0-7-7l-3 3-1 2',
  filter:'M3 4h18l-7 9v6l-4 2v-8Z',
  mic:'M8.5 6a3.5 3.5 0 0 1 7 0v5a3.5 3.5 0 0 1-7 0ZM5 10v1a7 7 0 0 0 14 0v-1m-7 8v4',
  at:'M16 8v6c0 3.7 5.5 2.2 5.5-2a9.5 9.5 0 1 0-5 8.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  model:'m12 2 10 5-10 5L2 7Zm-10 10 10 5 10-5M2 17l10 5 10-5',
  clip:'m20 11-8.5 8.5a6 6 0 1 1-8.4-8.4l9-9a4 4 0 1 1 5.6 5.6l-9 9a2 2 0 0 1-2.8-2.8l8.3-8.3',
  bot:'M12 3v4M10 3h4M7 7h10a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-7a3 3 0 0 1 3-3ZM9 12v2m6-2v2M2 12v3m20-3v3',
  network:'M14.5 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM7 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM22 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM12 7.5v4.8m-7.5 3v-3h15v3',
  edit:'m4 16 12-12 4 4L8 20l-5 1Zm9-9 4 4', trash:'M4 6h16M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
  more:'M5 12h.1m6.9 0h.1m6.9 0h.1'
}
</script>

<script setup>
defineProps({name: String, size: {type: [Number, String], default: 18}})
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 24 24" fill="none" stroke="currentColor"
       :stroke-width="name === 'more' ? 3.5 : 1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path :d="paths[name]"/>
  </svg>
</template>
