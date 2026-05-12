<template>
  <div style="padding: 30px; max-width: 900px; margin: 0 auto;">
    
    <h2 style="margin-bottom: 10px;">🥗 饮食禁忌查询</h2>
    <p style="color: #666; margin-bottom: 30px;">
      输入疾病名称，查询不能吃的食物和水果，或直接问“某种食物能不能吃”
    </p>

    <!-- 查询表单 -->
    <el-card style="margin-bottom: 30px;">
      <el-form :inline="true" style="display: flex; flex-wrap: wrap; gap: 10px;">
        <el-form-item label="疾病名称">
          <el-input
            v-model="disease"
            placeholder="例如：高血压、糖尿病、痛风"
            style="width: 220px;"
            clearable
          />
        </el-form-item>
        <el-form-item label="食物名称（可选）">
          <el-input
            v-model="food"
            placeholder="例如：西瓜、海鲜、豆腐"
            style="width: 220px;"
            clearable
          />
        </el-form-item>
        <el-form-item>
          <el-button
            type="primary"
            @click="startQuery"
            :loading="loading"
            :disabled="!disease"
          >
            {{ loading ? '查询中…' : '开始查询' }}
          </el-button>
        </el-form-item>
      </el-form>
      <p style="color: #999; font-size: 13px; margin-top: 10px;">
        💡 提示：只填疾病名，AI 会列出禁忌食物和推荐食物；填上食物名，AI 会判断该食物能不能吃。
      </p>
    </el-card>

    <!-- 历史记录 -->
    <el-card v-if="historyList.length > 0" style="margin-bottom: 30px;">
      <template #header>
        <span style="font-weight: bold;">📋 查询历史</span>
        <el-button style="float: right;" size="small" @click="clearHistory">清空历史</el-button>
      </template>
      <div style="display: flex; flex-wrap: wrap; gap: 8px;">
        <el-tag
          v-for="(item, index) in historyList"
          :key="index"
          closable
          :type="index === currentHistoryIndex ? 'warning' : 'info'"
          @click="loadHistory(index)"
          @close="removeHistory(index)"
          style="cursor: pointer;"
        >
          {{ item.disease }}
        </el-tag>
      </div>
    </el-card>

    <!-- 查询结果卡片 -->
    <el-card v-if="showResult" class="result-card" style="background: #fefce8; border-color: #e6a23c;">
      <template #header>
        <span style="font-size: 20px; font-weight: bold; color: #e6a23c;">
          🍽️ 饮食建议 {{ currentHistoryDisease ? '（' + currentHistoryDisease + '）' : '' }}
        </span>
      </template>
      
      <div style="font-size: 16px; line-height: 2;">
        <p v-if="result.answer"><strong>📌 结论：</strong>{{ result.answer }}</p>
        <p v-if="result.reason"><strong>📖 原因：</strong>{{ result.reason }}</p>
        <p v-if="result.suggestion"><strong>💡 建议：</strong>{{ result.suggestion }}</p>
        <p v-if="result.forbiddenFoods"><strong>🚫 禁忌食物：</strong>{{ result.forbiddenFoods }}</p>
        <p v-if="result.recommendedFoods"><strong>✅ 推荐食物：</strong>{{ result.recommendedFoods }}</p>
      </div>
      
      <div style="margin-top: 20px;">
        <el-button @click="speakResult" type="warning" :icon="Microphone">语音播报</el-button>
      </div>
    </el-card>

    <el-empty v-if="showEmpty" description="请输入疾病名称开始查询，或点击历史记录快速查看" />
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { API_BASE } from '../api'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Microphone } from '@element-plus/icons-vue'

const disease = ref('')
const food = ref('')
const loading = ref(false)
const showResult = ref(false)
const showEmpty = ref(true)

const result = ref({
  answer: '',
  reason: '',
  suggestion: '',
  forbiddenFoods: '',
  recommendedFoods: ''
})

// ==================== 历史记录 ====================
const STORAGE_KEY = 'food_query_history'
const historyList = ref([])
const currentHistoryIndex = ref(-1)
const currentHistoryDisease = ref('')

const loadHistoryFromStorage = () => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored) {
      historyList.value = JSON.parse(stored)
    }
  } catch (e) {
    console.error('读取历史记录失败', e)
    historyList.value = []
  }
}

const saveHistoryToStorage = (record) => {
  const existingIndex = historyList.value.findIndex(item => item.disease === record.disease && item.food === record.food)
  if (existingIndex !== -1) {
    historyList.value.splice(existingIndex, 1, record)
  } else {
    historyList.value.unshift(record)
  }
  if (historyList.value.length > 20) {
    historyList.value = historyList.value.slice(0, 20)
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(historyList.value))
}

const loadHistory = (index) => {
  const item = historyList.value[index]
  if (!item) return
  disease.value = item.disease
  food.value = item.food || ''
  result.value = {
    answer: item.answer || '',
    reason: item.reason || '',
    suggestion: item.suggestion || '',
    forbiddenFoods: item.forbiddenFoods || '',
    recommendedFoods: item.recommendedFoods || ''
  }
  currentHistoryIndex.value = index
  currentHistoryDisease.value = item.disease
  showResult.value = true
  showEmpty.value = false
}

const removeHistory = (index) => {
  historyList.value.splice(index, 1)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(historyList.value))
  if (index === currentHistoryIndex.value) {
    currentHistoryIndex.value = -1
    showResult.value = false
    showEmpty.value = true
  }
}

const clearHistory = () => {
  ElMessageBox.confirm('确定要清空所有查询历史吗？', '提示', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning'
  }).then(() => {
    historyList.value = []
    localStorage.removeItem(STORAGE_KEY)
    currentHistoryIndex.value = -1
    showResult.value = false
    showEmpty.value = true
    ElMessage.success('历史记录已清空')
  }).catch(() => {})
}

onMounted(() => {
  loadHistoryFromStorage()
})

// ==================== 查询 ====================
const startQuery = async () => {
  if (!disease.value || loading.value) return

  loading.value = true
  showEmpty.value = false
  showResult.value = true
  currentHistoryIndex.value = -1

  result.value = {
    answer: '查询中，请稍候…',
    reason: '',
    suggestion: '',
    forbiddenFoods: '',
    recommendedFoods: ''
  }

  try {
    const params = new URLSearchParams({ disease: disease.value })
    if (food.value.trim()) params.append('food', food.value.trim())

    const resp = await fetch(`http://localhost:3000/api/food-query?${params.toString()}`)
    const data = await resp.json()

    if (data.success) {
      const newResult = {
        answer: data.answer || '',
        reason: data.reason || '',
        suggestion: data.suggestion || '',
        forbiddenFoods: data.forbiddenFoods || '',
        recommendedFoods: data.recommendedFoods || ''
      }
      result.value = newResult

      saveHistoryToStorage({
        disease: disease.value,
        food: food.value.trim(),
        ...newResult
      })
    } else {
      result.value.answer = '查询失败，请稍后重试'
    }
  } catch (e) {
    console.error(e)
    ElMessage.error('与后端通信失败，请确认后端已启动')
  } finally {
    loading.value = false
  }
}

const speakResult = () => {
  const parts = [
    result.value.answer,
    result.value.reason,
    result.value.suggestion,
    result.value.forbiddenFoods ? '禁忌食物：' + result.value.forbiddenFoods : '',
    result.value.recommendedFoods ? '推荐食物：' + result.value.recommendedFoods : ''
  ].filter(p => p).join('。')
  const utter = new SpeechSynthesisUtterance(parts)
  utter.lang = 'zh-CN'
  speechSynthesis.speak(utter)
}
</script>

<style scoped>
.result-card {
  margin-top: 20px;
}
</style>