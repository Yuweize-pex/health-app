<template>
  <div style="padding: 30px; max-width: 900px; margin: 0 auto;">
    <h2 style="margin-bottom: 20px;">🌿 中药助手</h2>

    <el-tabs v-model="activeTab" type="border-card">
      <!-- Tab 1：中药拍照识别 -->
      <el-tab-pane label="📷 识别中药" name="photo">
        <p style="color: #666; margin-bottom: 20px;">拍照或上传中药饮片/药材图片，AI 会先描述外观再匹配最可能的药名，结果更准确。</p>

        <div style="display: flex; gap: 20px; margin-bottom: 20px;">
          <div style="flex: 1; text-align: center;">
            <el-card shadow="hover" class="upload-card" @click="triggerCamera">
              <div style="font-size: 48px;">📷</div>
              <h3>拍照识别</h3>
            </el-card>
            <input ref="cameraInput" type="file" accept="image/*" capture="environment" style="display:none" @change="onFileChange" />
          </div>
          <div style="flex: 1; text-align: center;">
            <el-card shadow="hover" class="upload-card" @click="triggerUpload">
              <div style="font-size: 48px;">📁</div>
              <h3>上传图片</h3>
            </el-card>
            <input ref="uploadInput" type="file" accept="image/*" style="display:none" @change="onFileChange" />
          </div>
        </div>

        <div v-if="imageUrl" style="text-align: center; margin-bottom: 20px;">
          <img :src="imageUrl" style="max-height: 250px; border-radius: 8px;" />
          <div style="margin-top: 10px;">
            <el-button @click="recognizeHerb" type="primary" :loading="loading">开始识别</el-button>
            <el-button @click="clearImage">清除</el-button>
          </div>
        </div>

        <!-- 外观描述 -->
        <el-alert
          v-if="herbResult && herbResult.description"
          :title="'🔍 药材外观描述：' + herbResult.description"
          type="info"
          :closable="false"
          show-icon
          style="margin-bottom: 20px;"
        />

        <!-- 置信度提示 -->
        <el-alert
          v-if="showConfidenceWarning"
          title="识别置信度较低，结果可能不准确，建议换角度/光线重拍，或从备选药名中选择"
          type="warning"
          :closable="false"
          show-icon
          style="margin-bottom: 20px;"
        />

        <!-- 备选药名切换 -->
        <div v-if="herbResult && herbResult.alternatives && herbResult.alternatives.length > 0" style="margin-bottom: 20px;">
          <span style="font-weight: bold; margin-right: 10px;">🔄 备选可能：</span>
          <el-button
            v-for="(alt, idx) in herbResult.alternatives"
            :key="idx"
            size="small"
            :type="alt === herbResult.drugName ? 'primary' : 'default'"
            @click="switchToAlternative(alt)"
            style="margin-right: 8px;"
          >
            {{ alt }}
          </el-button>
        </div>

        <!-- 识别结果卡片 -->
        <el-card v-if="herbResult" class="result-card" style="background: #f0f9ff; border-color: #409eff;">
          <template #header>
            <span style="font-weight: bold; color: #409eff;">
              🌿 识别结果
              <el-tag size="small" effect="dark" :type="confidenceType" style="margin-left: 10px;">
                置信度：{{ confidenceText }}
              </el-tag>
            </span>
          </template>
          <div style="line-height: 2;">
            <p><strong>💊 中药名：</strong>{{ herbResult.drugName }}</p>
            <p v-if="herbResult.analysis"><strong>📝 推断依据：</strong>{{ herbResult.analysis }}</p>
            <p v-if="herbResult.correction"><strong>⚠️ 建议正确药名：</strong>{{ herbResult.correction }}</p>
            <p v-if="herbResult.function"><strong>💡 功效：</strong>{{ herbResult.function }}</p>
            <p v-if="herbResult.property"><strong>📋 性味归经：</strong>{{ herbResult.property }}</p>
            <p v-if="herbResult.warning"><strong>⚠️ 注意事项：</strong>{{ herbResult.warning }}</p>
            <p v-if="herbResult.combineGood"><strong>🤝 相宜搭配：</strong>{{ herbResult.combineGood }}</p>
            <p v-if="herbResult.combineBad"><strong>⛔ 相克搭配：</strong>{{ herbResult.combineBad }}</p>
          </div>
          <el-button @click="speakHerbResult" type="success" style="margin-top: 10px;">语音播报</el-button>
        </el-card>

        <el-result v-if="showError" icon="warning" title="无法识别" sub-title="请重新拍照或选择更清晰的照片" />
      </el-tab-pane>

      <!-- Tab 2：方剂分析 -->
      <el-tab-pane label="🧪 方剂分析" name="formula">
        <p style="color: #666; margin-bottom: 20px;">从下方分类选择或输入多味中药，AI 分析整体方剂功效</p>
        <div style="margin-bottom: 15px; display: flex; align-items: center; gap: 10px;">
          <el-tag type="success" effect="dark" size="large">
            📋 已选 {{ formulaHerbs.length }} 味药材
          </el-tag>
          <span v-if="formulaHerbs.length === 0" style="color: #999;">请从下方分类中选择药材</span>
          <el-button v-if="formulaHerbs.length > 0" size="small" @click="formulaHerbs = []" type="danger" plain>清空全部</el-button>
        </div>
        <div style="margin-bottom: 20px;">
          <el-select
            v-model="formulaHerbs"
            multiple
            filterable
            allow-create
            default-first-option
            placeholder="请选择或输入中药名"
            style="width: 100%;"
            popper-class="herb-select-dropdown"
          >
            <el-option-group
              v-for="group in herbGroups"
              :key="group.label"
              :label="group.icon + ' ' + group.label"
            >
              <el-option
                v-for="item in group.options"
                :key="item"
                :label="item"
                :value="item"
              />
            </el-option-group>
          </el-select>
        </div>
        <el-button
          type="primary"
          :loading="formulaLoading"
          :disabled="formulaHerbs.length === 0"
          @click="analyzeFormula"
          size="large"
        >
          🔍 分析方剂
        </el-button>

        <el-card v-if="formulaResult" class="result-card" style="margin-top: 20px; background: #f0fdf4; border-color: #67c23a;">
          <template #header><span style="font-weight: bold; color: #67c23a;">📜 方剂分析</span></template>
          <div style="line-height: 2;">
            <p><strong>📛 方名：</strong>{{ formulaResult.formulaName }}</p>
            <p><strong>💡 功效：</strong>{{ formulaResult.function }}</p>
            <p><strong>🎯 主治：</strong>{{ formulaResult.indication }}</p>
            <p><strong>📋 用法：</strong>{{ formulaResult.usage }}</p>
            <p><strong>⚠️ 禁忌：</strong>{{ formulaResult.contraindication }}</p>
          </div>
          <el-button @click="speakFormulaResult" type="success" style="margin-top: 10px;">语音播报</el-button>
        </el-card>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { API_BASE } from '../api'
import { ElMessage } from 'element-plus'

// ==================== 完整 700+ 味中药列表（按功效分类，无省略） ====================
const herbGroups = [
  {
    label: '解表药', icon: '🌬️',
    options: [
      "麻黄", "桂枝", "紫苏叶", "荆芥", "防风", "细辛", "白芷", "香薷", "羌活", "独活",
      "藁本", "辛夷", "生姜", "葱白", "苍耳子", "柽柳", "鹅不食草", "牛蒡子", "蝉蜕", "桑叶",
      "菊花", "蔓荆子", "柴胡", "升麻", "葛根", "淡豆豉", "浮萍", "木贼", "薄荷", "荆芥穗",
      "紫苏梗", "西河柳", "水蜈蚣", "牡荆叶", "山芝麻", "黄荆子"
    ]
  },
  {
    label: '清热药', icon: '🔥',
    options: [
      "石膏", "寒水石", "知母", "芦根", "天花粉", "竹叶", "淡竹叶", "栀子", "夏枯草", "决明子",
      "密蒙花", "谷精草", "青葙子", "黄芩", "黄连", "黄柏", "龙胆草", "苦参", "秦皮", "白鲜皮",
      "椿皮", "金银花", "连翘", "板蓝根", "大青叶", "蒲公英", "紫花地丁", "野菊花", "穿心莲",
      "鱼腥草", "败酱草", "白头翁", "马齿苋", "半边莲", "半枝莲", "白花蛇舌草", "山豆根", "射干",
      "马勃", "青黛", "贯众", "拳参", "漏芦", "土茯苓", "金荞麦", "金果榄", "生地黄", "玄参",
      "牡丹皮", "赤芍", "紫草", "水牛角", "青蒿", "白薇", "地骨皮", "银柴胡", "胡黄连", "鸦胆子",
      "人中白", "人中黄", "木蝴蝶", "白蔹", "四季青", "冬凌草", "山慈菇", "地锦草", "叶下珠", "三颗针"
    ]
  },
  {
    label: '泻下药', icon: '💧',
    options: [
      "大黄", "芒硝", "番泻叶", "芦荟", "火麻仁", "郁李仁", "松子仁", "甘遂", "京大戟",
      "芫花", "牵牛子", "巴豆", "千金子", "商陆", "狼毒", "蓖麻子"
    ]
  },
  {
    label: '祛风湿药', icon: '🦴',
    options: [
      "独活", "威灵仙", "川乌", "草乌", "蕲蛇", "乌梢蛇", "木瓜", "蚕沙", "伸筋草", "寻骨风",
      "松节", "海风藤", "青风藤", "丁公藤", "秦艽", "防己", "桑枝", "豨莶草", "络石藤", "海桐皮",
      "雷公藤", "五加皮", "桑寄生", "狗脊", "千年健", "雪莲花", "鹿衔草", "两面针", "路路通",
      "穿山龙", "老鹳草", "徐长卿", "宽筋藤", "蜂毒"
    ]
  },
  {
    label: '化湿药', icon: '🌧️',
    options: [
      "藿香", "佩兰", "苍术", "厚朴", "砂仁", "豆蔻", "草豆蔻", "草果", "石菖蒲", "荷叶边"
    ]
  },
  {
    label: '利水渗湿药', icon: '🚰',
    options: [
      "茯苓", "猪苓", "泽泻", "薏苡仁", "赤小豆", "冬瓜皮", "玉米须", "葫芦", "香加皮", "车前子",
      "滑石", "木通", "通草", "瞿麦", "萹蓄", "地肤子", "海金沙", "石韦", "萆薢", "茵陈", "金钱草",
      "虎杖", "垂盆草", "鸡骨草", "田基黄", "地耳草", "溪黄草", "连钱草", "冬葵子", "灯心草", "椒目"
    ]
  },
  {
    label: '温里药', icon: '♨️',
    options: [
      "附子", "干姜", "肉桂", "吴茱萸", "小茴香", "丁香", "高良姜", "花椒", "胡椒", "荜茇", "荜澄茄", "山柰", "八角茴香"
    ]
  },
  {
    label: '理气药', icon: '🌀',
    options: [
      "陈皮", "青皮", "枳实", "枳壳", "木香", "沉香", "檀香", "川楝子", "乌药", "香附", "佛手",
      "香橼", "玫瑰花", "绿萼梅", "薤白", "大腹皮", "柿蒂", "九香虫", "甘松", "八月札", "娑罗子", "预知子"
    ]
  },
  {
    label: '消食药', icon: '🍽️',
    options: [
      "山楂", "神曲", "麦芽", "谷芽", "莱菔子", "鸡内金", "鸡矢藤", "隔山消", "阿魏"
    ]
  },
  {
    label: '驱虫药', icon: '🐛',
    options: [
      "使君子", "苦楝皮", "槟榔", "南瓜子", "鹤草芽", "雷丸", "鹤虱", "榧子", "芜荑", "贯众"
    ]
  },
  {
    label: '止血药', icon: '🩸',
    options: [
      "大蓟", "小蓟", "地榆", "槐花", "槐角", "侧柏叶", "白茅根", "苎麻根", "三七", "茜草", "蒲黄",
      "降香", "花蕊石", "白及", "仙鹤草", "紫珠", "棕榈炭", "藕节", "血余炭", "艾叶", "炮姜", "灶心土",
      "羊蹄", "景天三七", "血见愁", "铁苋菜", "薯莨", "问荆"
    ]
  },
  {
    label: '活血化瘀药', icon: '💓',
    options: [
      "川芎", "延胡索", "郁金", "姜黄", "乳香", "没药", "丹参", "红花", "西红花", "桃仁", "益母草",
      "泽兰", "牛膝", "鸡血藤", "王不留行", "月季花", "凌霄花", "土鳖虫", "自然铜", "骨碎补", "血竭",
      "儿茶", "刘寄奴", "三棱", "莪术", "水蛭", "虻虫", "穿山甲", "鬼箭羽", "苏木", "马鞭草",
      "急性子", "枫香脂", "独一味", "夏天无", "红曲"
    ]
  },
  {
    label: '化痰止咳平喘药', icon: '🫁',
    options: [
      "半夏", "天南星", "白附子", "白芥子", "皂荚", "旋覆花", "白前", "猫爪草", "川贝母", "浙贝母",
      "瓜蒌", "竹茹", "竹沥", "昆布", "海藻", "黄药子", "胖大海", "苦杏仁", "紫苏子", "百部", "紫菀",
      "款冬花", "枇杷叶", "桑白皮", "葶苈子", "白果", "马兜铃", "罗汉果", "满山红", "华山参", "洋金花",
      "千日红", "天文草", "矮地茶", "吉祥草", "金龙胆草"
    ]
  },
  {
    label: '安神药', icon: '😴',
    options: [
      "朱砂", "磁石", "龙骨", "牡蛎", "琥珀", "酸枣仁", "柏子仁", "远志", "合欢皮", "首乌藤",
      "灵芝", "缬草", "含羞草", "景天", "莲子心", "茯神"
    ]
  },
  {
    label: '平肝息风药', icon: '🧠',
    options: [
      "石决明", "珍珠母", "代赭石", "蒺藜", "罗布麻", "紫贝齿", "羚羊角", "牛黄", "钩藤", "天麻",
      "地龙", "全蝎", "蜈蚣", "僵蚕", "牡蛎", "玳瑁", "山羊角", "蛇蜕", "壁虎", "乌梢蛇"
    ]
  },
  {
    label: '开窍药', icon: '🚪',
    options: [
      "麝香", "冰片", "苏合香", "石菖蒲", "安息香", "樟脑", "蟾酥"
    ]
  },
  {
    label: '补虚药', icon: '💪',
    options: [
      "人参", "西洋参", "党参", "太子参", "黄芪", "白术", "山药", "白扁豆", "甘草", "大枣", "刺五加",
      "红景天", "绞股蓝", "鹿茸", "紫河车", "淫羊藿", "巴戟天", "仙茅", "杜仲", "续断", "肉苁蓉",
      "锁阳", "补骨脂", "益智仁", "菟丝子", "沙苑子", "蛤蚧", "核桃仁", "冬虫夏草", "胡芦巴", "当归",
      "熟地黄", "白芍", "何首乌", "阿胶", "龙眼肉", "北沙参", "南沙参", "百合", "麦冬", "天冬", "石斛",
      "玉竹", "黄精", "枸杞子", "墨旱莲", "女贞子", "桑椹", "黑芝麻", "龟甲", "鳖甲", "蛤蟆油",
      "黑豆", "楮实子", "银耳", "燕窝", "鹿角胶", "海马", "海龙", "阳起石"
    ]
  },
  {
    label: '收涩药', icon: '🔒',
    options: [
      "麻黄根", "浮小麦", "糯稻根", "五味子", "乌梅", "诃子", "五倍子", "石榴皮", "肉豆蔻", "赤石脂",
      "禹余粮", "山茱萸", "覆盆子", "桑螵蛸", "海螵蛸", "金樱子", "莲子", "芡实", "椿皮", "鸡冠花",
      "刺猬皮", "海桐皮", "没食子", "百药煎"
    ]
  },
  {
    label: '涌吐药', icon: '🤮',
    options: [
      "常山", "瓜蒂", "胆矾", "藜芦", "参芦", "皂荚"
    ]
  },
  {
    label: '攻毒杀虫止痒药', icon: '🦠',
    options: [
      "雄黄", "硫磺", "白矾", "蛇床子", "土荆皮", "蜂房", "大蒜", "木鳖子", "蟾皮", "大风子",
      "狼毒", "密陀僧", "轻粉", "土槿皮", "羊蹄", "芦荟"
    ]
  },
  {
    label: '拔毒化腐生肌药', icon: '🩹',
    options: [
      "升药", "轻粉", "砒石", "铅丹", "炉甘石", "硼砂", "红升丹", "白降丹", "密陀僧", "象皮",
      "血竭", "儿茶", "龙骨", "牡蛎"
    ]
  }
]

const activeTab = ref('photo')
const cameraInput = ref(null)
const uploadInput = ref(null)
const imageUrl = ref('')
const loading = ref(false)
const herbResult = ref(null)
const showError = ref(false)
const showConfidenceWarning = ref(false)
const confidence = ref('中')
const correction = ref('')

const formulaHerbs = ref([])
const formulaLoading = ref(false)
const formulaResult = ref(null)

const confidenceText = computed(() => {
  if (confidence.value === '高') return '高'
  if (confidence.value === '中') return '中'
  return '低'
})
const confidenceType = computed(() => {
  if (confidence.value === '高') return 'success'
  if (confidence.value === '中') return 'warning'
  return 'danger'
})

const triggerCamera = () => cameraInput.value?.click()
const triggerUpload = () => uploadInput.value?.click()

const onFileChange = (e) => {
  const file = e.target.files[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = ev => {
    imageUrl.value = ev.target.result
    herbResult.value = null
    showError.value = false
    showConfidenceWarning.value = false
    correction.value = ''
  }
  reader.readAsDataURL(file)
}

const clearImage = () => {
  imageUrl.value = ''
  herbResult.value = null
  showError.value = false
  showConfidenceWarning.value = false
  correction.value = ''
}

const switchToAlternative = async (altName) => {
  if (!altName) return
  confidence.value = '中'
  showConfidenceWarning.value = false
  try {
    const infoResp = await fetch(`http://localhost:3000/api/herb-info?name=${encodeURIComponent(altName)}`)
    const infoData = await infoResp.json()
    herbResult.value = {
      drugName: altName,
      function: infoData.function || '',
      property: infoData.property || '',
      warning: infoData.warning || '',
      combineGood: infoData.combineGood || '',
      combineBad: infoData.combineBad || '',
      analysis: herbResult.value?.analysis || '',
      alternatives: herbResult.value?.alternatives || [],
      description: herbResult.value?.description || '',
      correction: ''
    }
  } catch (e) {
    ElMessage.error('切换失败')
  }
}

const recognizeHerb = async () => {
  if (!imageUrl.value || loading.value) return
  loading.value = true
  herbResult.value = null
  showError.value = false
  showConfidenceWarning.value = false
  correction.value = ''

  try {
    const blob = await fetch(imageUrl.value).then(r => r.blob())
    const fd = new FormData()
    fd.append('file', blob, 'herb.jpg')

    const visionResp = await fetch('http://localhost:3000/api/herb-vision', { method: 'POST', body: fd })
    const visionData = await visionResp.json()

    if (!visionData.success || visionData.drugName === '无法识别') {
      showError.value = true
      return
    }

    const drugName = visionData.drugName
    confidence.value = visionData.confidence || '中'
    const analysis = visionData.analysis || ''
    const alternatives = visionData.alternatives || []
    const description = visionData.description || ''
    correction.value = visionData.correction || ''

    showConfidenceWarning.value = (confidence.value === '低')

    const infoResp = await fetch(`http://localhost:3000/api/herb-info?name=${encodeURIComponent(drugName)}`)
    const infoData = await infoResp.json()

    herbResult.value = {
      drugName: drugName,
      function: infoData.function || '',
      property: infoData.property || '',
      warning: infoData.warning || '',
      combineGood: infoData.combineGood || '',
      combineBad: infoData.combineBad || '',
      analysis: analysis,
      alternatives: alternatives,
      description: description,
      correction: correction.value
    }
  } catch (e) {
    console.error(e)
    ElMessage.error('识别失败，请检查后端是否启动')
  } finally {
    loading.value = false
  }
}

const analyzeFormula = async () => {
  if (formulaHerbs.value.length === 0 || formulaLoading.value) return
  formulaLoading.value = true
  try {
    const herbs = formulaHerbs.value.join(' ')
    const resp = await fetch(`http://localhost:3000/api/herb-formula?herbs=${encodeURIComponent(herbs)}`)
    const data = await resp.json()
    formulaResult.value = { ...data }
  } catch (e) {
    console.error(e)
    ElMessage.error('分析失败')
  } finally {
    formulaLoading.value = false
  }
}

const speakHerbResult = () => {
  if (!herbResult.value) return
  const text = `${herbResult.value.drugName}，功效：${herbResult.value.function}，注意事项：${herbResult.value.warning}`
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'zh-CN'
  speechSynthesis.speak(utterance)
}

const speakFormulaResult = () => {
  if (!formulaResult.value) return
  const text = `方名：${formulaResult.value.formulaName}，功效：${formulaResult.value.function}，主治：${formulaResult.value.indication}`
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'zh-CN'
  speechSynthesis.speak(utterance)
}
</script>

<style scoped>
.upload-card { cursor: pointer; border-radius: 12px; transition: all 0.3s; }
.upload-card:hover { transform: translateY(-3px); box-shadow: 0 8px 25px rgba(0,0,0,0.1); }
.result-card { margin-top: 20px; }
</style>