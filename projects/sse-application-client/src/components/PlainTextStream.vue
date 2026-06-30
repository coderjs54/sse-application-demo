<script setup>
import { ref, computed, nextTick } from 'vue'

const question = ref('你好，请介绍一下 SSE 是什么')
const streamingText = ref('')
const status = ref('idle') // idle | connecting | streaming | paused | done | error
const charCount = ref(0)
const totalCount = ref(0)
const errorMessage = ref('')
const messageContainer = ref(null)
const sessionId = ref('')

let eventSource = null

function scrollToBottom() {
  nextTick(() => {
    if (messageContainer.value) {
      messageContainer.value.scrollTop = messageContainer.value.scrollHeight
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

  streamingText.value = ''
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
  eventSource = new EventSource(`/api/stream?question=${encodedQuestion}`)

  eventSource.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data)
      switch (data.type) {
        case 'connected':
          sessionId.value = data.sessionId
          status.value = 'streaming'
          break

        case 'chunk':
          streamingText.value += data.char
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
  streamingText.value = ''
  charCount.value = 0
  totalCount.value = 0
  status.value = 'idle'
  errorMessage.value = ''
  sessionId.value = ''
}

const statusText = {
  idle: '等待发送',
  connecting: '正在连接...',
  streaming: '正在接收数据...',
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
      <label class="input-label" for="question">请输入你的问题：</label>
      <div class="input-row">
        <input
          id="question"
          v-model="question"
          class="question-input"
          placeholder="输入你想问的内容..."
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

    <!-- 流式输出区域 -->
    <div ref="messageContainer" class="stream-output">
      <div v-if="status === 'idle'" class="placeholder-text">
        输入问题后点击「发送」，体验 SSE 流式传输效果
      </div>
      <div v-else class="response-content">
        <div class="response-bubble">
          <div class="bubble-header">
            <span class="bubble-avatar">🤖</span>
            <span class="bubble-name">AI 助手</span>
          </div>
          <div class="bubble-text">
            {{ streamingText }}
            <span v-if="status === 'streaming'" class="cursor-blink">|</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
// 导入公共样式
@use '../styles/stream-common.scss' as *;

// ======== PlainText 特有的样式 ========

// 暂停/恢复按钮动画（纯文本模式：绿色脉冲）
.btn-pause,
.btn-resume {
  animation: pulse-btn 1s infinite;
}

@keyframes pulse-btn {
  0%, 100% { box-shadow: 0 0 0 0 rgba(92, 184, 92, 0.4); }
  50% { box-shadow: 0 0 0 6px rgba(92, 184, 92, 0); }
}

// 流式输出区域（深色主题）
.stream-output {
  flex: 1;
  min-height: 300px;
  max-height: 500px;
  overflow-y: auto;
  background: #1a1a2e;
  border-radius: 12px;
  padding: 20px;
}

.placeholder-text {
  padding-top: 120px;
}

// 回复气泡（深色主题独有）
.response-content {
  animation: fadeIn 0.3s ease-in;
}

@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

.response-bubble {
  background: #16213e;
  border-radius: 12px;
  padding: 20px;
  border: 1px solid #0f3460;
}

.bubble-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid #0f3460;
}

.bubble-avatar {
  font-size: 22px;
}

.bubble-name {
  font-weight: 600;
  color: #e94560;
  font-size: 14px;
}

.bubble-text {
  color: #e0e0e0;
  font-size: 15px;
  line-height: 1.8;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
