/* ══════════════════════════════════════════════════
   LearnLoop — Shared JavaScript
   Include this on every page BEFORE page-specific JS.
   ══════════════════════════════════════════════════ */

/* ── Groq Config ── */
const GROQ_MODELS = ['qwen/qwen3.8-27b', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b'];
const GROQ_URL    = 'https://api.groq.com/openai/v1/chat/completions';

function getStoredGroqKey() {
  return (localStorage.getItem('GROQ_API_KEY') || '').trim();
}

/* ── Groq API Helper ── */
async function callGroq(messages, temperature = 0.7, maxTokens = 1800) {
  let lastError = null;
  const isHttp = location.protocol === 'http:' || location.protocol === 'https:';
  const storedKey = getStoredGroqKey();

  for (const model of GROQ_MODELS) {
    try {
      let res;
      if (isHttp && !storedKey) {
        // Use local server.py proxy which reads GROQ_API_KEY from .env
        res = await fetch('/api/groq', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, messages, temperature, max_tokens: maxTokens })
        });
      } else if (storedKey) {
        res = await fetch(GROQ_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + storedKey },
          body: JSON.stringify({ model, messages, temperature, max_tokens: maxTokens })
        });
      } else {
        throw new Error('API key not configured. Start the app with "python server.py" (uses .env) or set a key in Preferences → API Settings.');
      }

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error?.message || 'API request failed');
      }
      const data = await res.json();
      return data.choices[0].message.content.trim();
    } catch (e) { lastError = e; }
  }
  throw lastError || new Error('All models failed');
}

/* ── Utilities ── */
function getTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
function escapeHtml(str) {
  return String(str)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>')
    .replace(/\n/g,'<br>');
}
function $(sel, ctx) { return (ctx||document).querySelector(sel); }
function $$(sel, ctx) { return [...(ctx||document).querySelectorAll(sel)]; }

/* ── Toast ── */
function showToast(msg, type = 'info', dur = 3000) {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }
  const t = document.createElement('div');
  t.className = 'toast ' + type;
  const icons = { success:'✅', error:'❌', info:'ℹ️', warning:'⚠️' };
  t.innerHTML = `<span>${icons[type]||'ℹ️'}</span><span>${msg}</span>`;
  container.appendChild(t);
  setTimeout(() => { t.style.opacity='0'; t.style.transition='opacity .3s'; setTimeout(()=>t.remove(),300); }, dur);
}

/* ════════════════ AI WIDGET ════════════════ */
function injectAIWidget() {
  const chatHistory = [
    { role: 'system', content: 'You are LearnLoop AI, a friendly and knowledgeable study assistant. Help students understand concepts clearly and concisely. Use simple language, examples, and encourage active recall. Keep responses focused and not too long.' }
  ];

  const widgetHTML = `
    <button id="ai-fab" onclick="toggleAIPanel()" title="Open AI Assistant">🤖</button>

    <div id="ai-panel">
      <div class="ai-header">
        <div class="ai-avatar">🤖</div>
        <div class="ai-header-info">
          <div class="ai-name">LearnLoop AI</div>
          <div class="ai-status">Online</div>
        </div>
        <button class="ai-close" onclick="toggleAIPanel()">✕</button>
      </div>

      <div class="ai-tabs">
        <div class="ai-tab active" onclick="switchAITab('chat',this)">💬 Chat</div>
        <div class="ai-tab" onclick="switchAITab('quiz',this)">🧠 Generate Quiz</div>
      </div>

      <!-- Chat Tab -->
      <div class="ai-tab-content active" id="ai-tab-chat">
        <div class="ai-messages" id="ai-messages">
          <div class="msg bot">
            <div class="msg-avatar">🤖</div>
            <div>
              <div class="msg-bubble">Hi! I'm your LearnLoop AI. Ask me anything about your studies, or switch to <strong>Generate Quiz</strong> to create questions on any topic! 🎓</div>
              <div class="msg-time">${getTime()}</div>
            </div>
          </div>
        </div>
        <div class="ai-input-row">
          <textarea class="ai-input" id="ai-chat-input" rows="1"
            placeholder="Ask anything about your studies…"
            onkeydown="handleAIChatKey(event)"></textarea>
          <button class="ai-send" id="ai-chat-send" onclick="sendAIChat()">➤</button>
        </div>
      </div>

      <!-- Quiz Tab -->
      <div class="ai-tab-content" id="ai-tab-quiz">
        <div class="quiz-panel" id="ai-quiz-panel">
          <div class="form-group">
            <label class="form-label">Topic / Subject</label>
            <input class="form-input" id="ai-quiz-topic" type="text" placeholder="e.g. Photosynthesis, Newton's Laws…" />
          </div>
          <div class="form-group">
            <label class="form-label">Difficulty</label>
            <select class="form-select" id="ai-quiz-difficulty">
              <option value="Easy">Easy — Recall &amp; Basics</option>
              <option value="Medium" selected>Medium — Apply &amp; Analyse</option>
              <option value="Hard">Hard — Design &amp; Evaluate</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Number of Questions</label>
            <select class="form-select" id="ai-quiz-count">
              <option value="3">3 Questions — Quick Drill</option>
              <option value="5" selected>5 Questions — Standard</option>
              <option value="10">10 Questions — Full Quiz</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Question Type</label>
            <select class="form-select" id="ai-quiz-type">
              <option value="short answer">Short Answer</option>
              <option value="multiple choice">Multiple Choice</option>
              <option value="true/false">True / False</option>
              <option value="mixed">Mixed Types</option>
            </select>
          </div>
          <button class="btn btn-primary btn-full" id="ai-gen-btn" onclick="generateAIQuiz()">
            ✨ Generate Quiz
          </button>
          <div id="ai-quiz-output"></div>
        </div>
      </div>
    </div>`;

  document.body.insertAdjacentHTML('beforeend', widgetHTML);

  /* ── Chat Logic ── */
  window.toggleAIPanel = function() {
    const panel = document.getElementById('ai-panel');
    panel.classList.toggle('open');
    if (panel.classList.contains('open')) document.getElementById('ai-chat-input').focus();
  };

  window.switchAITab = function(name, el) {
    $$('.ai-tab').forEach(t => t.classList.remove('active'));
    $$('.ai-tab-content').forEach(t => t.classList.remove('active'));
    el.classList.add('active');
    document.getElementById('ai-tab-' + name).classList.add('active');
  };

  window.openAIQuizFor = function(subject) {
    const panel = document.getElementById('ai-panel');
    if (!panel.classList.contains('open')) panel.classList.add('open');
    $$('.ai-tab')[1].click();
    document.getElementById('ai-quiz-topic').value = subject;
  };

  function appendAIMsg(role, text) {
    const box = document.getElementById('ai-messages');
    const div = document.createElement('div');
    div.className = 'msg ' + role;
    const escaped = escapeHtml(text);
    div.innerHTML = role === 'bot'
      ? `<div class="msg-avatar">🤖</div><div><div class="msg-bubble">${escaped}</div><div class="msg-time">${getTime()}</div></div>`
      : `<div><div class="msg-bubble">${escaped}</div><div class="msg-time" style="text-align:right">${getTime()}</div></div><div class="msg-avatar" style="background:linear-gradient(135deg,#4a90ff,#0066cc)">👤</div>`;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  function showTyping() {
    const box = document.getElementById('ai-messages');
    const div = document.createElement('div');
    div.className = 'msg bot'; div.id = 'ai-typing';
    div.innerHTML = `<div class="msg-avatar">🤖</div><div class="typing-indicator"><span></span><span></span><span></span></div>`;
    box.appendChild(div); box.scrollTop = box.scrollHeight;
  }
  function removeTyping() { const t = document.getElementById('ai-typing'); if(t) t.remove(); }

  window.sendAIChat = async function() {
    const input = document.getElementById('ai-chat-input');
    const sendBtn = document.getElementById('ai-chat-send');
    const text = input.value.trim();
    if (!text) return;
    appendAIMsg('user', text);
    chatHistory.push({ role:'user', content:text });
    input.value = ''; input.style.height = 'auto';
    sendBtn.disabled = true; showTyping();
    try {
      const reply = await callGroq(chatHistory);
      removeTyping(); appendAIMsg('bot', reply);
      chatHistory.push({ role:'assistant', content:reply });
    } catch(e) { removeTyping(); appendAIMsg('bot', '⚠️ Error: ' + e.message); }
    finally { sendBtn.disabled = false; input.focus(); }
  };

  window.handleAIChatKey = function(e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendAIChat(); }
    const t = e.target; t.style.height = 'auto';
    t.style.height = Math.min(t.scrollHeight, 100) + 'px';
  };

  /* ── Quiz Generator Logic ── */
  window.generateAIQuiz = async function() {
    const topic = document.getElementById('ai-quiz-topic').value.trim();
    const difficulty = document.getElementById('ai-quiz-difficulty').value;
    const count = document.getElementById('ai-quiz-count').value;
    const type = document.getElementById('ai-quiz-type').value;
    const btn = document.getElementById('ai-gen-btn');
    const output = document.getElementById('ai-quiz-output');
    if (!topic) { showToast('Please enter a topic first.', 'error'); return; }

    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Generating…';
    output.innerHTML = '';

    const prompt = `Generate exactly ${count} ${type} questions about "${topic}" at ${difficulty} difficulty.
Return ONLY valid JSON (no markdown):
{"questions":[{"question":"...","answer":"...","type":"${type}","difficulty":"${difficulty}"}]}
For MCQ include A) B) C) D) in question and correct answer in answer field.
For T/F state claim then explain in answer.`;

    try {
      const raw = await callGroq([
        { role:'system', content:'You are a quiz generator. Reply with valid JSON only.' },
        { role:'user', content:prompt }
      ], 0.6);
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error('No JSON in response');
      const data = JSON.parse(jsonMatch[0]);
      if (!data.questions?.length) throw new Error('Invalid format');

      const diffColor = { Easy:'var(--success)', Medium:'var(--warning)', Hard:'var(--danger)' };
      let html = `<div class="card mt-8" style="padding:14px 16px">
        <div class="flex-row"><span style="font-size:13px;color:var(--text-secondary)">${topic}</span>
        <span class="badge badge-blue ml-auto">${difficulty}</span></div>
        <div style="font-size:13px;font-weight:600;margin-top:4px">${data.questions.length} questions</div>
      </div><div style="display:flex;flex-direction:column;gap:12px;margin-top:8px">`;

      data.questions.forEach((q, i) => {
        const id = 'aiq-'+i;
        html += `<div class="quiz-question-card">
          <div class="quiz-q-header">
            <div class="q-num">${i+1}</div>
            <span style="font-size:11px;color:var(--text-secondary)">${q.type||type}</span>
            <span class="ml-auto" style="font-size:11px;color:${diffColor[q.difficulty]||'var(--text-muted)'}">${q.difficulty||difficulty}</span>
          </div>
          <div class="q-text">${escapeHtml(q.question)}</div>
          <button class="btn-show-answer" onclick="revealAIAnswer('${id}',this)">👁 Show Answer</button>
          <div class="q-answer" id="${id}">${escapeHtml(q.answer)}</div>
        </div>`;
      });
      html += '</div>';
      output.innerHTML = html;
      output.scrollIntoView({ behavior:'smooth', block:'nearest' });
    } catch(e) {
      output.innerHTML = `<p class="text-danger text-sm mt-8">⚠️ ${e.message.includes('JSON') ? 'Failed to parse. Try again.' : e.message}</p>`;
    } finally {
      btn.disabled = false;
      btn.innerHTML = '✨ Generate Quiz';
    }
  };

  window.revealAIAnswer = function(id, btn) {
    const el = document.getElementById(id);
    el.classList.toggle('visible');
    btn.textContent = el.classList.contains('visible') ? '🙈 Hide Answer' : '👁 Show Answer';
  };
}

/* ════════════════ NAV HIGHLIGHT ════════════════ */
function initNav() {
  const page = location.pathname.split('/').pop() || 'index.html';
  $$('.nav-item[data-page]').forEach(item => {
    if (item.dataset.page === page) item.classList.add('active');
  });
}

/* ════════════════ INIT ════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  injectAIWidget();
  initNav();
});

