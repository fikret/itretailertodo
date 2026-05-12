// --- Supabase yapılandırması ---
const SUPABASE_URL = "https://ortmsdwtmmewvgargcdz.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9ydG1zZHd0bW1ld3ZnYXJnY2R6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg1ODE0MDEsImV4cCI6MjA5NDE1NzQwMX0.KoZ3AeYCpOgPRfIx_bHH-VDhqaC9jyV-QqdB8KJltR4";
const AUTH = `${SUPABASE_URL}/auth/v1`;
const REST = `${SUPABASE_URL}/rest/v1/todos`;
const SESSION_KEY = "todo_session";

// --- Durum ---
let session = null; // { access_token, refresh_token, expires_at, user }
let pendingEmail = null; // OTP bekleyen e-posta
let authMode = "login"; // "login" | "signup"

// --- DOM ---
const $ = (id) => document.getElementById(id);
const views = { auth: $("auth-view"), otp: $("otp-view"), todo: $("todo-view") };
const statusEl = $("status");

function showView(name) {
  for (const [key, el] of Object.entries(views)) el.classList.toggle("hidden", key !== name);
}

function setStatus(msg, kind = "") {
  statusEl.textContent = msg || "";
  statusEl.className = "status" + (kind ? " " + kind : "");
}

// --- Yardımcılar ---
async function api(path, { method = "POST", body, token } = {}) {
  const res = await fetch(`${AUTH}${path}`, {
    method,
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token || SUPABASE_ANON_KEY}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.msg || data.error_description || data.error || `Hata (${res.status})`);
  }
  return data;
}

function saveSession(s) {
  session = {
    access_token: s.access_token,
    refresh_token: s.refresh_token,
    expires_at: s.expires_at || Math.floor(Date.now() / 1000) + (s.expires_in || 3600),
    user: s.user,
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

function clearSession() {
  session = null;
  localStorage.removeItem(SESSION_KEY);
}

// --- Auth akışı ---
$("tab-login").addEventListener("click", () => switchMode("login"));
$("tab-signup").addEventListener("click", () => switchMode("signup"));

function switchMode(mode) {
  authMode = mode;
  $("tab-login").classList.toggle("active", mode === "login");
  $("tab-signup").classList.toggle("active", mode === "signup");
  $("auth-submit").textContent = mode === "login" ? "Giriş Yap" : "Kaydol";
  $("auth-password").autocomplete = mode === "login" ? "current-password" : "new-password";
  setStatus("");
}

$("auth-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("auth-email").value.trim();
  const password = $("auth-password").value;
  const btn = $("auth-submit");
  btn.disabled = true;
  try {
    if (authMode === "signup") {
      setStatus("Kayıt yapılıyor...");
      await api("/signup", { body: { email, password } });
      pendingEmail = email;
      $("otp-email").textContent = email;
      $("otp-code").value = "";
      showView("otp");
      setStatus("E-postanıza 6 haneli kod gönderildi.", "ok");
    } else {
      setStatus("Giriş yapılıyor...");
      try {
        const s = await api("/token?grant_type=password", { body: { email, password } });
        saveSession(s);
        enterApp();
      } catch (err) {
        // E-posta henüz doğrulanmadıysa OTP ekranına yönlendir
        if (/not confirmed|confirm/i.test(err.message)) {
          await api("/otp", { body: { email, type: "signup" } }).catch(() => {});
          pendingEmail = email;
          $("otp-email").textContent = email;
          $("otp-code").value = "";
          showView("otp");
          setStatus("Hesabınız doğrulanmamış. E-postanıza yeni bir kod gönderildi.", "ok");
        } else {
          throw err;
        }
      }
    }
  } catch (err) {
    setStatus(err.message, "error");
  } finally {
    btn.disabled = false;
  }
});

$("otp-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const token = $("otp-code").value.trim();
  try {
    setStatus("Doğrulanıyor...");
    const s = await api("/verify", { body: { type: "signup", email: pendingEmail, token } });
    saveSession(s);
    enterApp();
  } catch (err) {
    setStatus(err.message, "error");
  }
});

$("otp-back").addEventListener("click", () => {
  pendingEmail = null;
  showView("auth");
  setStatus("");
});

$("logout-btn").addEventListener("click", async () => {
  try {
    await api("/logout", { token: session?.access_token });
  } catch (_) {}
  clearSession();
  showView("auth");
  setStatus("Çıkış yapıldı.");
});

// --- Uygulamaya giriş ---
function enterApp() {
  $("user-email").textContent = session.user?.email || "";
  showView("todo");
  setStatus("");
  loadTodos();
}

async function ensureValidSession() {
  if (!session) return false;
  const now = Math.floor(Date.now() / 1000);
  if (session.expires_at - now > 30) return true;
  try {
    const s = await api("/token?grant_type=refresh_token", { body: { refresh_token: session.refresh_token } });
    saveSession(s);
    return true;
  } catch (_) {
    clearSession();
    return false;
  }
}

// --- Todo CRUD (REST API + kullanıcı token'ı) ---
function restHeaders() {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${session.access_token}`,
    "Content-Type": "application/json",
  };
}

async function loadTodos() {
  if (!(await ensureValidSession())) return showView("auth");
  try {
    setStatus("Yükleniyor...");
    const res = await fetch(`${REST}?select=*&order=created_at.asc`, { headers: restHeaders() });
    if (!res.ok) throw new Error(`Görevler yüklenemedi (${res.status})`);
    renderTodos(await res.json());
    setStatus("");
  } catch (err) {
    setStatus(err.message, "error");
  }
}

function renderTodos(todos) {
  const list = $("todo-list");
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

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = todo.completed;
    checkbox.addEventListener("change", async () => {
      try {
        await patchTodo(todo.id, { completed: checkbox.checked });
        loadTodos();
      } catch (err) {
        setStatus(err.message, "error");
        checkbox.checked = todo.completed;
      }
    });

    const span = document.createElement("span");
    span.className = "title";
    span.textContent = todo.title;

    const delBtn = document.createElement("button");
    delBtn.className = "delete-btn";
    delBtn.textContent = "✕";
    delBtn.title = "Sil";
    delBtn.addEventListener("click", async () => {
      try {
        await removeTodo(todo.id);
        loadTodos();
      } catch (err) {
        setStatus(err.message, "error");
      }
    });

    li.append(checkbox, span, delBtn);
    list.appendChild(li);
  }
}

$("todo-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const title = $("todo-input").value.trim();
  if (!title) return;
  if (!(await ensureValidSession())) return showView("auth");
  try {
    const res = await fetch(REST, { method: "POST", headers: restHeaders(), body: JSON.stringify({ title }) });
    if (!res.ok) throw new Error(`Görev eklenemedi (${res.status})`);
    $("todo-input").value = "";
    loadTodos();
  } catch (err) {
    setStatus(err.message, "error");
  }
});

async function patchTodo(id, changes) {
  if (!(await ensureValidSession())) throw new Error("Oturum sona erdi");
  const res = await fetch(`${REST}?id=eq.${id}`, { method: "PATCH", headers: restHeaders(), body: JSON.stringify(changes) });
  if (!res.ok) throw new Error(`Güncellenemedi (${res.status})`);
}

async function removeTodo(id) {
  if (!(await ensureValidSession())) throw new Error("Oturum sona erdi");
  const res = await fetch(`${REST}?id=eq.${id}`, { method: "DELETE", headers: restHeaders() });
  if (!res.ok) throw new Error(`Silinemedi (${res.status})`);
}

// --- Başlangıç ---
(async function init() {
  switchMode("login");
  const saved = localStorage.getItem(SESSION_KEY);
  if (saved) {
    try {
      session = JSON.parse(saved);
      if (await ensureValidSession()) {
        enterApp();
        return;
      }
    } catch (_) {
      clearSession();
    }
  }
  showView("auth");
})();
