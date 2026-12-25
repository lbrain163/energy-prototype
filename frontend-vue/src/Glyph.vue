<script setup>
defineProps({name:String})
</script>
<template>
  <svg class="wb-glyph" aria-hidden="true"><use :href="'../shared/work-icons.svg#'+name"/></svg>
</template>
