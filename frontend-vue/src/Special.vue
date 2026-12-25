<script setup>
const sharedModule = new URL('../shared/common.js', document.baseURI).href
import {onMounted, onBeforeUnmount, ref} from 'vue'
import {useWorkbench} from './store'
const props = defineProps({id:String,navigate:Function})
const store = useWorkbench()
const host = ref(null), error = ref('')
let cleanup
onMounted(async () => {
  try {
    const {mountSpecial} = await import(/* @vite-ignore */ sharedModule)
    if (host.value) cleanup = mountSpecial(host.value, {id:props.id, navigate:props.navigate, catalog:store.catalog})
  } catch (e) { error.value = e.message }
})
onBeforeUnmount(() => { if (typeof cleanup === 'function') cleanup() })
</script>

<template>
  <div v-if="error" role="alert">{{error}}</div>
  <div v-else ref="host" :class="id==='p1' ? 'wb-home' : 'wb-full'"></div>
</template>
