<template>
  <div class="app-wrapper">
    <!-- 顶部通栏 -->
    <header class="app-header">
      <span class="app-logo">🏥 医路相伴 · 家庭健康管家</span>
      <span class="app-subtitle">AI智能健康助手 ，一站式守护家人</span>
    </header>

    <!-- 主内容区 -->
    <main class="app-main">
      <HomePage />
    </main>
  </div>
</template>

<script setup>
import HomePage from './views/Home.vue'
</script>

<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');

* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family: 'Inter', 'PingFang SC', 'Microsoft YaHei', sans-serif;
  background: #f5f7fa;
  color: #333;
}

.app-wrapper {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.app-header {
  background: linear-gradient(135deg, #1a3a5c 0%, #2a5a8c 100%);
  color: white;
  padding: 0 30px;
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
}

.app-logo {
  font-size: 20px;
  font-weight: 700;
  letter-spacing: 1px;
}

.app-subtitle {
  font-size: 14px;
  opacity: 0.85;
}

.app-main {
  flex: 1;
  padding: 20px;
  max-width: 1400px;
  width: 100%;
  margin: 0 auto;
}

/* 全局 Element Plus 微调 */
.el-card {
  border-radius: 14px !important;
  box-shadow: 0 2px 12px rgba(0,0,0,0.04) !important;
}
</style>