<script setup>
import {ref} from 'vue'
import Icon from './Icon.vue'

defineOptions({inheritAttrs:false})
defineProps({clearLabel:{type:String,default:'清空搜索'}})
const query = defineModel({type:String,required:true})
const input = ref(null)
function focus() { input.value?.focus() }
function clear() {
  query.value = ''
  focus()
}
defineExpose({focus})
</script>

<template>
  <label class="panel-search">
    <Icon name="search" :size="15"/>
    <input ref="input" v-bind="$attrs" v-model="query" @keydown.esc="query=''">
    <button v-if="query" :aria-label="clearLabel" @click.prevent="clear"><Icon name="close" :size="14"/></button>
  </label>
</template>

<style scoped>
.panel-search {
  display:flex; align-items:center; gap:6px; width:100%; min-height:34px; padding:0 9px;
  border-radius:8px; border:1px solid var(--line); color:var(--muted); background:white; font-size:13px
}
.panel-search:focus-within {border-color:var(--accent)}
.panel-search input {flex:1; width:0; outline:none; color:var(--ink)}
.panel-search input::placeholder {color:#808ba0}
button {display:grid; place-items:center; border-radius:5px; width:20px; height:20px}
button:hover {color:var(--accent); background:var(--wash)}
</style>
