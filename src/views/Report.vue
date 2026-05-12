<template>
  <div style="padding: 30px; max-width: 900px; margin: 0 auto;">
    
    <h2 style="margin-bottom: 20px;">🩺 病历 / 报告分析</h2>
    <p style="color: #666; margin-bottom: 30px;">
      上传体检报告、化验单或病历照片，AI 将自动分析可能的健康风险
    </p>

    <el-upload
      class="upload-area"
      drag
      :auto-upload="false"
      :on-change="handleElUploadChange"
      :limit="1"
      accept="image/*"
      style="margin-bottom: 30px;"
    >
      <div v-if="!imageUrl" class="upload-placeholder">
        <el-icon style="font-size: 40px; color: #67c23a;"><UploadFilled /></el-icon>
        <div style="margin-top: 10px; color: #606266;">
          将报告照片拖到这里，或<em style="color: #67c23a;">点击上传</em>
        </div>
      </div>
      
      <div v-else class="image-preview-wrapper">
        <img :src="imageUrl" class="preview-image" />
        <div class="re-upload-overlay" @click.stop="triggerReUpload">
          <el-icon style="font-size: 28px; color: #fff;"><UploadFilled /></el-icon>
          <span style="margin-top: 8px; color: #fff; font-size: 14px;">点击重新上传</span>
        </div>
      </div>
    </el-upload>

    <input 
      ref="reUploadInput"
      type="file"
      accept="image/*"
      style="display: none"
      @change="onReUploadChange"
    />

    <div style="text-align: center; margin-bottom: 30px;">
      <el-button 
        type="success" 
        :disabled="!imageUrl || loading" 
        @click="startAnalysis"
        size="large"
        :loading="loading"
        style="width: 200px;"
      >
        {{ loading ? '分析中…' : '开始分析' }}
      </el-button>
    </div>

    <el-card v-if="showResult" class="result-card" style="background: #f0fdf4; border-color: #67c23a;">
      <template #header>
        <span style="font-size: 20px; font-weight: bold; color: #67c23a;">🔬 AI 分析报告</span>
      </template>
      
      <div style="font-size: 16px; line-height: 2;">
        <p v-if="result.summary"><strong>📊 综合结论：</strong>{{ result.summary }}</p>
        <p v-if="result.abnormal"><strong>⚠️ 异常指标：</strong>{{ result.abnormal }}</p>
        <p v-if="result.possibleDisease"><strong>🦠 可能指向：</strong>{{ result.possibleDisease }}</p>
        <p v-if="result.suggestion"><strong>💡 建议：</strong>{{ result.suggestion }}</p>
        <p v-if="result.warning"><strong>🚨 紧急提醒：</strong>{{ result.warning }}</p>
        <p v-if="ocrText" style="margin-top: 10px; color: #999; font-size: 14px;">
          <strong>原始识别文字：</strong>{{ ocrText }}
        </p>
      </div>
      
      <div style="margin-top: 20px;">
        <el-button @click="speakResult" type="success" :icon="Microphone">语音播报</el-button>
      </div>
    </el-card>

    <el-empty v-if="showEmpty" description="请先上传报告照片并开始分析" />

    <p style="text-align: center; color: #999; margin-top: 40px; font-size: 13px;">
      ⚠️ 本分析结果仅供参考，不能替代专业医疗诊断，如有不适请及时就医。
    </p>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { API_BASE } from '../api'
import { ElMessage } from 'element-plus'
import { UploadFilled, Microphone } from '@element-plus/icons-vue'

const reUploadInput = ref(null)
const imageUrl = ref('')
const loading = ref(false)
const showResult = ref(false)
const showEmpty = ref(true)
const ocrText = ref('')

const result = ref({
  summary: '',
  abnormal: '',
  possibleDisease: '',
  suggestion: '',
  warning: ''
})

const processFile = (file) => {
  const reader = new FileReader()
  reader.onload = (e) => {
    imageUrl.value = e.target.result
    showResult.value = false
    showEmpty.value = false
  }
  reader.readAsDataURL(file)
}

const handleElUploadChange = (uploadFile) => {
  if (uploadFile.raw) processFile(uploadFile.raw)
}

const triggerReUpload = () => {
  if (reUploadInput.value) {
    reUploadInput.value.value = ''
    reUploadInput.value.click()
  } else {
    ElMessage.warning('无法触发文件选择，请刷新后重试')
  }
}

const onReUploadChange = (event) => {
  const file = event.target.files[0]
  if (file) processFile(file)
}

const startAnalysis = async () => {
  if (!imageUrl.value || loading.value) return

  loading.value = true
  showResult.value = true
  showEmpty.value = false

  result.value = {
    summary: '分析中…',
    abnormal: '',
    possibleDisease: '',
    suggestion: '',
    warning: ''
  }

  const blob = await fetch(imageUrl.value).then(r => r.blob())
  const formData = new FormData()
  formData.append('file', blob, 'report.jpg')

  try {
    const ocrResp = await fetch('http://localhost:3000/api/report-ocr', {
      method: 'POST',
      body: formData
    })
    const ocrData = await ocrResp.json()

    if (!ocrData.success || !ocrData.text) {
      result.value.summary = '未能识别到报告内容，请尝试更清晰的照片'
      return
    }

    ocrText.value = ocrData.text

    const aiResp = await fetch(`http://localhost:3000/api/report-analysis?text=${encodeURIComponent(ocrData.text)}`)
    const reader = aiResp.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        if (line.startsWith('data:')) {
          const jsonStr = line.substring(5).trim()
          try {
            const data = JSON.parse(jsonStr)
            if (data.done) {
              result.value = { ...data }
            }
          } catch (_) {}
        }
      }
    }
  } catch (e) {
    console.error(e)
    ElMessage.error('分析失败，请检查后端是否启动')
  } finally {
    loading.value = false
  }
}

const speakResult = () => {
  const parts = [
    result.value.summary,
    result.value.abnormal,
    result.value.possibleDisease,
    result.value.suggestion,
    result.value.warning
  ].filter(p => p).join('。')
  const utter = new SpeechSynthesisUtterance(parts)
  utter.lang = 'zh-CN'
  speechSynthesis.speak(utter)
}
</script>

<style scoped>
.upload-area { width: 100%; }
.upload-placeholder { padding: 40px 0; }
.image-preview-wrapper {
  position: relative;
  display: inline-block;
  max-width: 100%;
  cursor: pointer;
}
.preview-image {
  max-width: 100%;
  max-height: 250px;
  border-radius: 8px;
  display: block;
}
.re-upload-overlay {
  position: absolute;
  top: 0; left: 0;
  width: 100%; height: 100%;
  background: rgba(0,0,0,0.5);
  display: flex; flex-direction: column;
  align-items: center; justify-content: center;
  border-radius: 8px;
  opacity: 0;
  transition: opacity 0.3s;
}
.image-preview-wrapper:hover .re-upload-overlay { opacity: 1; }
.result-card { margin-top: 20px; }
</style>