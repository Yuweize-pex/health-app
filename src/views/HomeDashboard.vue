<template>
  <div style="max-width: 1100px; margin: 0 auto;">
    <!-- 欢迎区 -->
    <div style="text-align: center; margin-bottom: 35px;">
      <h1 style="font-size: 30px; font-weight: 700; color: #1a3a5c; margin-bottom: 10px;">
        👋 欢迎回来，家庭健康管家
      </h1>
      <p style="color: #909399; font-size: 15px;">一站式守护家人健康，AI智能分析时刻待命</p>
    </div>

    <!-- 数据概览卡片 -->
    <el-row :gutter="20" style="margin-bottom: 35px;">
      <el-col :span="6">
        <div class="stat-card" style="background: linear-gradient(135deg, #e0f2fe 0%, #bae6fd 100%);">
          <div class="stat-icon">💊</div>
          <div class="stat-num">{{ drugCacheSize }}</div>
          <div class="stat-label">识药缓存数</div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card" style="background: linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%);">
          <div class="stat-icon">🩺</div>
          <div class="stat-num">{{ reportCount }}</div>
          <div class="stat-label">报告分析次数</div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card" style="background: linear-gradient(135deg, #fee2e2 0%, #fecaca 100%);">
          <div class="stat-icon">🥗</div>
          <div class="stat-num">{{ foodQueryCount }}</div>
          <div class="stat-label">饮食查询次数</div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card" style="background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%);">
          <div class="stat-icon">🏥</div>
          <div class="stat-num">{{ symptomCheckCount }}</div>
          <div class="stat-label">症状自查次数</div>
        </div>
      </el-col>
    </el-row>

    <!-- 快速入口 -->
    <h3 style="font-size: 18px; font-weight: 600; color: #303133; margin-bottom: 20px;">⚡ 快速功能入口</h3>
    <el-row :gutter="20">
      <el-col :span="6">
        <div class="func-card">
          <div class="func-icon" style="background: #e0f2fe;">💊</div>
          <div class="func-title">拍照识药</div>
          <div class="func-desc">上传药盒，AI识别药品详情</div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="func-card">
          <div class="func-icon" style="background: #dcfce7;">🩺</div>
          <div class="func-title">病历分析</div>
          <div class="func-desc">拍下化验单，AI智能解读</div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="func-card">
          <div class="func-icon" style="background: #fee2e2;">🥗</div>
          <div class="func-title">饮食禁忌</div>
          <div class="func-desc">查疾病忌口，食物安全查询</div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="func-card">
          <div class="func-icon" style="background: #fef3c7;">🏥</div>
          <div class="func-title">症状自查</div>
          <div class="func-desc">输入症状，AI初步分析病因</div>
        </div>
      </el-col>
    </el-row>

    <!-- 健康小贴士 -->
    <el-card style="margin-top: 30px; background: #f8fafc; border: 1px solid #e2e8f0;">
      <template #header>
        <span style="font-weight: 600; font-size: 16px;">📌 健康小贴士</span>
      </template>
      <el-row :gutter="20">
        <el-col :span="8">
          <p style="color: #475569;">• 每天保持7-8小时睡眠，增强免疫力。</p>
        </el-col>
        <el-col :span="8">
          <p style="color: #475569;">• 高血压患者减少钠盐，多吃蔬果。</p>
        </el-col>
        <el-col :span="8">
          <p style="color: #475569;">• 本系统分析结果仅供参考，不能替代医生诊断。</p>
        </el-col>
      </el-row>
    </el-card>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'

const foodQueryCount = ref(0)
const symptomCheckCount = ref(0)
const drugCacheSize = ref(0)
const reportCount = ref(0)

onMounted(() => {
  try {
    const foodHistory = localStorage.getItem('food_query_history')
    if (foodHistory) foodQueryCount.value = JSON.parse(foodHistory).length
  } catch (_) {}
  try {
    const symptomHistory = localStorage.getItem('symptom_check_history')
    if (symptomHistory) symptomCheckCount.value = JSON.parse(symptomHistory).length
  } catch (_) {}
})
</script>

<style scoped>
.stat-card {
  border-radius: 16px;
  padding: 22px 15px;
  text-align: center;
  transition: transform 0.2s;
}
.stat-card:hover {
  transform: translateY(-4px);
}
.stat-icon {
  font-size: 34px;
  margin-bottom: 6px;
}
.stat-num {
  font-size: 32px;
  font-weight: 700;
  color: #1e293b;
}
.stat-label {
  font-size: 13px;
  color: #64748b;
  margin-top: 4px;
}
.func-card {
  background: #fff;
  border-radius: 16px;
  padding: 24px 15px;
  text-align: center;
  transition: all 0.3s;
  border: 1px solid #f1f5f9;
}
.func-card:hover {
  transform: translateY(-6px);
  box-shadow: 0 12px 30px rgba(0,0,0,0.08);
  border-color: #bfdbfe;
}
.func-icon {
  width: 60px;
  height: 60px;
  border-radius: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 30px;
  margin: 0 auto 12px;
}
.func-title {
  font-size: 16px;
  font-weight: 600;
  color: #1e293b;
  margin-bottom: 6px;
}
.func-desc {
  font-size: 13px;
  color: #94a3b8;
}
</style>