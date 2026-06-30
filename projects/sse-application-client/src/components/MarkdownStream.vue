<script setup>
import { ref, computed, nextTick } from 'vue'
import { marked } from 'marked'
import DOMPurify from 'dompurify'

// 配置 marked
marked.setOptions({
  breaks: true,
  gfm: true,
})

const question = ref('请介绍一下 SSE 协议')
const rawText = ref('')
const status = ref('idle') // idle | connecting | streaming | paused | done | error
const charCount = ref(0)
const totalCount = ref(0)
const errorMessage = ref('')
const outputContainer = ref(null)
const sessionId = ref('')

let eventSource = null

// 实时将已接收的原始文本渲染为 HTML（经过安全过滤）
const renderedHtml = computed(() => {
  if (!rawText.value) return ''
  try {
    const rawHtml = marked.parse(rawText.value)
    // DOMPurify 会移除危险标签（script、iframe 等）和事件属性（onerror、onclick 等）
    return DOMPurify.sanitize(rawHtml)
  } catch {
    return rawText.value
  }
})

function scrollToBottom() {
  nextTick(() => {
    if (outputContainer.value) {
      outputContainer.value.scrollTop = outputContainer.value.scrollHeight
    }
  })
}

// 发送控制指令（暂停/恢复）
async function sendControl(action) {
  try {
    const res = await fetch('/api/stream-control', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: sessionId.value, action }),
    })
    const data = await res.json()
    if (!data.success) {
      console.error('控制指令失败:', data.error)
    }
  } catch (err) {
    console.error('发送控制指令出错:', err)
  }
}

function pauseStream() {
  sendControl('pause')
}

function resumeStream() {
  sendControl('resume')
}

function startStream() {
  if (!question.value.trim()) return

  rawText.value = ''
  charCount.value = 0
  totalCount.value = 0
  errorMessage.value = ''
  sessionId.value = ''
  status.value = 'connecting'

  if (eventSource) {
    eventSource.close()
    eventSource = null
  }

  const encodedQuestion = encodeURIComponent(question.value)
  eventSource = new EventSource(`/api/stream-markdown?question=${encodedQuestion}`)

  eventSource.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data)
      switch (data.type) {
        case 'connected':
          sessionId.value = data.sessionId
          status.value = 'streaming'
          break

        case 'chunk':
          rawText.value += data.char
          charCount.value = data.index + 1
          totalCount.value = data.total
          scrollToBottom()
          break

        case 'paused':
          status.value = 'paused'
          charCount.value = data.index
          totalCount.value = data.total
          break

        case 'resumed':
          status.value = 'streaming'
          break

        case 'done':
          status.value = 'done'
          eventSource.close()
          eventSource = null
          break
      }
    } catch (err) {
      console.error('解析 SSE 数据失败:', err)
    }
  }

  eventSource.onerror = () => {
    status.value = 'error'
    errorMessage.value = 'SSE 连接失败，请检查服务端是否已启动'
    if (eventSource) {
      eventSource.close()
      eventSource = null
    }
  }
}

function resetChat() {
  if (eventSource) {
    eventSource.close()
    eventSource = null
  }
  rawText.value = ''
  charCount.value = 0
  totalCount.value = 0
  status.value = 'idle'
  errorMessage.value = ''
  sessionId.value = ''
}

const statusText = {
  idle: '等待发送',
  connecting: '正在连接...',
  streaming: '正在接收并渲染 Markdown...',
  paused: '已暂停 ⏸️ — 点击「继续」恢复',
  done: '传输完成 ✓',
  error: '连接错误 ✗',
}

const statusClass = {
  idle: 'status-idle',
  connecting: 'status-connecting',
  streaming: 'status-streaming',
  paused: 'status-paused',
  done: 'status-done',
  error: 'status-error',
}

const progressPercent = computed(() => {
  if (totalCount.value === 0) return 0
  return Math.round((charCount.value / totalCount.value) * 100)
})
</script>

<template>
  <div class="demo-main">
    <!-- 输入区域 -->
    <div class="input-section">
      <label class="input-label" for="md-question">请输入你的问题：</label>
      <div class="input-row">
        <input
          id="md-question"
          v-model="question"
          class="question-input"
          placeholder="输入问题，AI 将以 Markdown 格式回复..."
          :disabled="status === 'streaming' || status === 'connecting' || status === 'paused'"
          @keyup.enter="startStream"
        />
        <button
          class="btn-send"
          :disabled="status === 'streaming' || status === 'connecting' || status === 'paused' || !question.trim()"
          @click="startStream"
        >
          {{ status === 'done' ? '重新发送' : '发送' }}
        </button>

        <!-- 暂停/恢复按钮 -->
        <button
          v-if="status === 'streaming'"
          class="btn-pause"
          @click="pauseStream"
        >
          ⏸️ 暂停
        </button>
        <button
          v-if="status === 'paused'"
          class="btn-resume"
          @click="resumeStream"
        >
          ▶️ 继续
        </button>

        <button
          v-if="status === 'done' || status === 'error'"
          class="btn-reset"
          @click="resetChat"
        >
          重置
        </button>
      </div>
    </div>

    <!-- 状态栏 -->
    <div class="status-bar">
      <span :class="['status-indicator', statusClass[status]]"></span>
      <span class="status-label">{{ statusText[status] }}</span>
      <span v-if="status === 'streaming' || status === 'done' || status === 'paused'" class="progress-info">
        ({{ charCount }} / {{ totalCount }} 字符 · {{ progressPercent }}%)
      </span>
      <span v-if="status === 'error'" class="error-text">{{ errorMessage }}</span>
    </div>

    <!-- 进度条 -->
    <div v-if="totalCount > 0" class="progress-bar-wrapper">
      <div class="progress-bar">
        <div
          class="progress-fill"
          :style="{ width: progressPercent + '%' }"
          :class="{ 'progress-done': status === 'done', 'progress-paused': status === 'paused' }"
        ></div>
      </div>
    </div>

    <!-- Markdown 渲染输出区域 -->
    <div ref="outputContainer" class="stream-output md-output">
      <div v-if="status === 'idle'" class="placeholder-text">
        输入问题后点击「发送」，Markdown 内容将实时渲染
      </div>
      <div v-else class="md-content-wrapper">
        <!-- 原始 Markdown 源码（可折叠） -->
        <details v-if="rawText" class="raw-source">
          <summary class="raw-summary">📝 查看 Markdown 源码</summary>
          <pre class="raw-code">{{ rawText }}<span v-if="status === 'streaming'" class="cursor-blink">|</span></pre>
        </details>

        <!-- 渲染后的 Markdown -->
        <div class="md-rendered">
          <div class="md-header-bar">
            <span class="md-badge">Markdown 渲染预览</span>
            <span v-if="status === 'streaming'" class="streaming-tag">⚡ 实时渲染中</span>
            <span v-if="status === 'paused'" class="paused-tag">⏸️ 已暂停</span>
          </div>
          <div
            class="markdown-body"
            v-html="renderedHtml"
          ></div>
          <!-- <span v-if="status === 'streaming' && !rawText.endsWith('\n')" class="inline-cursor">|</span> -->
        </div>
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
// 导入公共样式
@use '../styles/stream-common.scss' as *;

// 覆盖进度条颜色（Markdown 模式使用紫色系）
.progress-fill {
  background: linear-gradient(90deg, #667eea, #5cb85c);
}
.progress-paused {
  background: linear-gradient(90deg, #667eea, #f0ad4e);
}

// ======== Markdown 特有的样式 ========

// 暂停按钮动画（Markdown 模式：橙色脉冲）
.btn-pause {
  animation: pulse-btn-pause 1s infinite;
}

@keyframes pulse-btn-pause {
  0%, 100% { box-shadow: 0 0 0 0 rgba(240, 173, 78, 0.4); }
  50% { box-shadow: 0 0 0 6px rgba(240, 173, 78, 0); }
}

// 恢复按钮动画（Markdown 模式：绿色脉冲）
.btn-resume {
  animation: pulse-btn-resume 1s infinite;
}

@keyframes pulse-btn-resume {
  0%, 100% { box-shadow: 0 0 0 0 rgba(92, 184, 92, 0.4); }
  50% { box-shadow: 0 0 0 6px rgba(92, 184, 92, 0); }
}

// 流式输出区域（浅色主题）
.stream-output {
  flex: 1;
  min-height: 300px;
  max-height: 600px;
  overflow-y: auto;
  background: #fff;
  border-radius: 12px;
  border: 1px solid #e0e0e0;
  padding: 0;
}

.md-output {
  background: #fff;
}

.placeholder-text {
  padding-top: 160px;
}

.md-content-wrapper {
  padding: 20px;
}

// 原始源码折叠区域
.raw-source {
  margin-bottom: 20px;
  border: 1px solid #e0e0e0;
  border-radius: 8px;
  overflow: hidden;
}

.raw-summary {
  padding: 10px 16px;
  background: #f0f2f5;
  cursor: pointer;
  font-size: 14px;
  font-weight: 500;
  color: #555;
  user-select: none;

  &:hover {
    background: #e8eaed;
  }
}

.raw-code {
  margin: 0;
  padding: 16px;
  background: #1a1a2e;
  color: #e0e0e0;
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
}

// Markdown 渲染预览
.md-rendered {
  border: 1px solid #e0e0e0;
  border-radius: 8px;
  overflow: hidden;
}

.md-header-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 16px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}

.md-badge {
  color: #fff;
  font-size: 13px;
  font-weight: 600;
}

.streaming-tag {
  color: #ffd700;
  font-size: 12px;
  font-weight: 500;
  animation: pulse 1.5s infinite;
}

.paused-tag {
  color: #f0ad4e;
  font-size: 12px;
  font-weight: 500;
}

// Markdown 内容样式
.markdown-body {
  padding: 24px;
  color: #333;
  font-size: 15px;
  line-height: 1.8;

  :deep(h1) {
    font-size: 28px;
    font-weight: 700;
    color: #1a1a2e;
    margin: 0 0 8px;
    padding-bottom: 8px;
    border-bottom: 2px solid #667eea;
  }

  :deep(h2) {
    font-size: 22px;
    font-weight: 600;
    color: #333;
    margin: 24px 0 12px;
    padding-left: 12px;
    border-left: 4px solid #667eea;
  }

  :deep(h3) {
    font-size: 18px;
    font-weight: 600;
    color: #444;
    margin: 20px 0 10px;
  }

  :deep(h4) {
    font-size: 16px;
    font-weight: 600;
    color: #555;
    margin: 16px 0 8px;
  }

  :deep(p) {
    margin: 8px 0;
  }

  :deep(strong) {
    color: #1a1a2e;
    font-weight: 700;
  }

  :deep(em) {
    color: #764ba2;
  }

  :deep(a) {
    color: #4a90d9;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }

  // 表格
  :deep(table) {
    width: 100%;
    border-collapse: collapse;
    margin: 16px 0;
    font-size: 14px;
  }

  :deep(th) {
    background: #667eea;
    color: #fff;
    padding: 10px 14px;
    text-align: left;
    font-weight: 600;
  }

  :deep(td) {
    padding: 10px 14px;
    border-bottom: 1px solid #eee;
  }

  :deep(tr:hover td) {
    background: #f8f9ff;
  }

  // 代码块
  :deep(pre) {
    background: #1a1a2e;
    border-radius: 8px;
    padding: 16px 20px;
    overflow-x: auto;
    margin: 16px 0;

    code {
      background: transparent;
      color: #e0e0e0;
      font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
      font-size: 13px;
      line-height: 1.6;
      padding: 0;
    }
  }

  :deep(code) {
    background: #f0f0f5;
    color: #e94560;
    padding: 2px 6px;
    border-radius: 4px;
    font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
    font-size: 13px;
  }

  // 列表
  :deep(ul),
  :deep(ol) {
    padding-left: 24px;
    margin: 8px 0;
  }

  :deep(li) {
    margin: 4px 0;

    input[type="checkbox"] {
      margin-right: 8px;
    }
  }

  // 引用
  :deep(blockquote) {
    margin: 12px 0;
    padding: 12px 20px;
    background: #f0f2ff;
    border-left: 4px solid #667eea;
    color: #555;
    border-radius: 0 8px 8px 0;

    p {
      margin: 4px 0;
    }
  }

  // 分割线
  :deep(hr) {
    border: none;
    border-top: 2px dashed #e0e0e0;
    margin: 20px 0;
  }
}

// Markdown 内联光标
.inline-cursor {
  color: #667eea;
  font-weight: bold;
  font-size: 18px;
  animation: blink 0.5s infinite;
}
</style>
