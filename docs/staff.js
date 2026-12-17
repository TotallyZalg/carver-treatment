const $ = (id) => document.getElementById(id);
const role = document.body.dataset.role;           // "admin" or "doctor"

async function api(path, method = "GET", body) {
  const res = await fetch(API_URL + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + sessionStorage.getItem(role),
    },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({ error: "Something went wrong" }));
  $("msg").textContent = res.ok ? "" : data.error;
  if (!res.ok) {
    if (res.status === 401) showPage(false);
    throw new Error(data.error);
  }
  return data;
}

function showPage(loggedIn) {
  $("login").hidden = loggedIn;
  $("app").hidden = !loggedIn;
}

function el(tag, text, parent) {                   // safe way to add text
  const e = document.createElement(tag);
  e.textContent = text;
  parent.append(e);
  return e;
}

$("login").onsubmit = async (e) => {
  e.preventDefault();
  const data = await api(`/api/${role}/login`, "POST", {
    email: $("email").value,
    password: $("password").value,
  });
  sessionStorage.setItem(role, data.token);        // stays after refresh
  e.target.reset();
  showPage(true);
  load();
};

$("logout").onclick = () => {
  if (!confirm("Sign out?")) return;
  sessionStorage.removeItem(role);
  location.reload();
};

if (sessionStorage.getItem(role)) { showPage(true); load(); }
else showPage(false);