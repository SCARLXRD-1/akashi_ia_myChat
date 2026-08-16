(function () {
  "use strict";

  const chatInner = document.getElementById("chatInner");
  const chatEl = document.getElementById("chat");
  const input = document.getElementById("messageInput");
  const sendBtn = document.getElementById("sendBtn");
  const newChatBtn = document.getElementById("newChat");
  const statusPills = document.getElementById("statusPills");
  const convList = document.getElementById("conversationList");
  const memoryToggle = document.getElementById("memoryToggle");
  const memoryPill = document.querySelector(".memory-row .pill");
  const menuBtn = document.getElementById("menuBtn");
  const sidebar = document.getElementById("sidebar");
  const sidebarClose = document.getElementById("sidebarClose");
  const backdrop = document.getElementById("backdrop");

  const settingsBtn = document.getElementById("settingsBtn");
  const settingsClose = document.getElementById("settingsClose");
  const settingsDrawer = document.getElementById("settingsDrawer");
  const drawerBackdrop = document.getElementById("drawerBackdrop");
  const refreshUsageBtn = document.getElementById("refreshUsage");
  const clearMemoryBtn = document.getElementById("clearMemory");
  const usageContent = document.getElementById("usageContent");
  const memoryContent = document.getElementById("memoryContent");
  const jumpBtn = document.getElementById("jumpBtn");

  const attachBtn = document.getElementById("attachBtn");
  const fileInput = document.getElementById("fileInput");
  const attachList = document.getElementById("attachList");

  let conversationId = null;
  let isStreaming = false;
  let currentAbort = null;
  let providersData = [];
  let currentProvider = "";
  let currentModel = "";
  let currentAttachments = [];

  let ws = null;
  let wsReady = false;
  let wsQueue = [];
  let streamCounter = 0;
  const activeStreams = {};

  function connectWs() {
    try {
      const proto = location.protocol === "https:" ? "wss:" : "ws:";
      ws = new WebSocket(proto + "//" + location.host + "/ws");
    } catch (_) {
      return;
    }
    ws.addEventListener("open", function () {
      wsReady = true;
      wsQueue.forEach(function (q) { if (q) q(); });
      wsQueue = [];
    });
    ws.addEventListener("message", function (e) {
      let msg;
      try { msg = JSON.parse(e.data); } catch (_) { return; }
      if (!msg || !msg.id) return;
      if (msg.type === "chunk") {
        const s = activeStreams[msg.id];
        if (s) {
          s.textEl.textContent += msg.content;
          scrollToBottom();
        }
      } else if (msg.type === "done" || msg.type === "error" || msg.type === "stopped") {
        finalizeStream(msg.id, msg);
      }
    });
    ws.addEventListener("close", function () {
      wsReady = false;
      ws = null;
      Object.keys(activeStreams).forEach(function (id) {
        finalizeStream(id, { type: "error", message: "Conexión perdida." });
      });
    });
    ws.addEventListener("error", function () {
      wsReady = false;
      try { ws.close(); } catch (_) {}
    });
  }

  function finalizeStream(id, msg) {
    const s = activeStreams[id];
    if (!s) return;
    delete activeStreams[id];
    if (msg.type === "error") {
      s.textEl.textContent = (msg.message || "Error").replace(/^Error:\s*/, "").slice(0, 400);
    } else if (msg.type === "stopped") {
      if (!s.textEl.textContent.trim()) s.textEl.textContent = "(detenido)";
    } else if (!s.textEl.textContent.trim()) {
      s.textEl.textContent = "(respuesta vacía)";
    }
    if (s.resolve) s.resolve(msg.type);
  }

  const STOP_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';
  const SEND_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4Z"/></svg>';
  const CHEVRON_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';

  let scrolledUp = false;

  function nearBottom() {
    return chatEl.scrollHeight - chatEl.scrollTop - chatEl.clientHeight < 120;
  }

  function scrollToBottom(force) {
    if (!force && scrolledUp) return;
    chatEl.scrollTop = chatEl.scrollHeight;
    jumpBtn.hidden = true;
    scrolledUp = false;
  }

  chatEl.addEventListener("scroll", function () {
    if (nearBottom()) {
      scrolledUp = false;
      jumpBtn.hidden = true;
    } else {
      scrolledUp = true;
      jumpBtn.hidden = false;
    }
  });

  jumpBtn.addEventListener("click", function () {
    scrollToBottom(true);
  });

  function makeEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  const BRAND_LOGO_SVG =
    '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">' +
    '<defs>' +
    '<linearGradient id="wBrandBg" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0%" stop-color="var(--color3)"/><stop offset="100%" stop-color="var(--color5)"/>' +
    '</linearGradient>' +
    '<linearGradient id="wBrandChat" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0%" stop-color="var(--color2)"/><stop offset="100%" stop-color="var(--color4)"/>' +
    '</linearGradient>' +
    '</defs>' +
    '<rect x="0" y="0" width="64" height="64" rx="17" fill="url(#wBrandBg)"/>' +
    '<rect x="9" y="11" width="46" height="40" rx="14" fill="url(#wBrandChat)"/>' +
    '<path d="M22 51 15 60 29 51Z" fill="url(#wBrandChat)"/>' +
    '<path d="M31 27 39 35 31 43" fill="none" stroke="var(--bg)" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<rect class="caret" x="43" y="31.5" width="5" height="11" rx="2.5" fill="var(--bg)"/>' +
    "</svg>";

  function makeBrandLogo() {
    const wrap = makeEl("div", "welcome-orb logo");
    wrap.innerHTML = BRAND_LOGO_SVG;
    return wrap;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function makeCopyButton(textEl) {
    const copyBtn = makeEl("button", "copy-btn");
    copyBtn.title = "Copiar respuesta";
    copyBtn.setAttribute("aria-label", "Copiar respuesta");
    copyBtn.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
    copyBtn.addEventListener("click", function () {
      const content = textEl.textContent;
      if (!content) return;
      const done = function () {
        copyBtn.classList.add("copied");
        copyBtn.title = "Copiado";
        setTimeout(function () {
          copyBtn.classList.remove("copied");
          copyBtn.title = "Copiar respuesta";
        }, 1500);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(content).then(done).catch(done);
      } else {
        done();
      }
    });
    return copyBtn;
  }

  function formatTime(ts) {
    if (!ts) return "";
    const d = new Date(ts);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) {
      return d.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });
    }
    return d.toLocaleDateString("es", { day: "2-digit", month: "short" });
  }

  function renderWelcome() {
    chatInner.innerHTML = "";

    const header = makeEl("div", "welcome");
    header.appendChild(makeBrandLogo());

    const title = makeEl("h2", "welcome-title", "Hola, soy Akashi");
    const sub = makeEl("p", "welcome-sub", "Tu asistente personal. Multi-provider, privado y gratuito.");
    const chips = makeEl("div", "chips");
    ["Pregúntame lo que sea", "Resume un texto", "Explícame un concepto", "Traduce algo"].forEach(function (s) {
      const chip = makeEl("button", "chip", s);
      chip.addEventListener("click", function () {
        sendMessage(s);
      });
      chips.appendChild(chip);
    });

    header.appendChild(title);
    header.appendChild(sub);
    header.appendChild(chips);
    chatInner.appendChild(header);
    scrollToBottom(true);
  }

  function appendUserMessage(text, time) {
    const row = makeEl("div", "msg user");
    const bubble = makeEl("div", "bubble");
    const textEl = makeEl("p", "text", text);
    const timeEl = makeEl("span", "time", time || formatTime(Date.now()));
    bubble.appendChild(textEl);
    bubble.appendChild(timeEl);
    row.appendChild(bubble);
    chatInner.appendChild(row);
    scrollToBottom(true);
    return row;
  }

  function appendAiMessage() {
    const row = makeEl("div", "msg ai");
    const avatar = makeEl("span", "avatar");
    avatar.appendChild(makeEl("span", "avatar-orb"));

    const bubble = makeEl("div", "bubble streaming");
    const textEl = makeEl("p", "text");
    bubble.appendChild(textEl);
    bubble.appendChild(makeCopyButton(textEl));

    row.appendChild(avatar);
    row.appendChild(bubble);
    chatInner.appendChild(row);
    scrollToBottom(true);
    return row;
  }

  function appendStoredAiMessage(text, time) {
    const row = makeEl("div", "msg ai");
    const avatar = makeEl("span", "avatar");
    avatar.appendChild(makeEl("span", "avatar-orb"));

    const bubble = makeEl("div", "bubble");
    const textEl = makeEl("p", "text", text);
    const timeEl = makeEl("span", "time", time);
    bubble.appendChild(textEl);
    bubble.appendChild(timeEl);
    bubble.appendChild(makeCopyButton(textEl));

    row.appendChild(avatar);
    row.appendChild(bubble);
    chatInner.appendChild(row);
    return row;
  }

  function appendSystemMessage(text) {
    const row = makeEl("div", "msg system");
    const bubble = makeEl("p", "sys", text);
    row.appendChild(bubble);
    chatInner.appendChild(row);
    scrollToBottom(true);
    return row;
  }

  function setStreamingUI(streaming) {
    if (streaming) {
      sendBtn.innerHTML = STOP_SVG;
      sendBtn.classList.add("stop");
      sendBtn.title = "Detener";
    } else {
      sendBtn.innerHTML = SEND_SVG;
      sendBtn.classList.remove("stop");
      sendBtn.title = "Enviar";
    }
  }

  function streamViaWs(text, aiRow) {
    return new Promise(function (resolve) {
      const id = "s" + (++streamCounter) + "-" + Date.now();
      const textEl = aiRow.querySelector(".text");
      activeStreams[id] = { aiRow, textEl, resolve };
      currentAbort = {
        abort: function () {
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "stop" }));
          } else {
            const s = activeStreams[id];
            if (s) { delete activeStreams[id]; resolve("stopped"); }
          }
        }
      };
      function send() {
        if (ws.readyState !== WebSocket.OPEN) {
          const s = activeStreams[id];
          if (s) { delete activeStreams[id]; resolve("error"); }
          return;
        }
        ws.send(JSON.stringify({
          type: "chat",
          id: id,
          message: text,
          conversation_id: conversationId,
          provider: currentProvider,
          model: currentModel,
          memory: memoryToggle.checked,
          attachments: currentAttachments.map(function (a) { return a.id; })
        }));
      }
      if (wsReady) {
        send();
      } else {
        wsQueue.push(function () {
          if (!activeStreams[id]) return;
          send();
        });
      }
    });
  }

  async function streamViaHttp(text, aiRow) {
    const textEl = aiRow.querySelector(".text");
    const controller = new AbortController();
    currentAbort = controller;
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: text,
        conversation_id: conversationId,
        provider: currentProvider,
        model: currentModel,
        memory: memoryToggle.checked,
        attachments: currentAttachments.map(function (a) { return a.id; })
      }),
      signal: controller.signal
    });
    if (!res.ok) {
      const body = await res.text().catch(function () { return ""; });
      throw new Error(body || "HTTP " + res.status);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      textEl.textContent = buffer;
      scrollToBottom();
    }
    decoder.decode();
    if (!buffer.trim()) textEl.textContent = "(respuesta vacía)";
  }

  async function streamResponse(text, aiRow) {
    setStreamingUI(true);
    try {
      if (ws) {
        await streamViaWs(text, aiRow);
      } else {
        await streamViaHttp(text, aiRow);
      }
    } catch (err) {
      if (err.name !== "AbortError" && !/WebSocket/.test(err.message)) {
        const msg = err.message || "No se pudo conectar con el backend.";
        aiRow.querySelector(".text").textContent = msg.replace(/^Error:\s*/, "").slice(0, 400);
      }
    } finally {
      aiRow.classList.remove("streaming");
      currentAbort = null;
      isStreaming = false;
      setStreamingUI(false);
      scrollToBottom(true);
      refreshUsage();
      loadConversations();
    }
  }

  function sendMessage(text) {
    const value = (text !== undefined ? text : input.value).trim();
    if (!value || isStreaming) return;

    if (!conversationId) {
      conversationId = (crypto.randomUUID && crypto.randomUUID()) || String(Date.now());
    }

    appendUserMessage(value);
    input.value = "";
    autosize();
    clearAttachments();

    const aiRow = appendAiMessage();
    isStreaming = true;
    streamResponse(value, aiRow);
  }

  function newChat() {
    if (currentAbort) {
      currentAbort.abort();
      currentAbort = null;
    }
    isStreaming = false;
    setStreamingUI(false);
    clearAttachments();
    conversationId = null;
    renderWelcome();
    loadConversations();
  }

  function autosize() {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 180) + "px";
  }

  function refreshMemoryPill() {
    memoryPill.textContent = memoryToggle.checked ? "ON" : "OFF";
    memoryPill.classList.toggle("off", !memoryToggle.checked);
  }

  function renderConversationList(convs) {
    convList.innerHTML = "";
    if (!convs.length) {
      const empty = makeEl("div", "conv empty", "Aún no hay conversaciones");
      convList.appendChild(empty);
      return;
    }

    convs.forEach(function (c) {
      const item = makeEl("div", "conv-item" + (c.id === conversationId ? " active" : ""));
      item.setAttribute("role", "button");
      item.setAttribute("tabindex", "0");
      item.appendChild(makeEl("span", "conv-title", c.title || "Conversación"));
      item.appendChild(makeEl("span", "conv-meta", formatTime(c.updated_at)));

      const del = makeEl("button", "conv-del", "✕");
      del.title = "Eliminar conversación";
      del.setAttribute("aria-label", "Eliminar conversación");
      del.addEventListener("click", function (e) {
        e.stopPropagation();
        deleteConversation(c.id);
      });
      item.appendChild(del);

      item.addEventListener("click", function () {
        selectConversation(c.id);
      });
      item.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          selectConversation(c.id);
        }
      });
      convList.appendChild(item);
    });
  }

  function loadConversations() {
    fetch("/api/conversations", { headers: { Accept: "application/json" } })
      .then(function (res) { return res.json(); })
      .then(function (data) { renderConversationList(data.conversations || []); })
      .catch(function () {});
  }

  function deleteConversation(id) {
    fetch("/api/conversations/" + encodeURIComponent(id), { method: "DELETE" })
      .then(function () {
        if (conversationId === id) {
          newChat();
        } else {
          loadConversations();
        }
      })
      .catch(function () {});
  }

  function renderMessageRow(msg) {
    const time = formatTime(msg.created_at);
    if (msg.role === "user") {
      appendUserMessage(msg.content, time);
    } else if (msg.role === "assistant") {
      appendStoredAiMessage(msg.content, time);
    }
  }

  function selectConversation(id) {
    if (currentAbort) {
      currentAbort.abort();
      currentAbort = null;
    }
    isStreaming = false;
    setStreamingUI(false);

    fetch("/api/conversations/" + encodeURIComponent(id), { headers: { Accept: "application/json" } })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (conv) {
        conversationId = conv.id;
        chatInner.innerHTML = "";
        (conv.messages || []).forEach(renderMessageRow);
        scrollToBottom(true);
        loadConversations();
      })
      .catch(function () {
        appendSystemMessage("No se pudo cargar la conversación.");
      });
  }

  function createDropdown(container, onChange) {
    container.classList.add("dropdown");
    const trigger = makeEl("button", "dropdown-trigger");
    trigger.type = "button";
    trigger.setAttribute("aria-haspopup", "listbox");
    const valueEl = makeEl("span", "dropdown-value", "Cargando…");
    const chevron = makeEl("span", "dropdown-chevron");
    chevron.innerHTML = CHEVRON_SVG;
    const menu = makeEl("div", "dropdown-menu");
    menu.setAttribute("role", "listbox");
    trigger.appendChild(valueEl);
    trigger.appendChild(chevron);
    container.appendChild(trigger);
    container.appendChild(menu);

    let items = [];
    let selectedValue = null;

    function open() { container.classList.add("open"); }
    function close() { container.classList.remove("open"); }

    trigger.addEventListener("click", function (e) {
      e.stopPropagation();
      container.classList.contains("open") ? close() : open();
    });

    document.addEventListener("click", function (e) {
      if (!container.contains(e.target)) close();
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && container.classList.contains("open")) close();
    });

    function syncUI() {
      const it = items.find(function (i) { return i.value === selectedValue; });
      valueEl.textContent = it ? it.label : (items.length ? "" : "Sin opciones");
      menu.querySelectorAll(".dropdown-item").forEach(function (b) {
        b.classList.toggle("active", b.dataset.value === selectedValue);
      });
    }

    function select(value) {
      selectedValue = value;
      syncUI();
      close();
      if (onChange) onChange(value);
    }

    function setItems(list, emptyLabel) {
      items = list || [];
      menu.innerHTML = "";
      if (!items.length) {
        container.classList.add("empty");
        valueEl.textContent = emptyLabel || "Sin opciones";
        selectedValue = "";
        return;
      }
      container.classList.remove("empty");

      items.forEach(function (it) {
        const b = makeEl("button", "dropdown-item");
        b.type = "button";
        b.setAttribute("role", "option");
        b.dataset.value = it.value;
        b.appendChild(makeEl("span", "dropdown-item-label", it.label));
        if (it.sub) b.appendChild(makeEl("span", "dropdown-item-sub", it.sub));
        b.addEventListener("click", function (e) {
          e.stopPropagation();
          select(it.value);
        });
        menu.appendChild(b);
      });

      if (!items.some(function (i) { return i.value === selectedValue; })) {
        select(items[0].value);
      } else {
        syncUI();
      }
    }

    function getValue() {
      return selectedValue;
    }

    return { setItems, select, getValue };
  }

  const providerDropdown = createDropdown(document.getElementById("providerDropdown"), function (id) {
    currentProvider = id;
    populateModels(id);
  });

  const modelDropdown = createDropdown(document.getElementById("modelDropdown"));

  function populateProviders(providers) {
    providersData = providers;
    const options = providers
      .filter(function (p) { return p.configured; })
      .map(function (p) {
        return {
          value: p.id,
          label: p.name,
          sub: p.online ? p.models.length + " modelos" : "offline"
        };
      });
    providerDropdown.setItems(options, "Sin providers configurados");
    currentProvider = providerDropdown.getValue();
  }

  function populateModels(providerId) {
    const provider = providersData.find(function (p) { return p.id === providerId; });
    const models = provider && provider.models ? provider.models : [];
    modelDropdown.setItems(
      models.map(function (m) { return { value: m.id, label: m.name }; }),
      "Sin modelos disponibles"
    );
    currentModel = modelDropdown.getValue();
  }

  function setStatusPill(el, state) {
    el.dataset.state = state;
  }

  function renderStatusPills(providers) {
    statusPills.innerHTML = "";

    const backend = makeEl("span", "status-pill");
    backend.appendChild(makeEl("span", "dot"));
    backend.appendChild(document.createTextNode("Backend"));
    setStatusPill(backend, "online");
    statusPills.appendChild(backend);

    providers
      .filter(function (p) { return p.configured; })
      .forEach(function (p) {
        const pill = makeEl("span", "status-pill");
        pill.appendChild(makeEl("span", "dot"));
        pill.appendChild(document.createTextNode(p.name));
        setStatusPill(pill, p.online ? "online" : "offline");
        pill.title = p.online ? "Online · " + p.models.length + " modelos" : "Configurado pero offline";
        statusPills.appendChild(pill);
      });
  }

  function fetchStatus() {
    fetch("/api/status", { headers: { Accept: "application/json" } })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        const providers = data.providers || [];
        renderStatusPills(providers);
        populateProviders(providers);

        const preferred = providers.find(function (p) { return p.id === data.defaultProvider && p.configured; });
        const target = preferred || providers.find(function (p) { return p.configured; }) || providers[0];
        if (target && currentProvider !== target.id) {
          providerDropdown.select(target.id);
        }
      })
      .catch(function () {
        statusPills.innerHTML = "";
        const pill = makeEl("span", "status-pill");
        pill.appendChild(makeEl("span", "dot"));
        pill.appendChild(document.createTextNode("Backend offline"));
        setStatusPill(pill, "offline");
        statusPills.appendChild(pill);
      });
  }

  function formatNumber(n) {
    if (n === null || n === undefined || n === "") return "—";
    return Number(n).toLocaleString("es");
  }

  function renderUsage(providers) {
    if (!providers.length) {
      usageContent.innerHTML = '<p class="muted">Ningún provider configurado.</p>';
      return;
    }

    let html = '<table class="usage-table"><thead><tr><th>Provider</th><th>Tokens usados</th><th>Cuota restante</th></tr></thead><tbody>';

    providers.forEach(function (p) {
      let quota = "—";
      if (p.rateLimit && p.rateLimit.remainingTokens !== null) {
        quota =
          p.rateLimit.remainingTokens + " / " + p.rateLimit.limitTokens +
          " tokens · " +
          p.rateLimit.remainingRequests + " / " + p.rateLimit.limitRequests + " req";
      } else if (p.quota && p.quota.limit !== null) {
        const left = p.quota.usage !== null ? Math.max(0, p.quota.limit - p.quota.usage) : "?";
        quota = left + " / " + p.quota.limit + " (créditos free)";
      } else if (p.id === "ollama") {
        quota = "local / sin cuota";
      }

      html += "<tr><td><strong>" + p.name + "</strong></td>" +
        '<td class="num">' + formatNumber(p.tokensUsed) + "</td>" +
        '<td class="num">' + quota + "</td></tr>";
    });

    html += "</tbody></table>";
    usageContent.innerHTML = html;
  }

  function refreshUsage() {
    if (!settingsDrawer.classList.contains("open")) return;
    fetch("/api/usage", { headers: { Accept: "application/json" } })
      .then(function (res) { return res.json(); })
      .then(function (data) { renderUsage(data.providers || []); })
      .catch(function () {
        usageContent.innerHTML = '<p class="muted">No se pudo consultar el uso.</p>';
      });
  }

  function renderMemory(facts) {
    if (!facts || !facts.length) {
      memoryContent.innerHTML = '<p class="muted">No hay hechos guardados.</p>';
      return;
    }
    let html = "";
    facts.forEach(function (fact, i) {
      html += '<div class="fact-item"><span>' + escapeHtml(fact) + "</span>" +
        '<button data-idx="' + i + '" title="Borrar este hecho">✕</button></div>';
    });
    memoryContent.innerHTML = html;

    memoryContent.querySelectorAll("[data-idx]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        fetch("/api/memory/" + btn.dataset.idx, { method: "DELETE" })
          .then(function () { return refreshMemory(); })
          .catch(function () {});
      });
    });
  }

  function refreshMemory() {
    fetch("/api/memory", { headers: { Accept: "application/json" } })
      .then(function (res) { return res.json(); })
      .then(function (data) { renderMemory(data.facts || []); })
      .catch(function () {
        memoryContent.innerHTML = '<p class="muted">No se pudo consultar la memoria.</p>';
      });
  }

  function openSettings() {
    settingsDrawer.classList.add("open");
    drawerBackdrop.classList.add("show");
    refreshUsage();
    refreshMemory();
  }

  function closeSettings() {
    settingsDrawer.classList.remove("open");
    drawerBackdrop.classList.remove("show");
  }

  settingsBtn.addEventListener("click", openSettings);
  settingsClose.addEventListener("click", closeSettings);
  drawerBackdrop.addEventListener("click", closeSettings);
  refreshUsageBtn.addEventListener("click", refreshUsage);
  clearMemoryBtn.addEventListener("click", function () {
    fetch("/api/memory", { method: "DELETE" })
      .then(function () { return refreshMemory(); })
      .catch(function () {});
  });

  function openSidebar() {
    sidebar.classList.add("open");
    backdrop.classList.add("show");
  }

  function closeSidebar() {
    sidebar.classList.remove("open");
    backdrop.classList.remove("show");
  }

  input.addEventListener("input", autosize);
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  sendBtn.addEventListener("click", function () {
    if (isStreaming && currentAbort) {
      currentAbort.abort();
    } else {
      sendMessage();
    }
  });

  newChatBtn.addEventListener("click", newChat);
  memoryToggle.addEventListener("change", refreshMemoryPill);
  menuBtn.addEventListener("click", openSidebar);
  sidebarClose.addEventListener("click", closeSidebar);
  backdrop.addEventListener("click", closeSidebar);

  function renderAttachments() {
    attachList.innerHTML = "";
    currentAttachments.forEach(function (a) {
      const chip = makeEl("div", "attach-chip");
      let thumb = makeEl("span", "attach-thumb");
      thumb.dataset.kind = a.kind;
      if (a.kind === "image" && a.url) {
        const img = document.createElement("img");
        img.src = a.url;
        img.alt = "";
        img.className = "attach-thumb";
        img.dataset.kind = "image";
        thumb = img;
      } else {
        thumb.textContent = (a.name.split(".").pop() || "?").slice(0, 4).toUpperCase();
      }

      const name = makeEl("span", "attach-name", a.name);
      name.title = a.name + (a.kind === "text" ? " · texto" : " · imagen");

      const rm = makeEl("button", "attach-remove", "✕");
      rm.title = "Quitar";
      rm.setAttribute("aria-label", "Quitar " + a.name);
      rm.addEventListener("click", function () {
        if (a.url) URL.revokeObjectURL(a.url);
        currentAttachments = currentAttachments.filter(function (x) { return x.id !== a.id; });
        renderAttachments();
      });

      chip.appendChild(thumb);
      chip.appendChild(name);
      chip.appendChild(rm);
      attachList.appendChild(chip);
    });
  }

  function clearAttachments() {
    currentAttachments.forEach(function (a) {
      if (a.url) URL.revokeObjectURL(a.url);
    });
    currentAttachments = [];
    renderAttachments();
  }

  const ALLOWED_EXTS = [".txt", ".md", ".json", ".csv", ".jpg", ".jpeg", ".png", ".webp", ".gif"];
  const IMAGE_EXTS = [".jpg", ".jpeg", ".png", ".webp", ".gif"];
  const MAX_IMG_DIM = 1600;

  function downscaleImage(file) {
    return new Promise(function (resolve, reject) {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = function () {
        URL.revokeObjectURL(url);
        let { width, height } = img;
        const scale = Math.min(1, MAX_IMG_DIM / Math.max(width, height));
        if (scale >= 1) {
          resolve(file);
          return;
        }
        width = Math.round(width * scale);
        height = Math.round(height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        canvas.toBlob(function (blob) {
          if (!blob) { resolve(file); return; }
          resolve(new File([blob], file.name, { type: file.type }));
        }, file.type, 0.85);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("No se pudo leer la imagen: " + file.name));
      };
      img.src = url;
    });
  }

  function fileToBase64(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onload = function () {
        resolve(String(reader.result).split(",").pop());
      };
      reader.onerror = function () { reject(new Error("No se pudo leer: " + file.name)); };
      reader.readAsDataURL(file);
    });
  }

  async function uploadFiles(files) {
    const ok = [];
    for (const f of files) {
      const name = f.name || "";
      const ext = "." + name.split(".").pop().toLowerCase();
      if (!ALLOWED_EXTS.includes(ext)) {
        appendSystemMessage("Tipo de archivo no permitido: " + name);
        continue;
      }
      ok.push(f);
    }
    if (!ok.length) return;

    const note = makeEl("div", "attach-note", "Subiendo " + ok.length + " archivo(s)…");
    attachList.appendChild(note);

    try {
      const payload = [];
      for (const f of ok) {
        let file = f;
        const ext = "." + file.name.split(".").pop().toLowerCase();
        if (IMAGE_EXTS.includes(ext)) {
          try { file = await downscaleImage(file); } catch (_) {}
        }
        payload.push({
          name: file.name,
          type: file.type,
          data: await fileToBase64(file)
        });
      }

      const res = await fetch("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files: payload })
      });
      if (!res.ok) {
        const data = await res.json().catch(function () { return {}; });
        throw new Error(data.error || "Error al subir los archivos.");
      }
      const data = await res.json();
      note.remove();
      (data.files || []).forEach(function (f) {
        currentAttachments.push({
          id: f.id,
          name: f.filename,
          kind: f.kind,
          url: f.kind === "image" ? URL.createObjectURL(ok.find(function (x) { return x.name === f.filename; })) : null
        });
      });
      renderAttachments();
      if (data.files && data.files.some(function (f) { return f.kind === "image"; })) {
        appendSystemMessage("Imagen recibida. Enviaré la pregunta a un modelo con visión.");
      }
    } catch (err) {
      note.remove();
      appendSystemMessage((err.message || "Error al subir los archivos.").slice(0, 300));
    }
  }

  attachBtn.addEventListener("click", function () {
    fileInput.click();
  });

  fileInput.addEventListener("change", function () {
    const files = Array.from(fileInput.files || []);
    fileInput.value = "";
    if (!files.length) return;
    if (isStreaming) {
      appendSystemMessage("Espera a que termine la respuesta actual.");
      return;
    }
    uploadFiles(files);
  });

  refreshMemoryPill();
  setStreamingUI(false);
  renderWelcome();
  fetchStatus();
  loadConversations();
  connectWs();
})();
