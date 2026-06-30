# SSE 流式传输示例项目

基于 **Server-Sent Events (SSE)** 协议的流式数据传输演示项目，模拟 AI 对话中逐字输出的效果。采用 pnpm monorepo 架构，前端 Vue 3 + Vite，后端 Express。

## 功能特性

- **纯文本流式模式** — 逐字接收并显示文本，带打字光标闪烁动画
- **Markdown 流式模式** — 实时将流式接收的 Markdown 源码渲染为 HTML，支持标题、表格、代码块、引用等完整 Markdown 语法
- **暂停/恢复控制** — 通过会话管理实现流式传输的暂停与恢复，可按任意节奏控制数据推送
- **实时进度追踪** — 进度条、字符计数、完成百分比
- **Markdown 源码折叠** — 可随时查看原始 Markdown 文本与渲染效果的对比

## 技术栈

| 层级 | 技术 |
|------|------|
| 架构 | pnpm monorepo（workspace） |
| 前端 | Vue 3 + Vite + 原生 EventSource API |
| Markdown 渲染 | marked |
| 后端 | Express + 原生 SSE（`text/event-stream`） |
| 样式 | Scoped CSS（无 UI 框架依赖） |

## 项目结构

```
sse-application-demo/
├── package.json                    # 根配置，统一管理依赖
├── pnpm-workspace.yaml             # workspace 声明（projects/*）
├── pnpm-lock.yaml                  # 统一锁文件
├── README.md
└── projects/
    ├── sse-application-client/     # Vue 3 前端
    │   ├── src/
    │   │   ├── App.vue             # Tab 导航容器
    │   │   ├── main.js             # 入口
    │   │   ├── style.css           # 全局样式
    │   │   └── components/
    │   │       ├── PlainTextStream.vue   # 纯文本流式展示
    │   │       └── MarkdownStream.vue    # Markdown 流式渲染
    │   ├── index.html
    │   └── vite.config.js          # 代理 /api → localhost:3001
    └── sse-application-server/     # Express 后端
        └── src/
            └── index.js            # SSE 端点 + 会话管理 + 暂停/恢复
```

## 快速开始

```bash
# 安装依赖（pnpm 会自动提升到根目录）
pnpm install

# 同时启动前后端
pnpm dev

# 或分别启动
pnpm dev:server   # 后端 → http://localhost:3001
pnpm dev:client   # 前端 → http://localhost:5173
```

启动后打开 `http://localhost:5173`，即可体验纯文本和 Markdown 两种流式传输模式。

## API 端点

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/stream?question=xxx` | SSE 纯文本流式端点（每 50ms 一个字符） |
| GET | `/api/stream-markdown?question=xxx` | SSE Markdown 流式端点（每 30ms 一个字符） |
| POST | `/api/stream-control` | 暂停/恢复控制，body: `{ sessionId, action }` |
| GET | `/api/health` | 健康检查 |

## 技术要点

### SSE 协议规范

服务端通过设置标准 SSE 响应头建立长连接：

```
Content-Type: text/event-stream
Cache-Control: no-cache
Connection: keep-alive
X-Accel-Buffering: no       # 禁用 Nginx 缓冲
```

每条消息遵循 SSE 格式，`data:` 开头，`\n\n` 结尾。本项目在 `data` 中传递 JSON，通过 `type` 字段区分事件类型（`connected` / `chunk` / `paused` / `resumed` / `done`）。

### 会话管理

由于 SSE 是单向协议（服务端 → 客户端），暂停/恢复通过独立的 POST 端点实现：

1. SSE 连接建立时，服务端生成 `sessionId`（`crypto.randomUUID()`），通过 `connected` 事件返回
2. 前端将 `sessionId` 存储在组件状态中
3. 点击暂停 → `POST /api/stream-control { sessionId, action: "pause" }`
4. 服务端 `clearInterval()` 停止推送，保存当前 `index`
5. 点击恢复 → `POST /api/stream-control { sessionId, action: "resume" }`
6. 服务端从断点 `index` 重新启动 `setInterval()`

会话数据存储在 `Map` 中，包含：`res`（长连接引用）、`chars`（字符数组）、`index`（当前进度）、`intervalId`、`speed`、`paused` 状态。客户端断开连接时自动清理。

### 前端流式接收

使用原生 `EventSource` API 建立 SSE 连接：

```javascript
const es = new EventSource('/api/stream?question=hello')

es.onmessage = (event) => {
  const { type, char, index, total } = JSON.parse(event.data)
  // type: connected | chunk | paused | resumed | done
  // ...
}
```

- **纯文本模式**：将 `char` 拼接到 `streamingText` 变量，直接渲染
- **Markdown 模式**：将 `char` 拼接到 `rawText`，通过 `marked.parse()` 实时转为 HTML，使用 `v-html` 渲染

### Monorepo 依赖管理

所有依赖统一声明在根 `package.json`，通过 pnpm workspace 自动提升：

- `dependencies`：运行时依赖（express、cors、vue）
- `devDependencies`：构建/开发工具（vite、sass、marked）
- 子包 `package.json` 仅保留 `scripts`，不独立声明依赖
