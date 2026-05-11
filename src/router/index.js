import { createRouter, createWebHistory } from 'vue-router'

const routes = [
  {
    path: '/',
    name: 'home',
    component: () => import('../views/Home.vue')
  },
  {
    path: '/medicine',
    name: 'medicine',
    component: () => import('../views/Medicine.vue')
  },
  {
    path: '/report',
    name: 'report',
    component: () => import('../views/Report.vue')
  },
  {
    path: '/food',
    name: 'food',
    component: () => import('../views/Food.vue')
  },
  {
    path: '/symptom',
    name: 'symptom',
    component: () => import('../views/Symptom.vue')
  },
  {
    path: '/food-compat',
    name: 'food-compat',
    component: () => import('../views/FoodCompat.vue')
  },
  {
    path: '/herb',
    name: 'herb',
    component: () => import('../views/Herb.vue')
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

export default router