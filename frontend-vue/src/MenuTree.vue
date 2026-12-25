<script setup>
import {useWorkbench} from './store'
defineProps({items:Array,level:{type:Number,default:0}})
const emit = defineEmits(['go'])
const store = useWorkbench()
</script>

<template>
  <template v-for="item in items" :key="item.id">
    <button class="wb-entry" :class="{active: store.active===item.id, open: store.open.includes(item.id), leaf:!item.children?.length}"
            :data-id="item.id" :title="item.title" :style="{'--level':level}"
            :aria-expanded="item.children?.length ? store.open.includes(item.id) : undefined"
            @click="item.children?.length ? store.toggle(item.id) : emit('go',item.id)">
      <svg v-if="item.icon" aria-hidden="true"><use :href="'../shared/icons.svg#'+item.icon"/></svg>
      <span>{{ item.title }}</span>
      <i v-if="item.children?.length"></i>
    </button>
    <div v-if="!store.mini && store.open.includes(item.id)" class="wb-group">
      <MenuTree :items="item.children" :level="level+1" @go="emit('go',$event)"/>
    </div>
  </template>
</template>
