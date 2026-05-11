<template>
  <div class="home-container">
    <el-tabs v-model="activeTab" type="border-card" class="main-tabs">
      <el-tab-pane label="📊 首页看板" name="dashboard">
        <HomeDashboard />
      </el-tab-pane>

      <el-tab-pane label="💊 拍照识药" name="medicine">
        <MedicinePage />
      </el-tab-pane>

      <el-tab-pane label="🩺 病历分析" name="report">
        <ReportPage />
      </el-tab-pane>

      <el-tab-pane label="🥗 饮食禁忌" name="food">
        <FoodPage />
      </el-tab-pane>

      <el-tab-pane label="🏥 症状自查" name="symptom">
        <SymptomPage />
      </el-tab-pane>

      <el-tab-pane label="🍲 食物搭配" name="foodCompat">
        <FoodCompatPage />
      </el-tab-pane>

      <el-tab-pane label="🌿 中药助手" name="herb">
        <HerbPage />
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import HomeDashboard from './HomeDashboard.vue'   // 修正路径
import MedicinePage from './Medicine.vue'         // 修正路径
import ReportPage from './Report.vue'
import FoodPage from './Food.vue'
import SymptomPage from './Symptom.vue'
import FoodCompatPage from './FoodCompat.vue'
import HerbPage from './Herb.vue'

const activeTab = ref('dashboard')
</script>

<style scoped>
.home-container {
  width: 100%;
}
.main-tabs {
  background: white;
  border-radius: 14px;
  box-shadow: 0 2px 12px rgba(0,0,0,0.04);
}
.main-tabs :deep(.el-tabs__content) {
  padding: 20px;
}
.main-tabs :deep(.el-tabs__nav) {
  margin-left: 20px;
}
</style>