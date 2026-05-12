// --- Supabase yapılandırması ---
const SUPABASE_URL = "https://ortmsdwtmmewvgargcdz.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9ydG1zZHd0bW1ld3ZnYXJnY2R6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg1ODE0MDEsImV4cCI6MjA5NDE1NzQwMX0.KoZ3AeYCpOgPRfIx_bHH-VDhqaC9jyV-QqdB8KJltR4";
const TABLE = "todos";
const REST = `${SUPABASE_URL}/rest/v1/${TABLE}`;

const headers = {
  apikey: SUPABASE_ANON_KEY,
  Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
  "Content-Type": "application/json",
};

// --- DOM ---
const form = document.getElementById("todo-form");
const input = document.getElementById("todo-input");
const list = document.getElementById("todo-list");
const statusEl = document.getElementById("status");

function setStatus(msg, isError = false) {
  statusEl.textContent = msg;
  statusEl.classList.toggle("error", isError);
}

// --- API işlemleri ---
async function fetchTodos() {
  const res = await fetch(`${REST}?select=*&order=created_at.asc`, { headers });
  if (!res.ok) throw new Error(`Görevler yüklenemedi (${res.status})`);
  return res.json();
}

async function addTodo(title) {
  const res = await fetch(REST, {
    method: "POST",
    headers: { ...headers, Prefer: "return=representation" },
    body: JSON.stringify({ title }),
  });
  if (!res.ok) throw new Error(`Görev eklenemedi (${res.status})`);
  return (await res.json())[0];
}

async function updateTodo(id, changes) {
  const res = await fetch(`${REST}?id=eq.${id}`, {
    method: "PATCH",
    headers,
    body: JSON.stringify(changes),
  });
  if (!res.ok) throw new Error(`Görev güncellenemedi (${res.status})`);
}

async function deleteTodo(id) {
  const res = await fetch(`${REST}?id=eq.${id}`, {
    method: "DELETE",
    headers,
  });
  if (!res.ok) throw new Error(`Görev silinemedi (${res.status})`);
}

// --- Render ---
function render(todos) {
  list.innerHTML = "";

  if (todos.length === 0) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "Henüz görev yok. İlk görevini ekle!";
    list.appendChild(li);
    return;
  }

  for (const todo of todos) {
    const li = document.createElement("li");
    li.className = "todo-item" + (todo.completed ? " completed" : "");
    li.dataset.id = todo.id;

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = todo.completed;
    checkbox.addEventListener("change", () => onToggle(todo, checkbox));

    const span = document.createElement("span");
    span.className = "title";
    span.textContent = todo.title;

    const delBtn = document.createElement("button");
    delBtn.className = "delete-btn";
    delBtn.textContent = "✕";
    delBtn.title = "Sil";
    delBtn.addEventListener("click", () => onDelete(todo));

    li.append(checkbox, span, delBtn);
    list.appendChild(li);
  }
}

// --- Olaylar ---
async function load() {
  try {
    setStatus("Yükleniyor...");
    const todos = await fetchTodos();
    render(todos);
    setStatus("");
  } catch (err) {
    setStatus(err.message, true);
  }
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const title = input.value.trim();
  if (!title) return;
  try {
    setStatus("Ekleniyor...");
    await addTodo(title);
    input.value = "";
    await load();
  } catch (err) {
    setStatus(err.message, true);
  }
});

async function onToggle(todo, checkbox) {
  try {
    await updateTodo(todo.id, { completed: checkbox.checked });
    await load();
  } catch (err) {
    setStatus(err.message, true);
    checkbox.checked = todo.completed;
  }
}

async function onDelete(todo) {
  try {
    await deleteTodo(todo.id);
    await load();
  } catch (err) {
    setStatus(err.message, true);
  }
}

load();
