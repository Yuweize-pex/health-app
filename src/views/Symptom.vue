<template>
  <div style="padding: 30px; max-width: 900px; margin: 0 auto;">
    
    <h2 style="margin-bottom: 10px;">🏥 症状自查</h2>
    <p style="color: #666; margin-bottom: 30px;">
      描述你的身体不适，AI 会帮你分析可能是什么问题，并给出建议。本结果仅供参考，不能替代医生诊断。
    </p>

    <el-card style="margin-bottom: 30px;">
      <div style="display: flex; gap: 10px; flex-wrap: wrap;">
        <el-input
          v-model="symptomText"
          type="textarea"
          :rows="3"
          placeholder="例如：我从昨天开始嗓子疼、流鼻涕、体温37.8度，全身没力气……"
          style="flex: 1; min-width: 300px;"
          clearable
        />
        <el-button
          type="primary"
          @click="startCheck"
          :loading="loading"
          :disabled="!symptomText.trim()"
          style="height: fit-content; align-self: flex-end;"
        >
          {{ loading ? '分析中…' : '开始自查' }}
        </el-button>
      </div>
    </el-card>

    <el-card v-if="historyList.length > 0" style="margin-bottom: 30px;">
      <template #header>
        <span style="font-weight: bold;">📋 自查历史</span>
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
          style="cursor: pointer; max-width: 250px;"
        >
          {{ item.shortText }}
        </el-tag>
      </div>
    </el-card>

    <el-card v-if="showResult" class="result-card" style="background: #f0fdf4; border-color: #67c23a;">
      <template #header>
        <span style="font-size: 20px; font-weight: bold; color: #67c23a;">🔍 分析结果</span>
      </template>
      
      <div style="font-size: 16px; line-height: 2;">
        <p v-if="result.possibleDiseases"><strong>🦠 可能的疾病：</strong>{{ result.possibleDiseases }}</p>
        <p v-if="result.analysis"><strong>📖 分析：</strong>{{ result.analysis }}</p>
        <p v-if="result.suggestion"><strong>💡 建议：</strong>{{ result.suggestion }}</p>
        <p v-if="result.warning"><strong>🚨 紧急警告：</strong>{{ result.warning }}</p>
        <p v-if="result.recommendFood"><strong>🥗 适合吃的食物：</strong>{{ result.recommendFood }}</p>
        <p v-if="result.forbiddenFood"><strong>🚫 不适合吃的食物：</strong>{{ result.forbiddenFood }}</p>
        <p v-if="result.recommendMedicine"><strong>💊 推荐药物：</strong>{{ result.recommendMedicine }}</p>
        <p v-if="result.reliefMethod"><strong>🩹 缓解方法：</strong>{{ result.reliefMethod }}</p>
      </div>
      
      <div style="margin-top: 20px;">
        <el-button @click="speakResult" type="success" :icon="Microphone">语音播报</el-button>
      </div>
    </el-card>

    <el-empty v-if="showEmpty" description="请描述症状开始自查，或点击历史记录查看" />
    
    <p style="text-align: center; color: #999; margin-top: 40px; font-size: 13px;">
      ⚠️ 本功能仅为智能辅助，不能代替专业医师诊断。如有严重不适，请立即就医。
    </p>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { API_BASE } from '../api'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Microphone } from '@element-plus/icons-vue'

const symptomText = ref('')
const loading = ref(false)
const showResult = ref(false)
const showEmpty = ref(true)

const result = ref({
  possibleDiseases: '',
  analysis: '',
  suggestion: '',
  warning: '',
  recommendFood: '',
  forbiddenFood: '',
  recommendMedicine: '',
  reliefMethod: ''
})

const STORAGE_KEY = 'symptom_check_history'
const historyList = ref([])
const currentHistoryIndex = ref(-1)

const loadHistoryFromStorage = () => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored) historyList.value = JSON.parse(stored)
  } catch (e) {
    historyList.value = []
  }
}

const saveHistoryToStorage = (record) => {
  record.shortText = (record.symptom || '').substring(0, 30)
  const existingIndex = historyList.value.findIndex(item => item.symptom === record.symptom)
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
  symptomText.value = item.symptom
  result.value = {
    possibleDiseases: item.possibleDiseases || '',
    analysis: item.analysis || '',
    suggestion: item.suggestion || '',
    warning: item.warning || '',
    recommendFood: item.recommendFood || '',
    forbiddenFood: item.forbiddenFood || '',
    recommendMedicine: item.recommendMedicine || '',
    reliefMethod: item.reliefMethod || ''
  }
  currentHistoryIndex.value = index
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
  ElMessageBox.confirm('确定要清空所有自查历史吗？', '提示', {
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

const startCheck = async () => {
  if (!symptomText.value.trim() || loading.value) return

  loading.value = true
  showEmpty.value = false
  showResult.value = true
  currentHistoryIndex.value = -1

  result.value = {
    possibleDiseases: '正在分析，请稍候…',
    analysis: '',
    suggestion: '',
    warning: '',
    recommendFood: '',
    forbiddenFood: '',
    recommendMedicine: '',
    reliefMethod: ''
  }

  try {
    const params = new URLSearchParams({ symptom: symptomText.value.trim() })
    const resp = await fetch(`http://localhost:3000/api/symptom-check?${params.toString()}`)
    const data = await resp.json()

    if (data.success) {
      const newResult = {
        possibleDiseases: data.possibleDiseases || '',
        analysis: data.analysis || '',
        suggestion: data.suggestion || '',
        warning: data.warning || '',
        recommendFood: data.recommendFood || '',
        forbiddenFood: data.forbiddenFood || '',
        recommendMedicine: data.recommendMedicine || '',
        reliefMethod: data.reliefMethod || ''
      }
      result.value = newResult

      saveHistoryToStorage({
        symptom: symptomText.value.trim(),
        ...newResult
      })
    } else {
      result.value.possibleDiseases = '分析失败，请稍后重试'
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
    result.value.possibleDiseases ? '可能的疾病：' + result.value.possibleDiseases : '',
    result.value.analysis,
    result.value.suggestion,
    result.value.warning,
    result.value.recommendFood ? '适合吃的食物：' + result.value.recommendFood : '',
    result.value.forbiddenFood ? '不适合吃的食物：' + result.value.forbiddenFood : '',
    result.value.recommendMedicine ? '推荐药物：' + result.value.recommendMedicine : '',
    result.value.reliefMethod ? '缓解方法：' + result.value.reliefMethod : ''
  ].filter(p => p).join('。')
  const utter = new SpeechSynthesisUtterance(parts)
  utter.lang = 'zh-CN'
  speechSynthesis.speak(utter)
}
</script>

<style scoped>
.result-card { margin-top: 20px; }
</style>