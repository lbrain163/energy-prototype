import {createApp, h} from 'vue'
import {createPinia} from 'pinia'
import {createRouter, createWebHashHistory, RouterView} from 'vue-router'
import Workspace from './Workspace.vue'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {path: '/', redirect: '/login'},
    {path: '/ai-desk', component: () => import('./desk/Desk.vue')},
    {path: '/ontology', component: () => import('./ontology/Ontology.vue')},
    {path: '/:id', component: Workspace},
    {path: '/:invalid(.*)*', redirect: '/p1'}
  ]
})
createApp({render: () => h(RouterView)}).use(createPinia()).use(router).mount('#app')
