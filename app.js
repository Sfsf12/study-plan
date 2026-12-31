/* =========================================================
 * 学习计划清单 —— 纯前端逻辑
 * 数据保存在浏览器 localStorage，无需服务器和数据库
 * ========================================================= */

const STORAGE_KEY = "study-plan-tasks-v1";

/** @type {Array<{id:number,title:string,subject:string,priority:string,due:string,completed:boolean,createdAt:number}>} */
let tasks = loadTasks();
let currentFilter = "all";   // all | active | done
let currentSubject = "all";  // all 或具体科目
let keyword = "";

/* ---------- DOM 元素 ---------- */
const form = document.getElementById("taskForm");
const titleInput = document.getElementById("titleInput");
const subjectInput = document.getElementById("subjectInput");
const prioritySelect = document.getElementById("prioritySelect");
const dueInput = document.getElementById("dueInput");
const titleError = document.getElementById("titleError");
const sampleBtn = document.getElementById("sampleBtn");

const taskList = document.getElementById("taskList");
const emptyState = document.getElementById("emptyState");
const emptyText = document.getElementById("emptyText");
const filterTabs = document.getElementById("filterTabs");
const subjectFilter = document.getElementById("subjectFilter");
const subjectList = document.getElementById("subjectList");
const searchInput = document.getElementById("searchInput");
const clearDoneBtn = document.getElementById("clearDoneBtn");

const statTotal = document.getElementById("statTotal");
const statActive = document.getElementById("statActive");
const statDone = document.getElementById("statDone");
const percentText = document.getElementById("percentText");
const ringFg = document.getElementById("ringFg");
const todayText = document.getElementById("todayText");
const toastEl = document.getElementById("toast");

const RING_LENGTH = 2 * Math.PI * 52; // 进度环周长

/* ---------- 数据读写 ---------- */
function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.warn("读取本地数据失败：", e);
    return [];
  }
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function nextId() {
  return tasks.length ? Math.max(...tasks.map(t => t.id)) + 1 : 1;
}

/* ---------- 工具函数 ---------- */
function todayStr() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function formatDue(due) {
  if (!due) return { text: "", cls: "" };
  const today = todayStr();
  const d = new Date(due + "T00:00:00");
  const text = `${d.getMonth() + 1}月${d.getDate()}日截止`;
  if (due < today) return { text: `已逾期 · ${text}`, cls: "overdue" };
  if (due === today) return { text: "今天截止", cls: "today" };
  return { text, cls: "" };
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

let toastTimer = null;
function showToast(msg, isError = false) {
  toastEl.textContent = msg;
  toastEl.className = "toast show" + (isError ? " error" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.className = "toast";
  }, 2200);
}

/* ---------- 示例数据（均为虚构） ---------- */
function buildSampleTasks() {
  const offsetDate = (offset) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${m}-${day}`;
  };
  const now = Date.now();
  return [
    { id: nextId(), title: "完成高等数学第三章课后习题", subject: "高等数学", priority: "高", due: offsetDate(0), completed: false, createdAt: now - 5000 },
    { id: nextId(), title: "背诵英语 Unit 5 单词 30 个", subject: "大学英语", priority: "中", due: offsetDate(1), completed: false, createdAt: now - 4000 },
    { id: nextId(), title: "修改学习计划网页并部署上线", subject: "低代码开发", priority: "高", due: offsetDate(2), completed: false, createdAt: now - 3000 },
    { id: nextId(), title: "整理计算机基础课堂笔记", subject: "计算机基础", priority: "低", due: offsetDate(4), completed: true, createdAt: now - 2000 },
    { id: nextId(), title: "预习下周一的线性代数内容", subject: "线性代数", priority: "中", due: offsetDate(6), completed: false, createdAt: now - 1000 }
  ];
}

/* ---------- 渲染 ---------- */
function getVisibleTasks() {
  const kw = keyword.trim().toLowerCase();
  return tasks
    .filter(t => {
      if (currentFilter === "active" && t.completed) return false;
      if (currentFilter === "done" && !t.completed) return false;
      if (currentSubject !== "all" && t.subject !== currentSubject) return false;
      if (kw && !(t.title.toLowerCase().includes(kw) || (t.subject || "").toLowerCase().includes(kw))) return false;
      return true;
    })
    .sort((a, b) => {
      // 未完成在前；高优先级在前；创建时间新的在前
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      const pOrder = { "高": 0, "中": 1, "低": 2 };
      if (pOrder[a.priority] !== pOrder[b.priority]) return pOrder[a.priority] - pOrder[b.priority];
      return b.createdAt - a.createdAt;
    });
}

function renderSubjectOptions() {
  const subjects = [...new Set(tasks.map(t => t.subject).filter(Boolean))];

  // 表单里的历史科目提示
  subjectList.innerHTML = subjects.map(s => `<option value="${escapeHtml(s)}"></option>`).join("");

  // 筛选下拉（保留当前选择）
  const prev = currentSubject;
  subjectFilter.innerHTML =
    `<option value="all">全部科目</option>` +
    subjects.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join("");
  if (subjects.includes(prev) || prev === "all") {
    subjectFilter.value = prev;
  } else {
    currentSubject = "all";
    subjectFilter.value = "all";
  }
}

function renderStats() {
  const total = tasks.length;
  const done = tasks.filter(t => t.completed).length;
  const active = total - done;
  const percent = total ? Math.round((done / total) * 100) : 0;

  statTotal.textContent = total;
  statActive.textContent = active;
  statDone.textContent = done;
  percentText.textContent = percent + "%";
  ringFg.style.strokeDashoffset = String(RING_LENGTH * (1 - percent / 100));

  const d = new Date();
  const week = ["日", "一", "二", "三", "四", "五", "六"][d.getDay()];
  todayText.textContent = `今天是 ${d.getMonth() + 1}月${d.getDate()}日 星期${week}，还有 ${active} 项任务待完成`;
}

function renderList() {
  const visible = getVisibleTasks();
  taskList.innerHTML = "";

  if (visible.length === 0) {
    emptyState.hidden = false;
    if (tasks.length === 0) {
      emptyText.textContent = "还没有任务，先在左边添加一条吧～";
    } else if (currentFilter === "done") {
      emptyText.textContent = "还没有已完成的任务，勾选方框即可标记完成。";
    } else if (currentFilter === "active") {
      emptyText.textContent = "太棒了，当前没有待完成的任务！";
    } else {
      emptyText.textContent = "没有符合筛选条件的任务，换个关键词或科目试试。";
    }
    return;
  }
  emptyState.hidden = true;

  for (const t of visible) {
    const li = document.createElement("li");
    li.className = "task-item" + (t.completed ? " done" : "");
    li.dataset.id = t.id;

    const due = formatDue(t.due);
    li.innerHTML = `
      <input type="checkbox" class="task-check" ${t.completed ? "checked" : ""} aria-label="标记完成" />
      <div class="task-body">
        <div class="task-title">${escapeHtml(t.title)}</div>
        <div class="task-meta">
          ${t.subject ? `<span class="tag tag-subject">📖 ${escapeHtml(t.subject)}</span>` : ""}
          <span class="tag tag-priority-${t.priority}">${t.priority}优先级</span>
          ${due.text ? `<span class="tag tag-due ${due.cls}">📅 ${due.text}</span>` : ""}
        </div>
      </div>
      <button class="task-delete" title="删除任务" aria-label="删除任务">✕</button>
    `;

    li.querySelector(".task-check").addEventListener("change", () => toggleTask(t.id));
    li.querySelector(".task-delete").addEventListener("click", () => deleteTask(t.id, li));
    taskList.appendChild(li);
  }
}

function render() {
  renderSubjectOptions();
  renderStats();
  renderList();
}

/* ---------- 操作 ---------- */
function addTask(title, subject, priority, due) {
  tasks.push({
    id: nextId(),
    title,
    subject: subject.trim(),
    priority,
    due,
    completed: false,
    createdAt: Date.now()
  });
  saveTasks();
  render();
}

function toggleTask(id) {
  const t = tasks.find(x => x.id === id);
  if (!t) return;
  t.completed = !t.completed;
  saveTasks();
  render();
  showToast(t.completed ? "已完成一项任务，继续加油 🎉" : "已恢复为待完成");
}

function deleteTask(id, li) {
  li.classList.add("removing");
  setTimeout(() => {
    tasks = tasks.filter(x => x.id !== id);
    saveTasks();
    render();
  }, 220);
}

/* ---------- 事件绑定 ---------- */
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const title = titleInput.value.trim();

  // 简单校验：任务名称不能为空
  if (!title) {
    titleInput.classList.add("invalid");
    titleError.textContent = "请先填写任务名称";
    titleInput.focus();
    showToast("任务名称不能为空", true);
    return;
  }
  if (title.length > 60) {
    titleInput.classList.add("invalid");
    titleError.textContent = "任务名称不要超过 60 个字";
    return;
  }

  addTask(title, subjectInput.value, prioritySelect.value, dueInput.value);

  // 清空输入（保留科目，方便连续添加同一门课的任务）
  titleInput.value = "";
  dueInput.value = "";
  titleInput.classList.remove("invalid");
  titleError.textContent = "";
  titleInput.focus();
  showToast("添加成功");
});

titleInput.addEventListener("input", () => {
  if (titleInput.value.trim()) {
    titleInput.classList.remove("invalid");
    titleError.textContent = "";
  }
});

sampleBtn.addEventListener("click", () => {
  if (tasks.length > 0 && !confirm("将追加 5 条示例任务（不会删除你已有的任务），是否继续？")) return;
  tasks = tasks.concat(buildSampleTasks());
  saveTasks();
  render();
  showToast("已填入示例任务");
});

filterTabs.addEventListener("click", (e) => {
  const btn = e.target.closest(".tab");
  if (!btn) return;
  currentFilter = btn.dataset.filter;
  filterTabs.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b === btn));
  renderList();
});

subjectFilter.addEventListener("change", () => {
  currentSubject = subjectFilter.value;
  renderList();
});

searchInput.addEventListener("input", () => {
  keyword = searchInput.value;
  renderList();
});

clearDoneBtn.addEventListener("click", () => {
  const doneCount = tasks.filter(t => t.completed).length;
  if (doneCount === 0) {
    showToast("当前没有已完成的任务");
    return;
  }
  if (!confirm(`确定清除 ${doneCount} 条已完成任务吗？此操作不可恢复。`)) return;
  tasks = tasks.filter(t => !t.completed);
  saveTasks();
  render();
  showToast("已清除完成的任务");
});

/* ---------- 首次渲染 ---------- */
render();
