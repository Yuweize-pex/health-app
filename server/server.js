const express = require('express')
const multer = require('multer')
const axios = require('axios')
const cors = require('cors')
const fs = require('fs')

// ================= 1. 密钥配置 =================
const BAIDU_API_KEY = 'DMK04hbWpcCc5brPXbnrZN6M'
const BAIDU_SECRET_KEY = 'FcUn2nhZ3cge15Uhz07egGbJfZJTb5cH'
const AI_API_KEY = 'sk-a68df1b2d9234614bda404063e361c0d'
const AI_MODEL_TEXT = 'qwen-plus'                // 文本模型
const AI_MODEL_VISION = 'qwen-vl-plus'          // 视觉模型
const AI_ENDPOINT = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions'

const app = express()
const port = 3000
app.use(cors())
app.use(express.json())
const upload = multer({ dest: 'uploads/' })

// 缓存
const drugCache = new Map()

// ================= 百度 token =================
let accessToken = null
let tokenExpireTime = 0

async function getBaiduToken() {
  if (accessToken && Date.now() < tokenExpireTime) return accessToken
  const url = `https://aip.baidubce.com/oauth/2.0/token?grant_type=client_credentials&client_id=${BAIDU_API_KEY}&client_secret=${BAIDU_SECRET_KEY}`
  try {
    const resp = await axios.post(url)
    accessToken = resp.data.access_token
    tokenExpireTime = Date.now() + (resp.data.expires_in - 120) * 1000
    console.log('✅ 百度 access_token 获取成功')
    return accessToken
  } catch (e) {
    console.error('❌ 百度 token 失败:', e.response?.data || e.message)
    throw new Error('获取百度 access_token 失败')
  }
}

// ================= 百度 OCR =================
async function ocrGeneral(imageBase64) {
  const token = await getBaiduToken()
  const url = `https://aip.baidubce.com/rest/2.0/ocr/v1/general_basic?access_token=${token}`
  try {
    const resp = await axios.post(url, `image=${encodeURIComponent(imageBase64)}`, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
    })
    return resp.data
  } catch (e) {
    console.error('❌ OCR 调用失败:', e.response?.data || e.message)
    throw new Error('OCR 识别接口调用失败')
  }
}

// ================= 阿里云 AI 流式（药品） =================
async function streamDrugDetail(drugName, res) {
  const prompt = `你是一个药物信息专家。请针对药品“${drugName}”，提供详细的中文说明，用严格的JSON格式返回：
{
  "drugName": "${drugName}",
  "function": "功效作用",
  "usage": "用法用量",
  "warning": "注意事项",
  "contraindication": "禁忌人群",
  "adverseReaction": "不良反应",
  "interaction": "药物相互作用",
  "storage": "贮藏条件"
}
如果该药不存在或无法查到，请返回：
{"drugName":"${drugName}","function":"未找到该药品信息","usage":"","warning":"","contraindication":"","adverseReaction":"","interaction":"","storage":""}
只返回JSON，不要其他文字。`

  try {
    const resp = await axios.post(AI_ENDPOINT, {
      model: AI_MODEL_TEXT,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      max_tokens: 600,
      stream: true,
      response_format: { type: 'json_object' }
    }, {
      headers: {
        'Authorization': `Bearer ${AI_API_KEY}`,
        'Content-Type': 'application/json',
        'Accept': 'text/event-stream'
      },
      responseType: 'stream'
    })

    let fullText = ''
    resp.data.on('data', chunk => {
      const lines = chunk.toString().split('\n').filter(l => l.startsWith('data:'))
      for (const line of lines) {
        const jsonStr = line.replace('data:', '').trim()
        if (jsonStr === '[DONE]') continue
        try {
          const parsed = JSON.parse(jsonStr)
          if (parsed.choices?.[0]?.delta?.content) {
            fullText += parsed.choices[0].delta.content
            res.write(`data: ${JSON.stringify({ partialText: fullText })}\n\n`)
          }
        } catch (_) {}
      }
    })

    resp.data.on('end', () => {
      let finalData = {
        drugName,
        function: '', usage: '', warning: '', contraindication: '',
        adverseReaction: '', interaction: '', storage: ''
      }
      try {
        const start = fullText.indexOf('{')
        const end = fullText.lastIndexOf('}')
        if (start !== -1 && end !== -1) {
          finalData = { ...finalData, ...JSON.parse(fullText.substring(start, end + 1)) }
          drugCache.set(finalData.drugName || drugName, finalData)
          console.log('💾 已缓存药品:', finalData.drugName || drugName)
        }
      } catch (e) {
        console.error('解析最终结果失败:', e)
      }
      res.write(`data: ${JSON.stringify({ done: true, ...finalData })}\n\n`)
      res.end()
    })

    resp.data.on('error', err => {
      console.error('❌ AI 流中断:', err)
      res.write(`data: ${JSON.stringify({ error: 'AI 服务中断' })}\n\n`)
      res.end()
    })
  } catch (e) {
    console.error('❌ AI 请求失败:', e.response?.data || e.message)
    res.write(`data: ${JSON.stringify({ error: 'AI 接口调用失败' })}\n\n`)
    res.end()
  }
}

// ================= 接口1：OCR + 药名判断 =================
app.post('/api/ocr', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: '没有图片' })

    const buf = fs.readFileSync(req.file.path)
    const b64 = buf.toString('base64')
    const ocrRes = await ocrGeneral(b64)
    fs.unlinkSync(req.file.path)

    if (!ocrRes.words_result || ocrRes.words_result.length === 0) {
      return res.json({ success: true, text: '', drugName: '', suggestions: [] })
    }

    const fullText = ocrRes.words_result.map(w => w.words).join(' ')
    const aiRes = await askAIForDrugName(fullText)

    let drugName = ''
    let suggestions = []
    if (aiRes.drugName && aiRes.drugName !== '未知药品') {
      drugName = aiRes.drugName
    } else if (aiRes.suggestions && aiRes.suggestions.length > 0) {
      suggestions = aiRes.suggestions
    } else {
      drugName = ocrRes.words_result[0].words
    }

    return res.json({ success: true, text: fullText, drugName, suggestions })
  } catch (e) {
    console.error('❌ /api/ocr 出错:', e)
    res.status(500).json({ error: e.message })
  }
})

async function askAIForDrugName(ocrFullText) {
  const prompt = `你是一个药学专家。以下是OCR从药盒上提取的全部文字：
${ocrFullText}

请判断其中**最可能的药品名称**。如果能够唯一确定，返回：
{"drugName":"规范的中文药品名称"}
如果无法确定（例如文字中包含多个可能的药名），返回一个候选列表：
{"suggestions":["候选药名1","候选药名2","候选药名3"]}
注意：只返回JSON，不要任何其他文字。`

  try {
    const resp = await axios.post(AI_ENDPOINT, {
      model: AI_MODEL_TEXT,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      max_tokens: 200,
      response_format: { type: 'json_object' }
    }, {
      headers: {
        'Authorization': `Bearer ${AI_API_KEY}`,
        'Content-Type': 'application/json'
      }
    })
    const text = resp.data.choices[0].message.content
    console.log('🤖 药名判断结果:', text)
    return JSON.parse(text)
  } catch (e) {
    console.error('❌ 药名判断失败:', e.response?.data || e.message)
    return { drugName: '未知药品' }
  }
}

// ================= 接口2：流式查询药品详细信息 =================
app.get('/api/drug-info', async (req, res) => {
  const drugName = req.query.name
  if (!drugName) return res.status(400).json({ error: '缺少药名' })

  if (drugCache.has(drugName)) {
    const cached = drugCache.get(drugName)
    console.log('💾 缓存命中:', drugName)
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive'
    })
    res.write(`data: ${JSON.stringify({ partialText: JSON.stringify(cached) })}\n\n`)
    res.write(`data: ${JSON.stringify({ done: true, ...cached })}\n\n`)
    res.end()
    return
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive'
  })
  await streamDrugDetail(drugName, res)
})

// ================= 接口3：病历 OCR =================
app.post('/api/report-ocr', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: '没有图片' })

    const buf = fs.readFileSync(req.file.path)
    const b64 = buf.toString('base64')
    const ocrRes = await ocrGeneral(b64)
    fs.unlinkSync(req.file.path)

    if (!ocrRes.words_result || ocrRes.words_result.length === 0) {
      return res.json({ success: true, text: '' })
    }

    const fullText = ocrRes.words_result.map(w => w.words).join(' ')
    return res.json({ success: true, text: fullText })
  } catch (e) {
    console.error('❌ /api/report-ocr 出错:', e)
    res.status(500).json({ error: e.message })
  }
})

// ================= 接口4：流式 AI 分析报告 =================
app.get('/api/report-analysis', async (req, res) => {
  const reportText = req.query.text
  if (!reportText) return res.status(400).json({ error: '缺少报告内容' })

  if (drugCache.has(reportText.substring(0, 50))) {
    const cached = drugCache.get(reportText.substring(0, 50))
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive'
    })
    res.write(`data: ${JSON.stringify({ partialText: JSON.stringify(cached) })}\n\n`)
    res.write(`data: ${JSON.stringify({ done: true, ...cached })}\n\n`)
    res.end()
    return
  }

  const prompt = `你是一位经验丰富的临床检验医师和健康管理专家。用户上传了一份体检报告或化验单的OCR识别文字，请对其进行全面、细致、通俗易懂的分析。每条分析都必须深入具体，避免笼统敷衍，总字数不少于500字。

识别文字如下：
${reportText}

请严格按照如下JSON格式返回分析结果（不要增减顶层字段，但每个字段内的文字可以充分展开）：
{
  "summary": "整体健康综合结论（分两段：第一段用通俗语言总结本次检查的核心结果，整体状态良好或存在哪些健康风险；第二段给出一个简单的健康评分（1-10），并解释扣分或加分的主要原因）",
  "abnormal": "异常指标详细解读（逐一列出偏离正常范围的指标。对每一异常项必须说明：项目中文名称、本次测量值、正常参考范围、偏移方向及程度、该项偏高/偏低的常见生理/病理原因、对身体可能产生的具体影响、是否需要立即关注。如果全部正常，则写'本次报告各项指标均在正常参考范围内，未发现明显异常'，并择要列出关键指标数值供记录）",
  "possibleDisease": "可能的疾病或健康风险（根据异常指标组合，推测可能指向的疾病或亚健康状态，简要说明理由，例如'某项指标升高结合某症状常见于某某疾病，但仅凭本次数据尚不能确诊'。若全部正常则写'目前未见任何疾病指向，保持健康生活方式即可'）",
  "suggestion": "具体行动建议（分五点说明：1. 复查建议——哪些项目需要多久后复查，到哪个科室就诊；2. 饮食调整——具体可吃和需避免的食物，最好列举例子；3. 运动建议——运动类型、频率、时长，结合个体情况；4. 生活习惯——睡眠、烟酒、饮水等调整建议；5. 情绪管理——压力调节建议）",
  "warning": "紧急提醒（如果存在可能危及健康的危急值或需要立即就医的指征，请用醒目的语气强调；否则写'本次报告未发现需要紧急处理的异常，可按计划健康管理'）"
}`

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive'
  })

  try {
    const aiResp = await axios.post(AI_ENDPOINT, {
      model: AI_MODEL_TEXT,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      max_tokens: 1000,
      stream: true,
      response_format: { type: 'json_object' }
    }, {
      headers: {
        'Authorization': `Bearer ${AI_API_KEY}`,
        'Content-Type': 'application/json',
        'Accept': 'text/event-stream'
      },
      responseType: 'stream'
    })

    let fullText = ''
    aiResp.data.on('data', chunk => {
      const lines = chunk.toString().split('\n').filter(l => l.startsWith('data:'))
      for (const line of lines) {
        const jsonStr = line.replace('data:', '').trim()
        if (jsonStr === '[DONE]') continue
        try {
          const parsed = JSON.parse(jsonStr)
          if (parsed.choices?.[0]?.delta?.content) {
            fullText += parsed.choices[0].delta.content
            res.write(`data: ${JSON.stringify({ partialText: fullText })}\n\n`)
          }
        } catch (_) {}
      }
    })

    aiResp.data.on('end', () => {
      let finalData = {
        summary: '', abnormal: '', possibleDisease: '', suggestion: '', warning: ''
      }
      try {
        const start = fullText.indexOf('{')
        const end = fullText.lastIndexOf('}')
        if (start !== -1 && end !== -1) {
          finalData = { ...finalData, ...JSON.parse(fullText.substring(start, end + 1)) }
          drugCache.set(reportText.substring(0, 50), finalData)
        }
      } catch (e) {
        console.error('解析报告分析结果失败:', e)
      }
      res.write(`data: ${JSON.stringify({ done: true, ...finalData })}\n\n`)
      res.end()
    })

    aiResp.data.on('error', err => {
      console.error('❌ 报告分析流中断:', err)
      res.write(`data: ${JSON.stringify({ error: 'AI 服务中断' })}\n\n`)
      res.end()
    })
  } catch (e) {
    console.error('❌ 报告分析请求失败:', e.response?.data || e.message)
    res.write(`data: ${JSON.stringify({ error: 'AI 接口调用失败' })}\n\n`)
    res.end()
  }
})

// ================= 接口5：饮食禁忌查询 =================
app.get('/api/food-query', async (req, res) => {
  const disease = req.query.disease
  const food = req.query.food
  if (!disease) return res.status(400).json({ error: '缺少疾病名称' })

  let prompt
  if (food) {
    prompt = `患者患有：${disease}。他想知道能不能吃“${food}”，请给出准确、科学的判断，并解释原因，最后给出饮食建议。请用严格的JSON格式返回，注意在JSON值中不要使用英文双引号，可用中文双引号“”代替，不要换行，所有内容写在一行里。
返回格式：
{
  "answer": "结论（明确回答'可以吃''不能吃'或'可以少量吃'等）",
  "reason": "原因（详细说明）",
  "suggestion": "饮食建议"
}`
  } else {
    prompt = `患者患有：${disease}。请列出该疾病绝对不能吃的水果和食物，以及推荐的健康食物，并给出饮食管理建议。请用严格的JSON格式返回，注意在JSON值中不要使用英文双引号，可用中文双引号“”代替，所有内容写在一行内，不要换行。
返回格式：
{
  "forbiddenFoods": "禁忌食物列表（分类列出）",
  "recommendedFoods": "推荐食物列表（分类列出）",
  "suggestion": "饮食管理建议"
}`
  }

  try {
    const resp = await axios.post(AI_ENDPOINT, {
      model: AI_MODEL_TEXT,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      max_tokens: 500,
      response_format: { type: 'json_object' }
    }, {
      headers: {
        'Authorization': `Bearer ${AI_API_KEY}`,
        'Content-Type': 'application/json'
      }
    })

    let aiText = resp.data.choices[0].message.content
    console.log('🥗 饮食查询原始结果:', aiText)
    let parsed
    try {
      parsed = JSON.parse(aiText)
    } catch (firstError) {
      console.warn('首次JSON解析失败，尝试修复...')
      aiText = aiText.replace(/[\n\r\t]/g, ' ')
      try {
        parsed = JSON.parse(aiText)
      } catch (secondError) {
        const lastBrace = aiText.lastIndexOf('}')
        if (lastBrace !== -1) {
          try {
            parsed = JSON.parse(aiText.substring(0, lastBrace + 1))
          } catch (thirdError) {
            console.error('修复失败，返回默认值')
            parsed = { forbiddenFoods: '解析失败，请稍后重试', recommendedFoods: '', suggestion: '' }
          }
        } else {
          parsed = { forbiddenFoods: '解析失败，请稍后重试', recommendedFoods: '', suggestion: '' }
        }
      }
    }
    res.json({ success: true, ...parsed })
  } catch (e) {
    console.error('❌ /api/food-query 出错:', e.response?.data || e.message)
    res.status(500).json({ success: false, error: 'AI 接口调用失败' })
  }
})

// ================= 接口6：症状自查（增强版：含推荐食物和药物） =================
app.get('/api/symptom-check', async (req, res) => {
  const symptom = req.query.symptom
  if (!symptom) return res.status(400).json({ error: '缺少症状描述' })

  const prompt = `你是一位经验丰富的全科医生和营养师。一位患者自我描述了以下症状，请根据这些信息进行初步分析。注意：你的回答必须使用通俗易懂的语言，并强调这仅供参考，不能替代医生诊断。请用严格的JSON格式返回，注意在JSON值中不要使用英文双引号，可用中文双引号“”代替，所有内容写在一行内，不要换行。

症状描述：${symptom}

返回格式（全部用一行输出）：
{
  "possibleDiseases": "根据症状列出的可能疾病，按可能性从高到低排列（用数字序号）",
  "analysis": "对症状的详细分析，解释为什么这些症状对应这些疾病",
  "suggestion": "具体行动建议（包括居家护理、是否需就诊、挂什么科室等）",
  "warning": "紧急警告（如果有危险信号请强调立即就医，否则写暂无紧急情况）",
  "recommendFood": "推荐食物：针对该症状或最可能的疾病，列出适合吃的食物（分水果、蔬菜、主食等小类，用分号隔开）",
  "forbiddenFood": "禁忌食物：列出需要避免的食物（分小类，用分号隔开）",
  "recommendMedicine": "推荐药物：可缓解的药物（分西药和中药两类列出，例如西药：布洛芬；中药：板蓝根）",
  "reliefMethod": "缓解方法：具体可操作的家庭缓解措施（如冷敷、热敷、按摩、代茶饮方等，用分号隔开）"
}`
  try {
    const resp = await axios.post(AI_ENDPOINT, {
      model: AI_MODEL_TEXT,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      max_tokens: 600,
      response_format: { type: 'json_object' }
    }, {
      headers: {
        'Authorization': `Bearer ${AI_API_KEY}`,
        'Content-Type': 'application/json'
      }
    })

    let aiText = resp.data.choices[0].message.content
    console.log('🏥 症状分析原始结果:', aiText)
    let parsed
    try {
      parsed = JSON.parse(aiText)
    } catch (firstError) {
      console.warn('首次JSON解析失败，尝试修复...')
      aiText = aiText.replace(/[\n\r\t]/g, ' ')
      try {
        parsed = JSON.parse(aiText)
      } catch (secondError) {
        const lastBrace = aiText.lastIndexOf('}')
        if (lastBrace !== -1) {
          try {
            parsed = JSON.parse(aiText.substring(0, lastBrace + 1))
          } catch (thirdError) {
            console.error('修复失败，返回默认值')
            parsed = { possibleDiseases: '分析失败', analysis: '', suggestion: '', warning: '', recommendFood: '', recommendMedicine: '' }
          }
        } else {
          parsed = { possibleDiseases: '分析失败', analysis: '', suggestion: '', warning: '', recommendFood: '', recommendMedicine: '' }
        }
      }
    }
    res.json({ success: true, ...parsed })
  } catch (e) {
    console.error('❌ /api/symptom-check 出错:', e.response?.data || e.message)
    res.status(500).json({ error: 'AI 接口调用失败' })
  }
})

// ================= 接口7：食物搭配查询 =================
app.get('/api/food-compatibility', async (req, res) => {
  const { a, b } = req.query
  if (!a || !b) return res.status(400).json({ error: '缺少食物名称' })

  const prompt = `请判断食物“${a}”和“${b}”能否一起食用或烹饪，并解释原因，给出建议。用严格JSON返回，不要使用英文双引号，可用中文双引号“”代替，所有内容写在一行内：
{"answer":"结论","reason":"原因","suggestion":"建议"}`

  try {
    const resp = await axios.post(AI_ENDPOINT, {
      model: AI_MODEL_TEXT,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      max_tokens: 300,
      response_format: { type: 'json_object' }
    }, {
      headers: {
        'Authorization': `Bearer ${AI_API_KEY}`,
        'Content-Type': 'application/json'
      }
    })

    let aiText = resp.data.choices[0].message.content
    console.log('🍲 食物搭配结果:', aiText)
    let parsed
    try {
      parsed = JSON.parse(aiText)
    } catch (e) {
      aiText = aiText.replace(/[\n\r\t]/g, ' ')
      try {
        parsed = JSON.parse(aiText)
      } catch (e2) {
        parsed = { answer: '查询失败' }
      }
    }
    res.json({ success: true, ...parsed })
  } catch (e) {
    console.error('❌ /api/food-compatibility 出错:', e)
    res.status(500).json({ error: 'AI 调用失败' })
  }
})

// ================= 接口8：中药视觉识别 =================
// ================= 接口8：中药视觉识别（描述+匹配，高精准度） =================
app.post('/api/herb-vision', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: '没有图片' })
    const buf = fs.readFileSync(req.file.path)
    const b64 = buf.toString('base64')
    fs.unlinkSync(req.file.path)

    // ---------- 第1步：视觉模型获取外观描述 ----------
    const descMessages = [{
      role: 'user',
      content: [
        {
          type: 'image_url',
          image_url: { url: `data:image/jpeg;base64,${b64}` }
        },
        {
          type: 'text',
          text: '请用一段简洁的中文描述图片中中药材的外观特征，包括颜色、形状、纹理、大小（如果可判断），以及你初步猜测它可能是哪一味药（如有）。不要使用JSON，直接说。'
        }
      ]
    }]

    const descResp = await axios.post(AI_ENDPOINT, {
      model: AI_MODEL_VISION,
      messages: descMessages,
      temperature: 0.1,
      max_tokens: 200
    }, {
      headers: {
        'Authorization': `Bearer ${AI_API_KEY}`,
        'Content-Type': 'application/json'
      }
    })

    const description = descResp.data.choices[0].message.content.trim()
    console.log('👁️ 药材外观描述:', description)

    // ---------- 第2步：文本模型根据描述匹配药名 ----------
    const matchPrompt = `你是一位中药鉴定专家。以下是对一张药材照片的外观描述：
"${description}"

请根据描述，结合中药鉴定学知识，推断最可能的中药材名称（必须是《中国药典》收录的规范名称）。同时给出你的推断依据和可信度（高/中/低）。请用严格的JSON格式返回：
{
  "drugName": "规范的中文药名",
  "analysis": "简要的推断依据（1-2句话）",
  "confidence": "高/中/低",
  "alternatives": ["备选药名1", "备选药名2"]  (如果存在混淆品，列出1-2个；如果没有则空数组)
}
只返回JSON，不要任何其他文字。`

    const matchResp = await axios.post(AI_ENDPOINT, {
      model: AI_MODEL_TEXT,
      messages: [{ role: 'user', content: matchPrompt }],
      temperature: 0.1,
      max_tokens: 300,
      response_format: { type: 'json_object' }
    }, {
      headers: {
        'Authorization': `Bearer ${AI_API_KEY}`,
        'Content-Type': 'application/json'
      }
    })

    let matchResult
    try {
      matchResult = JSON.parse(matchResp.data.choices[0].message.content)
    } catch (_) {
      matchResult = { drugName: '无法识别', confidence: '低', alternatives: [] }
    }

    let drugName = matchResult.drugName || '无法识别'
    let confidence = matchResult.confidence || '低'
    let analysis = matchResult.analysis || ''
    let alternatives = matchResult.alternatives || []

    console.log('🧠 匹配结果:', drugName, '置信度:', confidence)
    if (analysis) console.log('📝 推断依据:', analysis)

    // ---------- 第3步：二次校验（真实药名？） ----------
    if (drugName !== '无法识别') {
      const verifyPrompt = `请确认“${drugName}”是否为《中国药典》收录的中药材正名。如果是，返回{"valid":true}；如果不是，返回{"valid":false,"correction":"正确的正名或其他别名"}。只返回JSON。`
      try {
        const verifyResp = await axios.post(AI_ENDPOINT, {
          model: AI_MODEL_TEXT,
          messages: [{ role: 'user', content: verifyPrompt }],
          temperature: 0,
          max_tokens: 100,
          response_format: { type: 'json_object' }
        }, {
          headers: {
            'Authorization': `Bearer ${AI_API_KEY}`,
            'Content-Type': 'application/json'
          }
        })
        const verifyData = JSON.parse(verifyResp.data.choices[0].message.content)
        if (!verifyData.valid) {
          console.log('⚠️ 校验不通过，视觉推断可能错误，建议:', verifyData.correction)
          // 降低置信度，并附上修正建议
          confidence = '低'
          drugName = verifyData.correction || drugName
        }
      } catch (_) {}
    }

    res.json({
      success: true,
      drugName,
      confidence,
      analysis,
      alternatives,
      description  // 把外观描述也传给前端，方便用户核对
    })

  } catch (e) {
    console.error('❌ 视觉识别失败:', e.response?.data || e.message)
    res.status(500).json({ error: '中药视觉识别失败' })
  }
})

// ================= 接口9：查询单味中药详细信息 =================
app.get('/api/herb-info', async (req, res) => {
  const name = req.query.name
  if (!name) return res.status(400).json({ error: '缺少中药名' })

  if (name === '未知中药' || name === '无法识别') {
    return res.json({
      success: true,
      drugName: name,
      function: '无法识别该中药，请上传更清晰的药材照片',
      property: '',
      warning: '',
      combineGood: '',
      combineBad: ''
    })
  }

  const prompt = `请查询中药“${name}”的性味归经、功效、注意事项、相宜搭配（列举2~3味能增强疗效的中药及简要理由）、相克禁忌（列举2~3味不能与之同用的中药及简要理由）。用严格JSON返回（不要英文双引号，用中文双引号“”，所有内容写在一行）：
{
  "drugName":"${name}",
  "function":"功效",
  "property":"性味归经",
  "warning":"注意事项",
  "combineGood":"相宜搭配：可以增强效果的中药及说明",
  "combineBad":"相克禁忌：不能同用的中药及原因"
}`

  try {
    const resp = await axios.post(AI_ENDPOINT, {
      model: AI_MODEL_TEXT,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      max_tokens: 500,
      response_format: { type: 'json_object' }
    }, {
      headers: {
        'Authorization': `Bearer ${AI_API_KEY}`,
        'Content-Type': 'application/json'
      }
    })

    let aiText = resp.data.choices[0].message.content
    console.log('🌿 中药详情:', aiText)
    let parsed
    try {
      parsed = JSON.parse(aiText)
    } catch (e) {
      aiText = aiText.replace(/[\n\r\t]/g, ' ')
      try {
        parsed = JSON.parse(aiText)
      } catch (e2) {
        parsed = { drugName: name, function: '', property: '', warning: '', combineGood: '', combineBad: '' }
      }
    }
    res.json({ success: true, ...parsed })
  } catch (e) {
    console.error('❌ /api/herb-info 出错:', e)
    res.status(500).json({ error: 'AI 调用失败' })
  }
})

// ================= 接口10：方剂分析 =================
app.get('/api/herb-formula', async (req, res) => {
  const herbs = req.query.herbs
  if (!herbs) return res.status(400).json({ error: '缺少中药名称列表' })

  const prompt = `用户输入了以下中药：${herbs}。请将其视为一首方剂，分析方名、功效、主治、用法、禁忌。用严格JSON返回（不要英文双引号，用中文双引号“”，一行）：
{"formulaName":"方名（如果没有经典方名则自行概括）","function":"功效","indication":"主治","usage":"用法","contraindication":"禁忌"}`

  try {
    const resp = await axios.post(AI_ENDPOINT, {
      model: AI_MODEL_TEXT,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      max_tokens: 500,
      response_format: { type: 'json_object' }
    }, {
      headers: {
        'Authorization': `Bearer ${AI_API_KEY}`,
        'Content-Type': 'application/json'
      }
    })

    let aiText = resp.data.choices[0].message.content
    console.log('🧪 方剂分析:', aiText)
    let parsed
    try {
      parsed = JSON.parse(aiText)
    } catch (e) {
      aiText = aiText.replace(/[\n\r\t]/g, ' ')
      try {
        parsed = JSON.parse(aiText)
      } catch (e2) {
        parsed = { formulaName: '', function: '', indication: '', usage: '', contraindication: '' }
      }
    }
    res.json({ success: true, ...parsed })
  } catch (e) {
    console.error('❌ /api/herb-formula 出错:', e)
    res.status(500).json({ error: 'AI 调用失败' })
  }
})

// ================= 启动校验 =================
getBaiduToken()
  .then(() => console.log('✅ 百度密钥验证通过'))
  .catch(err => console.error('❌ 百度密钥验证失败:', err.message))

app.listen(port, () => {
  console.log(`✅ 后端服务启动成功：http://localhost:${port}`)
})