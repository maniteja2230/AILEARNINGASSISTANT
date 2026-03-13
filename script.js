// ─── STATE ───
let state = {
  topic: "", audience: "", depth: "", subject: "", language: "English",
  slides: [], slidesRaw: "", quiz: [], chatHistory: []
};

// ─── HELPERS ───
function setTopic(t) { document.getElementById("topicInput").value = t; }

function updateLang() {
  const lang = document.getElementById("language").value;
  state.language = lang;
  document.getElementById("langDisplay").textContent = `🌐 ${lang}`;
}

function showLoader() { document.getElementById("loader").classList.remove("hidden"); }
function hideLoader() { document.getElementById("loader").classList.add("hidden"); }

function switchTab(tab, el) {
  document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
  document.querySelectorAll(".tab-content").forEach(t => t.classList.remove("active"));
  el.classList.add("active");
  document.getElementById(`tab-${tab}`).classList.add("active");
}

// ─── VOICE INPUT ───
function startVoice() {
  if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
    alert("Voice input not supported in this browser. Try Chrome!");
    return;
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const recognition = new SR();
  recognition.lang = "en-US";
  recognition.interimResults = false;

  const btn = document.getElementById("voiceBtn");
  btn.classList.add("listening");
  btn.textContent = "🔴";

  recognition.onresult = (e) => {
    document.getElementById("topicInput").value = e.results[0][0].transcript;
    btn.classList.remove("listening");
    btn.textContent = "🎤";
  };

  recognition.onerror = () => {
    btn.classList.remove("listening");
    btn.textContent = "🎤";
  };

  recognition.onend = () => {
    btn.classList.remove("listening");
    btn.textContent = "🎤";
  };

  recognition.start();
}

function startVoiceDoubt() {
  if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
    alert("Voice input not supported. Try Chrome!");
    return;
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const recognition = new SR();
  recognition.lang = "en-US";
  recognition.interimResults = false;

  recognition.onresult = (e) => {
    document.getElementById("doubtInput").value = e.results[0][0].transcript;
  };

  recognition.start();
}

// ─── GENERATE LESSON ───
async function generateLesson() {
  const topic = document.getElementById("topicInput").value.trim();
  if (!topic) { alert("Please enter a topic!"); return; }

  state.topic = topic;
  state.audience = document.getElementById("audience").value;
  state.depth = document.getElementById("depth").value;
  state.subject = document.getElementById("subject").value;
  state.language = document.getElementById("language").value;
  state.chatHistory = [];

  showLoader();

  try {
    const res = await fetch("/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        topic: state.topic,
        audience: state.audience,
        depth: state.depth,
        subject: state.subject,
        language: state.language
      })
    });

    const data = await res.json();
    state.slides = data.slides;
    state.slidesRaw = data.slides_raw;
    state.quiz = data.quiz;

    hideLoader();
    renderLesson();

  } catch(err) {
    hideLoader();
    alert("Error generating lesson. Check your API key and try again.");
  }
}

// ─── RENDER LESSON ───
function renderLesson() {
  // Show lesson section
  document.getElementById("heroSection").style.marginBottom = "0";
  document.getElementById("lessonSection").classList.remove("hidden");
  document.getElementById("lessonSection").scrollIntoView({ behavior: "smooth" });

  // Meta
  document.getElementById("lessonTitle").textContent = state.topic;
  document.getElementById("metaAudience").textContent = `👤 ${state.audience}`;
  document.getElementById("metaDepth").textContent = `🎯 ${state.depth}`;
  document.getElementById("metaLang").textContent = `🌍 ${state.language}`;

  // Reset tabs
  document.querySelectorAll(".tab").forEach((t, i) => t.classList.toggle("active", i === 0));
  document.querySelectorAll(".tab-content").forEach((t, i) => t.classList.toggle("active", i === 0));

  // Reset chat
  document.getElementById("chatMessages").innerHTML = "";
  state.chatHistory = [];

  renderSlides();
  renderQuiz();
}

// ─── RENDER SLIDES ───
function renderSlides() {
  const grid = document.getElementById("slidesGrid");
  grid.innerHTML = "";

  state.slides.forEach((slide, i) => {
    const card = document.createElement("div");
    card.className = "slide-card";
    card.style.animationDelay = `${i * 0.08}s`;

    const titleClean = slide.title.replace(/SLIDE \d+:\s*/, "");

    card.innerHTML = `
      <div class="slide-card-header">
        <div class="slide-num">${i + 1}</div>
        <div class="slide-title">${titleClean}</div>
      </div>
      <div class="slide-body">
        ${slide.points.map(p => `
          <div class="slide-point">
            <div class="dot"></div>
            <span>${p}</span>
          </div>
        `).join("")}
        ${slide.summary ? `<div class="slide-summary">💡 ${slide.summary}</div>` : ""}
        <button class="slide-doubt-btn" onclick="toggleDoubt(${i})">❓ Ask a doubt about this slide</button>
        <div class="slide-doubt-area" id="doubt-area-${i}">
          <input type="text" id="doubt-input-${i}" placeholder="Your doubt about this slide..." onkeydown="if(event.key==='Enter') askSlideDoubt(${i})" />
          <button class="ask-btn" onclick="askSlideDoubt(${i})">Get Answer</button>
          <div id="doubt-answer-${i}"></div>
        </div>
      </div>
    `;
    grid.appendChild(card);
  });
}

// ─── SLIDE DOUBT ───
function toggleDoubt(i) {
  const area = document.getElementById(`doubt-area-${i}`);
  area.classList.toggle("open");
  if (area.classList.contains("open")) {
    document.getElementById(`doubt-input-${i}`).focus();
  }
}

async function askSlideDoubt(i) {
  const input = document.getElementById(`doubt-input-${i}`);
  const question = input.value.trim();
  if (!question) return;

  const answerEl = document.getElementById(`doubt-answer-${i}`);
  answerEl.innerHTML = `<div class="doubt-answer">⟳ Thinking...</div>`;

  try {
    const res = await fetch("/doubt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question,
        topic: state.topic,
        context: `${state.slides[i].title}: ${state.slides[i].points.join(". ")}`,
        audience: state.audience,
        depth: state.depth,
        subject: state.subject,
        language: state.language
      })
    });
    const data = await res.json();
    answerEl.innerHTML = `<div class="doubt-answer">🤖 ${data.answer}</div>`;
  } catch(err) {
    answerEl.innerHTML = `<div class="doubt-answer" style="color:var(--danger)">Error. Try again.</div>`;
  }
}

// ─── RENDER QUIZ ───
function renderQuiz() {
  const container = document.getElementById("quizContainer");
  container.innerHTML = "";
  document.getElementById("quizResult").innerHTML = "";

  state.quiz.forEach((q, qi) => {
    const div = document.createElement("div");
    div.className = "quiz-question";
    div.style.animationDelay = `${qi * 0.08}s`;
    div.innerHTML = `
      <div class="quiz-q-text">${q.question}</div>
      ${q.options.map((opt, oi) => `
        <div class="quiz-option" id="opt-${qi}-${oi}" onclick="selectOption(${qi}, ${oi}, '${opt.charAt(0)}')">
          ${opt}
        </div>
      `).join("")}
      <div id="explanation-${qi}" style="display:none; margin-top:10px; font-size:13px; color:var(--muted); padding:10px; background:rgba(124,106,247,0.06); border-radius:8px;">
        📌 ${q.explanation}
      </div>
    `;
    container.appendChild(div);
  });
}

let userAnswers = {};

function selectOption(qi, oi, letter) {
  // Deselect all options for this question
  state.quiz[qi].options.forEach((_, idx) => {
    document.getElementById(`opt-${qi}-${idx}`).classList.remove("selected");
  });
  document.getElementById(`opt-${qi}-${oi}`).classList.add("selected");
  userAnswers[qi] = letter;
}

function submitQuiz() {
  let score = 0;
  state.quiz.forEach((q, qi) => {
    const correct = q.answer.trim().charAt(0);
    const userAns = userAnswers[qi];

    q.options.forEach((opt, oi) => {
      const el = document.getElementById(`opt-${qi}-${oi}`);
      el.style.pointerEvents = "none";
      if (opt.charAt(0) === correct) {
        el.classList.remove("selected");
        el.classList.add("correct");
      } else if (opt.charAt(0) === userAns && userAns !== correct) {
        el.classList.remove("selected");
        el.classList.add("wrong");
      }
    });

    if (userAns === correct) score++;
    document.getElementById(`explanation-${qi}`).style.display = "block";
  });

  const pct = Math.round((score / state.quiz.length) * 100);
  document.getElementById("quizResult").innerHTML = `
    <div class="quiz-result">
      <div class="quiz-score">${score}/${state.quiz.length}</div>
      <div style="font-size:16px; color:var(--muted); margin-top:8px;">${pct}% Score</div>
      <div style="font-size:14px; margin-top:12px; color:var(--text);">
        ${pct >= 80 ? "🎉 Excellent! You've mastered this topic!" :
          pct >= 60 ? "👍 Good job! Review the explanations above." :
          "📚 Keep learning! Go through the slides again."}
      </div>
    </div>
  `;
  document.getElementById("quizResult").scrollIntoView({ behavior: "smooth" });
}

// ─── DOUBT CHAT ───
async function sendDoubt() {
  const input = document.getElementById("doubtInput");
  const question = input.value.trim();
  if (!question) return;

  input.value = "";
  appendChat("user", question);
  state.chatHistory.push({ role: "user", content: question });

  // Typing indicator
  const typing = document.createElement("div");
  typing.className = "chat-bubble assistant";
  typing.id = "typing";
  typing.innerHTML = `
    <div class="bubble-label">LearnAI</div>
    <div class="typing"><span></span><span></span><span></span></div>
  `;
  document.getElementById("chatMessages").appendChild(typing);
  document.getElementById("chatMessages").scrollTop = 99999;

  try {
    const res = await fetch("/doubt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question,
        topic: state.topic,
        context: state.slidesRaw,
        audience: state.audience,
        depth: state.depth,
        subject: state.subject,
        language: state.language
      })
    });
    const data = await res.json();
    document.getElementById("typing")?.remove();
    appendChat("assistant", data.answer);
    state.chatHistory.push({ role: "assistant", content: data.answer });
  } catch(err) {
    document.getElementById("typing")?.remove();
    appendChat("assistant", "⚠️ Error. Please try again.");
  }
}

function appendChat(role, text) {
  const el = document.createElement("div");
  el.className = `chat-bubble ${role}`;
  el.innerHTML = `
    <div class="bubble-label">${role === "user" ? "You" : "LearnAI"}</div>
    <div class="bubble-inner">${text.replace(/\n/g, "<br>")}</div>
  `;
  document.getElementById("chatMessages").appendChild(el);
  document.getElementById("chatMessages").scrollTop = 99999;
}

// ─── PDF DOWNLOAD ───
async function downloadPDF() {
  const btn = document.querySelector(".pdf-btn");
  btn.textContent = "⟳ Generating...";
  btn.disabled = true;

  try {
    const res = await fetch("/pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        topic: state.topic,
        audience: state.audience,
        depth: state.depth,
        slides: state.slides
      })
    });

    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${state.topic.replace(/ /g, "_")}_lesson.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  } catch(err) {
    alert("PDF generation failed. Try again.");
  }

  btn.textContent = "📥 Download PDF";
  btn.disabled = false;
}