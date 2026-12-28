<script setup>
import Icon from './Icon.vue'
defineProps({ icon:{type:String,default:'bot'} })
</script>

<template>
  <span class="avatar" :data-icon="icon"><Icon :name="icon" :size="23"/></span>
</template>

<style scoped>
.avatar { --color:var(--accent); width:42px; height:42px; flex:none; border-radius:12px; display:inline-grid; place-items:center; color:var(--color); background:color-mix(in srgb,var(--color) 10%,white) }
[data-icon=activity],[data-icon=plug] { --color:#058c80 }
[data-icon=orders],[data-icon=solar] { --color:#c57016 }
[data-icon=book],[data-icon=storage] { --color:#3075da }
</style>
