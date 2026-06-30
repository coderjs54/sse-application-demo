<script setup>
import { ref, computed } from 'vue'
import PlainTextStream from './components/PlainTextStream.vue'
import MarkdownStream from './components/MarkdownStream.vue'

const activeTab = ref('plain')

const componentMap = {
  plain: PlainTextStream,
  markdown: MarkdownStream,
}

const currentComponent = computed(() => componentMap[activeTab.value])

const tabs = [
  { id: 'plain', label: '📝 纯文本模式', desc: '逐字流式显示' },
  { id: 'markdown', label: '📊 Markdown 模式', desc: '实时渲染 Markdown' },
]
</script>

<template>
  <div class="app-container">
    <header class="app-header">
      <h1>🚀 SSE 流式传输示例</h1>
      <p class="subtitle">Server-Sent Events Demo — 体验实时数据推送</p>
    </header>

    <!-- Tab 导航 -->
    <nav class="tab-nav">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        :class="['tab-btn', { active: activeTab === tab.id }]"
        @click="activeTab = tab.id"
      >
        <span class="tab-label">{{ tab.label }}</span>
        <span class="tab-desc">{{ tab.desc }}</span>
      </button>
    </nav>

    <!-- 内容区域 -->
    <main class="app-main">
      <keep-alive>
        <component :is="currentComponent" :key="activeTab" />
      </keep-alive>
    </main>

    <footer class="app-footer">
      <p>基于 HTTP SSE 协议 · 服务端 Express · 前端 Vue 3 + Vite · Markdown 渲染 marked</p>
    </footer>
  </div>
</template>

<style lang="scss" scoped>
.app-container {
  max-width: 900px;
  margin: 0 auto;
  padding: 20px;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
}

.app-header {
  text-align: center;
  margin-bottom: 24px;
}

.app-header h1 {
  font-size: 28px;
  color: #1a1a2e;
  margin-bottom: 6px;
}

.subtitle {
  color: #666;
  font-size: 14px;
}

/* Tab 导航 */
.tab-nav {
  display: flex;
  gap: 4px;
  margin-bottom: 20px;
  background: #f0f2f5;
  border-radius: 12px;
  padding: 4px;
  border: 1px solid #e0e0e0;
}

.tab-btn {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 12px 20px;
  border: none;
  background: transparent;
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.25s;
  color: #888;
}

.tab-btn:hover {
  color: #555;
  background: rgba(102, 126, 234, 0.08);
}

.tab-btn.active {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
  box-shadow: 0 4px 15px rgba(102, 126, 234, 0.4);
}

.tab-label {
  font-size: 15px;
  font-weight: 600;
}

.tab-desc {
  font-size: 11px;
  opacity: 0.75;
}

.tab-btn.active .tab-desc {
  opacity: 0.9;
}

.app-main {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.app-footer {
  text-align: center;
  margin-top: 30px;
  padding: 16px;
  color: #999;
  font-size: 12px;
  border-top: 1px solid #eee;
}
</style>
