<template>
  <div style="padding: 30px; max-width: 900px; margin: 0 auto;">
    <h2 style="margin-bottom: 10px;">🍲 食物搭配查询</h2>
    <p style="color: #666; margin-bottom: 30px;">
      输入两种食物，AI 会判断它们能否一起食用或烹饪，并给出科学建议。
    </p>

    <el-card style="margin-bottom: 30px;">
      <el-form :inline="true" style="display: flex; flex-wrap: wrap; gap: 10px;">
        <el-form-item label="食物 A">
          <el-input v-model="foodA" placeholder="例如：螃蟹" style="width: 180px;" clearable />
        </el-form-item>
        <el-form-item label="食物 B">
          <el-input v-model="foodB" placeholder="例如：柿子" style="width: 180px;" clearable />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" :disabled="!foodA || !foodB" @click="check">
            {{ loading ? '查询中…' : '能一起吃吗？' }}
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 查询结果 -->
    <el-card v-if="showResult" class="result-card" style="background: #fefce8; border-color: #e6a23c;">
      <template #header>
        <span style="font-size: 20px; font-weight: bold; color: #e6a23c;">{{ foodA }} + {{ foodB }} 的搭配分析</span>
      </template>
      <div style="font-size: 16px; line-height: 2;">
        <p v-if="result.answer"><strong>📌 结论：</strong>{{ result.answer }}</p>
        <p v-if="result.reason"><strong>📖 原因：</strong>{{ result.reason }}</p>
        <p v-if="result.suggestion"><strong>💡 建议：</strong>{{ result.suggestion }}</p>
      </div>
      <div style="margin-top: 20px;">
        <el-button @click="speakResult" type="warning" :icon="Microphone">语音播报</el-button>
      </div>
    </el-card>

    <el-empty v-if="showEmpty" description="请输入两种食物名称开始查询" />
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { API_BASE } from '../api'
import { ElMessage } from 'element-plus'
import { Microphone } from '@element-plus/icons-vue'

const foodA = ref('')
const foodB = ref('')
const loading = ref(false)
const showResult = ref(false)
const showEmpty = ref(true)

const result = ref({
  answer: '',
  reason: '',
  suggestion: ''
})

const check = async () => {
  if (!foodA.value || !foodB.value || loading.value) return

  loading.value = true
  showEmpty.value = false
  showResult.value = true
  result.value = { answer: '查询中…', reason: '', suggestion: '' }

  try {
    const params = new URLSearchParams({ a: foodA.value, b: foodB.value })
    const resp = await fetch(`http://localhost:3000/api/food-compatibility?${params}`)
    const data = await resp.json()
    if (data.success) {
      result.value = {
        answer: data.answer || '',
        reason: data.reason || '',
        suggestion: data.suggestion || ''
      }
    } else {
      result.value.answer = '查询失败，请稍后重试'
    }
  } catch (e) {
    console.error(e)
    ElMessage.error('与后端通信失败')
  } finally {
    loading.value = false
  }
}

const speakResult = () => {
  const text = `结论：${result.value.answer}。原因：${result.value.reason}。建议：${result.value.suggestion}`
  speechSynthesis.speak(new SpeechSynthesisUtterance(text))
}
</script>

<style scoped>
.result-card { margin-top: 20px; }
</style>