import express from 'express';
import cors from 'cors';
import crypto from 'crypto';

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());

// ==================== 会话管理 ====================
// 存储所有活跃的 SSE 会话
const sessions = new Map();

/**
 * 创建一个 SSE 流式会话
 * @param {object} res - Express response 对象
 * @param {string} content - 要流式发送的文本内容
 * @param {number} speed - 每个字符的发送间隔 (ms)
 */
function createSSEStream(req, res, content, speed) {
  const sessionId = crypto.randomUUID();
  const chars = content.split('');
  let index = 0;

  // 发送初始连接事件（带上 sessionId）
  res.write(`data: ${JSON.stringify({
    type: 'connected',
    sessionId,
    message: 'SSE 连接已建立',
    total: chars.length,
  })}\n\n`);

  // 启动流式发送的定时器
  let intervalId = setInterval(sendChunk, speed);

  function sendChunk() {
    if (index < chars.length) {
      const char = chars[index];
      res.write(`data: ${JSON.stringify({
        type: 'chunk',
        char,
        index,
        total: chars.length,
      })}\n\n`);
      index++;
    } else {
      // 发送完成，清理
      res.write(`data: ${JSON.stringify({
        type: 'done',
        message: '流式传输完成',
        total: chars.length,
      })}\n\n`);
      clearInterval(intervalId);
      sessions.delete(sessionId);
      res.end();
    }
  }

  // 保存会话信息
  sessions.set(sessionId, {
    res,
    chars,
    index,
    intervalId,
    speed,
    paused: false,
  });

  // 客户端断开时清理
  req.on('close', () => {
    const session = sessions.get(sessionId);
    if (session) {
      clearInterval(session.intervalId);
      sessions.delete(sessionId);
    }
    console.log(`[会话 ${sessionId}] 客户端断开连接`);
  });

  console.log(`[会话 ${sessionId}] 已创建，共 ${chars.length} 个字符`);
}

// ==================== 接口定义 ====================

// 模拟的 AI 回复内容
const mockResponse = `你好！这是一个 SSE（Server-Sent Events）流式传输的示例项目。

SSE 允许服务端主动向客户端推送数据，它是基于 HTTP 的单向通信协议。

与 WebSocket 不同，SSE 更简单、更轻量，非常适合以下场景：
- AI 对话的流式输出
- 实时通知推送
- 股票行情更新
- 日志流式展示

在这个示例中，你可以看到每个字都是逐步出现在屏幕上的，这就是 SSE 的魅力所在。

感谢你的观看，祝你编码愉快！`;

// SSE 流式端点（纯文本）
app.get('/api/stream', (req, res) => {
  const { question } = req.query;
  console.log(`收到请求，问题: "${question}"`);

  // 设置 SSE 响应头
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  createSSEStream(req, res, mockResponse, 50);
});

// 模拟的 Markdown 回复内容
const mockMarkdownResponse = `# SSE 流式传输详解

## 什么是 SSE？

**SSE**（Server-Sent Events）是一种基于 HTTP 的*单向通信协议*，允许服务端主动向客户端推送数据。

---

## 核心特点

| 特性 | SSE | WebSocket |
|------|-----|-----------|
| 通信方向 | 单向（服务端 → 客户端） | 双向 |
| 协议 | HTTP/HTTPS | ws/wss |
| 自动重连 | ✅ 内置支持 | ❌ 需手动实现 |
| 轻量程度 | ⭐⭐⭐ | ⭐⭐ |
| 浏览器支持 | 所有现代浏览器 | 所有现代浏览器 |

---

## 常用事件类型

1. **message** — 默认消息事件
2. **error** — 连接错误处理
3. **custom** — 自定义命名事件

\`\`\`javascript
// 前端创建 SSE 连接
const source = new EventSource('/api/stream');

source.onmessage = (event) => {
  console.log('收到数据:', event.data);
};

source.onerror = (err) => {
  console.error('连接错误:', err);
};
\`\`\`

## 适用场景

> SSE 特别适合 **AI 对话流式输出**、实时通知推送、股票行情更新等场景。

- [x] AI 大模型流式对话
- [x] 实时日志监控
- [x] 进度条更新
- [ ] 实时多人游戏（推荐 WebSocket）

---

## 💡 暂停/恢复功能

你现在可以使用下方的 **暂停** 和 **恢复** 按钮来控制流式传输的节奏。

点击暂停后，服务端会停止推送数据；
点击恢复后，会从暂停的位置继续推送。

---

## 小贴士

- 每条消息以 \`data:\` 开头，以 \`\\n\\n\` 结尾
- 服务端需设置 \`Content-Type: text/event-stream\`
- 可通过 \`id:\` 字段实现断点续传

> **提示**：你正在看到的这段内容，就是通过 SSE 逐字流式传输并实时渲染为 Markdown 格式的。`;

// SSE Markdown 流式端点
app.get('/api/stream-markdown', (req, res) => {
  const { question } = req.query;
  console.log(`[Markdown] 收到请求，问题: "${question}"`);

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  createSSEStream(req, res, mockMarkdownResponse, 30);
});

// ==================== 暂停/恢复控制 ====================

/**
 * POST /api/stream-control
 * 控制指定会话的暂停/恢复
 * Body: { sessionId: string, action: 'pause' | 'resume' }
 */
app.post('/api/stream-control', (req, res) => {
  const { sessionId, action } = req.body;

  if (!sessionId || !action) {
    return res.status(400).json({ error: '缺少 sessionId 或 action 参数' });
  }

  const session = sessions.get(sessionId);
  if (!session) {
    return res.status(404).json({ error: '会话不存在或已结束' });
  }

  if (action === 'pause') {
    if (session.paused) {
      return res.json({ success: true, message: '会话已经处于暂停状态', sessionId });
    }
    clearInterval(session.intervalId);
    session.paused = true;
    console.log(`[会话 ${sessionId}] ⏸️ 已暂停 (进度: ${session.index}/${session.chars.length})`);
    // 通知客户端已暂停
    session.res.write(`data: ${JSON.stringify({
      type: 'paused',
      message: '服务端已暂停推送',
      index: session.index,
      total: session.chars.length,
    })}\n\n`);
    return res.json({ success: true, message: '已暂停', sessionId });
  }

  if (action === 'resume') {
    if (!session.paused) {
      return res.json({ success: true, message: '会话未处于暂停状态', sessionId });
    }
    session.paused = false;

    // 重新启动定时器，从当前 index 继续
    function sendChunk() {
      if (session.index < session.chars.length) {
        const char = session.chars[session.index];
        session.res.write(`data: ${JSON.stringify({
          type: 'chunk',
          char,
          index: session.index,
          total: session.chars.length,
        })}\n\n`);
        session.index++;
      } else {
        session.res.write(`data: ${JSON.stringify({
          type: 'done',
          message: '流式传输完成',
          total: session.chars.length,
        })}\n\n`);
        clearInterval(session.intervalId);
        sessions.delete(sessionId);
        session.res.end();
      }
    }

    session.intervalId = setInterval(sendChunk, session.speed);
    console.log(`[会话 ${sessionId}] ▶️ 已恢复 (进度: ${session.index}/${session.chars.length})`);

    // 通知客户端已恢复
    session.res.write(`data: ${JSON.stringify({
      type: 'resumed',
      message: '服务端已恢复推送',
      index: session.index,
      total: session.chars.length,
    })}\n\n`);

    return res.json({ success: true, message: '已恢复', sessionId });
  }

  return res.status(400).json({ error: `未知的操作: ${action}` });
});

// ==================== 健康检查 ====================

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    activeSessions: sessions.size,
    timestamp: new Date().toISOString(),
  });
});

// ==================== 启动 ====================

app.listen(PORT, () => {
  console.log(`🚀 SSE 服务端已启动: http://localhost:${PORT}`);
  console.log(`📡 SSE 纯文本端点:   http://localhost:${PORT}/api/stream?question=hello`);
  console.log(`📡 SSE Markdown端点:  http://localhost:${PORT}/api/stream-markdown?question=hello`);
  console.log(`🎮 暂停/恢复控制:     POST http://localhost:${PORT}/api/stream-control`);
});
