<template>
  <div style="padding: 30px; max-width: 900px; margin: 0 auto;">
    
    <h2 style="margin-bottom: 20px;">📸 拍照识别药物</h2>
    <p style="color: #666; margin-bottom: 30px;">
      通过摄像头拍照或上传药盒照片，AI 将自动识别药品并给出详细说明
    </p>

    <!-- ========== 双入口按钮区 ========== -->
    <div style="display: flex; gap: 20px; margin-bottom: 30px;">
      <!-- 拍照按钮 -->
      <div style="flex: 1; text-align: center;">
        <el-card shadow="hover" class="upload-card">
          <div @click="triggerCamera" style="cursor: pointer; padding: 20px;">
            <div style="font-size: 48px;">📷</div>
            <h3 style="margin: 10px 0;">拍照识别</h3>
            <p style="color: #909399;">调用摄像头拍照</p>
          </div>
        </el-card>
        <input
          ref="cameraInput"
          type="file"
          accept="image/*"
          capture="environment"
          style="display: none"
          @change="onCameraChange"
        />
      </div>

      <!-- 上传按钮 -->
      <div style="flex: 1; text-align: center;">
        <el-card shadow="hover" class="upload-card">
          <div @click="triggerUpload" style="cursor: pointer; padding: 20px;">
            <div style="font-size: 48px;">📁</div>
            <h3 style="margin: 10px 0;">上传图片</h3>
            <p style="color: #909399;">从手机或电脑选图</p>
          </div>
        </el-card>
        <input
          ref="uploadInput"
          type="file"
          accept="image/*"
          style="display: none"
          @change="onUploadChange"
        />
      </div>
    </div>

    <!-- ========== 图片预览区 ========== -->
    <div v-if="imageUrl" style="text-align: center; margin-bottom: 30px;">
      <div class="image-preview-wrapper">
        <img :src="imageUrl" class="preview-image" />
        <div class="re-upload-overlay" @click="triggerReUpload">
          <el-icon style="font-size: 28px; color: #fff;"><UploadFilled /></el-icon>
          <span style="margin-top: 8px; color: #fff; font-size: 14px;">点击重新拍照或上传</span>
        </div>
      </div>
    </div>

    <!-- 重新上传用的隐藏 input -->
    <input
      ref="reUploadInput"
      type="file"
      accept="image/*"
      style="display: none"
      @change="onReUploadChange"
    />

    <!-- ========== 开始识别按钮 ========== -->
    <div style="text-align: center; margin-bottom: 30px;">
      <el-button 
        type="primary" 
        :disabled="!imageUrl || loading" 
        @click="startRecognition"
        size="large"
        :loading="loading"
        style="width: 200px;"
      >
        {{ loading ? '识别中…' : '开始识别' }}
      </el-button>
    </div>

    <!-- ========== 候选药名选择区 ========== -->
    <el-card v-if="suggestions.length > 0" style="margin-bottom: 20px; background: #fff7e6; border-color: #e6a23c;">
      <p style="font-weight: bold; color: #e6a23c;">⚠️ 系统无法确定唯一药名，请确认药品名称：</p>
      <el-button 
        v-for="name in suggestions" 
        :key="name" 
        @click="selectDrug(name)"
        style="margin: 5px;"
        type="warning"
      >
        {{ name }}
      </el-button>
      <el-button @click="showManualInput = true" style="margin: 5px;">都不是，手动输入</el-button>
    </el-card>

    <!-- 手动输入框 -->
    <div v-if="showManualInput" style="margin-bottom: 20px; display: flex; gap: 10px;">
      <el-input v-model="manualName" placeholder="请输入药品名称" />
      <el-button type="primary" @click="selectDrug(manualName)">确认</el-button>
      <el-button @click="showManualInput = false">取消</el-button>
    </div>

    <!-- ========== 识别结果卡片 ========== -->
    <el-card v-if="showResult" class="result-card" style="background: #f0f9ff; border-color: #409eff;">
      <template #header>
        <span style="font-size: 20px; font-weight: bold; color: #409eff;">💊 {{ result.drugName }}</span>
      </template>
      
      <div style="font-size: 16px; line-height: 2;">
        <p v-if="result.function"><strong>💡 功效作用：</strong>{{ result.function }}</p>
        <p v-if="result.usage"><strong>📋 用法用量：</strong>{{ result.usage }}</p>
        <p v-if="result.warning"><strong>⚠️ 注意事项：</strong>{{ result.warning }}</p>
        <p v-if="result.contraindication"><strong>🚫 禁忌人群：</strong>{{ result.contraindication }}</p>
        <p v-if="result.adverseReaction"><strong>🤒 不良反应：</strong>{{ result.adverseReaction }}</p>
        <p v-if="result.interaction"><strong>💊 药物相互作用：</strong>{{ result.interaction }}</p>
        <p v-if="result.storage"><strong>📦 贮藏条件：</strong>{{ result.storage }}</p>
        <p v-if="ocrText" style="margin-top: 10px; color: #999; font-size: 14px;">
          <strong>原始识别文字：</strong>{{ ocrText }}
        </p>
      </div>
      
      <div style="margin-top: 20px;">
        <el-button @click="speakResult" type="success" :icon="Microphone">语音播报</el-button>
      </div>
    </el-card>

    <el-empty v-if="showEmpty && !imageUrl" description="请拍照或上传药盒照片" />
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { API_BASE } from '../api'
import { ElMessage } from 'element-plus'
import { UploadFilled, Microphone } from '@element-plus/icons-vue'

// 隐藏 input 引用
const cameraInput = ref(null)
const uploadInput = ref(null)
const reUploadInput = ref(null)

const imageUrl = ref('')
const loading = ref(false)
const showResult = ref(false)
const showEmpty = ref(true)
const ocrText = ref('')
const suggestions = ref([])
const showManualInput = ref(false)
const manualName = ref('')

const result = ref({
  drugName: '',
  function: '', usage: '', warning: '', contraindication: '',
  adverseReaction: '', interaction: '', storage: ''
})

// ========== 通用文件处理 ==========
const processFile = (file) => {
  const reader = new FileReader()
  reader.onload = (e) => {
    imageUrl.value = e.target.result
    showResult.value = false
    showEmpty.value = false
    suggestions.value = []
    showManualInput.value = false
  }
  reader.readAsDataURL(file)
}

// ========== 触发拍照 ==========
const triggerCamera = () => {
  if (cameraInput.value) {
    cameraInput.value.value = ''
    cameraInput.value.click()
  }
}

const onCameraChange = (event) => {
  const file = event.target.files[0]
  if (file) processFile(file)
}

// ========== 触发上传 ==========
const triggerUpload = () => {
  if (uploadInput.value) {
    uploadInput.value.value = ''
    uploadInput.value.click()
  }
}

const onUploadChange = (event) => {
  const file = event.target.files[0]
  if (file) processFile(file)
}

// ========== 重新上传/拍照 ==========
const triggerReUpload = () => {
  if (reUploadInput.value) {
    reUploadInput.value.value = ''
    reUploadInput.value.click()
  } else {
    ElMessage.warning('无法触发文件选择，请刷新页面后重试')
  }
}

const onReUploadChange = (event) => {
  const file = event.target.files[0]
  if (file) processFile(file)
}

// ========== 上传到后端识别 ==========
const startRecognition = async () => {
  if (!imageUrl.value || loading.value) return

  loading.value = true
  suggestions.value = []
  showManualInput.value = false
  showResult.value = false

  const blob = await fetch(imageUrl.value).then(r => r.blob())
  const formData = new FormData()
  formData.append('file', blob, 'drug.jpg')

  try {
    const resp = await fetch('http://localhost:3000/api/ocr', { method: 'POST', body: formData })
    const data = await resp.json()

    ocrText.value = data.text
    if (data.drugName && data.suggestions.length === 0) {
      await fetchDrugDetail(data.drugName)
    } else if (data.suggestions && data.suggestions.length > 0) {
      suggestions.value = data.suggestions
      showEmpty.value = false
    } else {
      result.value.drugName = '未识别到药品'
      showResult.value = true
      showEmpty.value = false
    }
  } catch (e) {
    console.error(e)
    ElMessage.error('OCR 识别失败，请检查后端是否启动')
  } finally {
    loading.value = false
  }
}

const selectDrug = (name) => {
  if (!name || name.trim() === '') {
    ElMessage.warning('请输入药名')
    return
  }
  showManualInput.value = false
  suggestions.value = []
  fetchDrugDetail(name.trim())
}

// ========== 流式获取药品详情 ==========
const fetchDrugDetail = async (drugName) => {
  loading.value = true
  showEmpty.value = false
  showResult.value = true

  result.value = {
    drugName: drugName,
    function: '', usage: '', warning: '', contraindication: '',
    adverseReaction: '', interaction: '', storage: ''
  }

  try {
    const resp = await fetch(`http://localhost:3000/api/drug-info?name=${encodeURIComponent(drugName)}`)
    const reader = resp.body.getReader()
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
              result.value = { ...result.value, ...data }
            }
          } catch (_) {}
        }
      }
    }
  } catch (e) {
    console.error(e)
    ElMessage.error('药品信息查询失败')
  } finally {
    loading.value = false
  }
}

// ========== 语音播报 ==========
const speakResult = () => {
  if (!result.value) return
  const parts = [
    `药品名称：${result.value.drugName}`,
    `功效作用：${result.value.function}`,
    `用法用量：${result.value.usage}`,
    `注意事项：${result.value.warning}`,
    `禁忌人群：${result.value.contraindication}`,
    `不良反应：${result.value.adverseReaction}`,
    `药物相互作用：${result.value.interaction}`,
    `贮藏条件：${result.value.storage}`
  ].filter(p => p).join('。')
  const utter = new SpeechSynthesisUtterance(parts)
  utter.lang = 'zh-CN'
  speechSynthesis.speak(utter)
}
</script>

<style scoped>
.upload-card {
  border-radius: 12px;
  transition: all 0.3s;
}
.upload-card:hover {
  transform: translateY(-3px);
  box-shadow: 0 8px 25px rgba(0,0,0,0.1);
}
.image-preview-wrapper {
  position: relative;
  display: inline-block;
  max-width: 400px;
  margin: 0 auto;
  cursor: pointer;
}
.preview-image {
  width: 100%;
  max-height: 250px;
  border-radius: 8px;
  object-fit: contain;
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
.image-preview-wrapper:hover .re-upload-overlay {
  opacity: 1;
}
.result-card {
  margin-top: 20px;
}
</style>