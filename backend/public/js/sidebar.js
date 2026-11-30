document.addEventListener("DOMContentLoaded", () => {
  const container = document.getElementById("sidebar-container");
  if (!container) return;

  const path = window.location.pathname;
  const esActivo = (p) => path === p || (p === "/alertas.html" && path === "/");

  const iconos = {
    boletines: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8"/><path d="M15 18h-5"/><path d="M10 6h8v4h-8V6Z"/></svg>`,
    clima: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/><path d="m13 13-2 4h3l-2 4"/></svg>`,
    vistaCampo: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15"/><path d="M9 3.236v15"/></svg>`,
    parcelas: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>`,
    sensores: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/></svg>`,
    diseno2d: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/><path d="m8.5 6.5 2-2"/><path d="m17.5 15.5 2-2"/></svg>`,
    riego: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>`,
    reportes: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="m19 9-5 5-4-4-3 3"/></svg>`,
    tresLineas: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>`,
    chevron: `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>`,
    logout: `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/></svg>`,
    tonoOscuro: `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`,
    tonoNeutro: `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><path d="M12 4v16"/></svg>`,
    tonoClaro: `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`,
  };

  container.innerHTML = `
    <style>
      #sidebar {
        width: 14.5rem;
        background: rgba(8, 10, 14, 0.9) !important;
        color: #ffffff !important;
        border-right: 1px solid rgba(255, 255, 255, 0.16) !important;
        backdrop-filter: blur(18px) saturate(135%);
        -webkit-backdrop-filter: blur(18px) saturate(135%);
        overflow: visible;
        transition: width 0.22s cubic-bezier(0.22, 1, 0.36, 1), transform 0.25s ease;
      }
      #sidebar.asir-collapsed {
        width: 4.5rem;
      }
      #sidebar.asir-collapsed .asir-sb-head {
        justify-content: center;
        padding: 14px 8px 12px;
      }
      #sidebar.asir-collapsed .asir-brand-box {
        display: none;
      }
      #sidebar.asir-collapsed .asir-sb-label,
      #sidebar.asir-collapsed .asir-user-info,
      #sidebar.asir-collapsed .asir-user-arrow,
      #sidebar.asir-collapsed .asir-pop-status {
        display: none;
      }
      #sidebar.asir-collapsed .asir-user-btn {
        justify-content: center;
        padding: 8px;
      }
      #sidebar.asir-collapsed .asir-user-pop.open {
        top: 0;
        left: calc(100% + 10px);
        right: auto;
        width: auto;
        white-space: nowrap;
        padding: 7px 9px;
      }
      #sidebar.asir-collapsed .asir-nav-link,
      #sidebar.asir-collapsed .asir-nav-link.is-active {
        justify-content: center;
        padding: 9px;
      }
      #sidebar.asir-collapsed .asir-nav-link.is-active {
        transform: translateX(8px);
      }
      #sidebar.asir-collapsed .asir-modes-bar {
        flex-direction: column;
        gap: 5px;
      }
      #sidebar .asir-sb-head {
        padding: 14px 12px 12px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.14);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      #sidebar .asir-brand-box {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
      }
      #sidebar .asir-sb-title {
        font-size: 0.92rem;
        font-weight: 800;
        letter-spacing: 0.08em;
        line-height: 1.1;
        color: #ffffff !important;
      }
      #sidebar .asir-sb-sub {
        font-size: 9px;
        font-weight: 700;
        letter-spacing: 0.08em;
        color: rgba(255, 255, 255, 0.65) !important;
        margin-top: 2px;
      }
      #sidebar .asir-collapse-btn {
        width: 34px;
        height: 34px;
        border-radius: 9px;
        border: 1px solid rgba(255, 255, 255, 0.2);
        background: rgba(255, 255, 255, 0.06);
        color: #ffffff !important;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: background 0.15s ease, border-color 0.15s ease;
      }
      #sidebar .asir-collapse-btn:hover {
        background: rgba(255, 255, 255, 0.15);
      }
      #sidebar .asir-user-box {
        position: relative;
        margin: 10px 10px 6px;
      }
      #sidebar .asir-user-btn {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 8px 9px;
        border-radius: 11px;
        border: 1px solid rgba(255, 255, 255, 0.18);
        background: rgba(255, 255, 255, 0.06);
        color: #ffffff !important;
        cursor: pointer;
        text-align: left;
        transition: background 0.15s ease;
      }
      #sidebar .asir-user-btn:hover {
        background: rgba(255, 255, 255, 0.12);
      }
      #sidebar .asir-user-avatar {
        width: 30px;
        height: 30px;
        border-radius: 9999px;
        background: #ffffff !important;
        color: #090d16 !important;
        font-size: 11px;
        font-weight: 800;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      #sidebar .asir-user-name {
        font-size: 12px;
        font-weight: 700;
        line-height: 1.2;
        color: #ffffff !important;
      }
      #sidebar .asir-user-sub {
        font-size: 10px;
        color: rgba(255, 255, 255, 0.68) !important;
        line-height: 1.2;
        margin-top: 2px;
      }
      #sidebar .asir-user-pop {
        display: none;
        position: absolute;
        top: calc(100% + 6px);
        left: 0;
        right: 0;
        z-index: 70;
        padding: 8px 10px;
        border-radius: 10px;
        background: #090d16 !important;
        color: #ffffff !important;
        border: 1px solid rgba(255, 255, 255, 0.24);
        box-shadow: 0 12px 26px rgba(0, 0, 0, 0.5);
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      #sidebar .asir-user-pop.open {
        display: flex;
      }
      #sidebar .asir-logout-action {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 5px 9px;
        border-radius: 7px;
        border: 1px solid rgba(255, 255, 255, 0.26);
        background: rgba(255, 255, 255, 0.08);
        color: #ffffff !important;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        transition: background 0.15s ease;
      }
      #sidebar .asir-logout-action:hover {
        background: rgba(220, 38, 38, 0.28);
        border-color: rgba(248, 113, 113, 0.55);
      }
      #sidebar .asir-nav-group {
        padding: 6px 10px 8px;
        display: flex;
        flex-direction: column;
        gap: 3px;
      }
      #sidebar .asir-nav-link {
        position: relative;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 8.5px 11px;
        border-radius: 10px;
        font-size: 12.5px;
        font-weight: 500;
        text-decoration: none;
        color: rgba(255, 255, 255, 0.75) !important;
        border: 1px solid transparent;
        transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), background 0.15s ease, color 0.15s ease;
      }
      #sidebar .asir-nav-link:hover {
        color: #ffffff !important;
        background: rgba(255, 255, 255, 0.08);
        transform: translateX(3px);
      }
      #sidebar .asir-nav-link.is-active {
        z-index: 25;
        padding: 9px 14px 9px 12px;
        border-radius: 10px 14px 14px 10px;
        font-weight: 700;
        color: #090d16 !important;
        background: #ffffff !important;
        border: 1px solid #ffffff;
        box-shadow: 8px 0 20px rgba(0, 0, 0, 0.36);
        transform: translateX(10px);
      }
      #sidebar .asir-sb-footer {
        margin-top: auto;
        padding: 10px;
        border-top: 1px solid rgba(255, 255, 255, 0.14);
      }
      #sidebar .asir-modes-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 5px;
        padding: 4px;
        border-radius: 10px;
        background: #05070a !important;
        border: 1px solid rgba(255, 255, 255, 0.2);
      }
      #sidebar .asir-mode-chip {
        flex: 1;
        height: 30px;
        border-radius: 7px;
        border: 1px solid transparent;
        background: transparent;
        color: rgba(255, 255, 255, 0.72) !important;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: background 0.15s ease, color 0.15s ease;
      }
      #sidebar .asir-mode-chip:hover {
        color: #ffffff !important;
        background: rgba(255, 255, 255, 0.1);
      }
      #sidebar .asir-mode-chip.is-selected {
        background: #ffffff !important;
        color: #090d16 !important;
        font-weight: 700;
      }
    </style>

    <aside id="sidebar" class="flex flex-col justify-between fixed lg:sticky top-0 inset-y-0 left-0 z-50 transform -translate-x-full lg:translate-x-0 h-screen select-none">
      <div>
        <div class="asir-sb-head">
          <div class="asir-brand-box">
            <img
              src="/img/logo-asir.png"
              alt="ASIR"
              class="w-9 h-9 rounded-lg object-contain shrink-0"
            />
            <div class="asir-sb-label min-w-0">
              <h1 class="asir-sb-title truncate">ASIR</h1>
              <p class="asir-sb-sub truncate">AGRO SIN RIESGO</p>
            </div>
          </div>

          <button
            type="button"
            id="btnColapsarSidebar"
            class="asir-collapse-btn hidden lg:inline-flex shrink-0"
            aria-label="Comprimir o expandir menú"
          >
            ${iconos.tresLineas}
          </button>
        </div>

        <div class="asir-user-box">
          <button
            type="button"
            id="btnUsuarioMenu"
            class="asir-user-btn"
            aria-expanded="false"
          >
            <div class="flex items-center gap-2.5 min-w-0">
              <span id="asirAvatarIniciales" class="asir-user-avatar">AS</span>
              <div class="asir-user-info min-w-0">
                <p id="lblUsuarioNombre" class="asir-user-name truncate">Usuario</p>
                <p id="lblUsuarioCorreo" class="asir-user-sub truncate">Cuenta ASIR</p>
              </div>
            </div>
            <span id="asirUserArrow" class="asir-user-arrow transition-transform duration-200">${iconos.chevron}</span>
          </button>

          <div id="asirUserPop" class="asir-user-pop">
            <span class="asir-pop-status text-[10.5px] font-semibold opacity-75 truncate">Cuenta activa</span>
            <button type="button" onclick="cerrarSesion()" class="asir-logout-action shrink-0">
              ${iconos.logout}
              <span>Salir</span>
            </button>
          </div>
        </div>

        <nav class="asir-nav-group">
          <a href="/alertas.html" class="asir-nav-link ${esActivo("/alertas.html") ? "is-active" : ""}">
            ${iconos.boletines}
            <span class="asir-sb-label truncate">Actualidad y Boletines</span>
          </a>
          <a href="/clima.html" class="asir-nav-link ${esActivo("/clima.html") ? "is-active" : ""}">
            ${iconos.clima}
            <span class="asir-sb-label truncate">Pronóstico y Alertas</span>
          </a>
          <a href="/parcelas.html" class="asir-nav-link ${esActivo("/parcelas.html") ? "is-active" : ""}">
            ${iconos.vistaCampo}
            <span class="asir-sb-label truncate">Vista de Campo</span>
          </a>
          <a href="/gestion-parcelas.html" class="asir-nav-link ${esActivo("/gestion-parcelas.html") ? "is-active" : ""}">
            ${iconos.parcelas}
            <span class="asir-sb-label truncate">Gestor de Parcelas</span>
          </a>
          <a href="/panel.html" class="asir-nav-link ${esActivo("/panel.html") ? "is-active" : ""}">
            ${iconos.sensores}
            <span class="asir-sb-label truncate">Sensores en Vivo</span>
          </a>
          <a href="/diseno2d.html" class="asir-nav-link ${esActivo("/diseno2d.html") ? "is-active" : ""}">
            ${iconos.diseno2d}
            <span class="asir-sb-label truncate">Diseñador 2D e IO</span>
          </a>
          <a href="/riego.html" class="asir-nav-link ${esActivo("/riego.html") ? "is-active" : ""}">
            ${iconos.riego}
            <span class="asir-sb-label truncate">Control de Riego</span>
          </a>
          <a href="/reportes.html" class="asir-nav-link ${esActivo("/reportes.html") ? "is-active" : ""}">
            ${iconos.reportes}
            <span class="asir-sb-label truncate">Reportes y Exportación</span>
          </a>
        </nav>
      </div>

      <div class="asir-sb-footer">
        <div id="asirModesBar" class="asir-modes-bar" role="group" aria-label="Tono de pantalla">
          <button type="button" data-screen-mode="predeterminado" class="asir-mode-chip" aria-label="Predeterminado">${iconos.tonoOscuro}</button>
          <button type="button" data-screen-mode="oscuro" class="asir-mode-chip" aria-label="Oscuro">${iconos.tonoNeutro}</button>
          <button type="button" data-screen-mode="claro" class="asir-mode-chip" aria-label="Claro">${iconos.tonoClaro}</button>
        </div>
      </div>
    </aside>
  `;

  try {
    const rawUser = localStorage.getItem("usuario_asir");
    if (rawUser) {
      const u = JSON.parse(rawUser);
      const nombre = (u.nombre || u.correo || "AS").trim();
      const partes = nombre.split(/\s+/);
      const iniciales =
        partes.length >= 2
          ? (partes[0][0] + partes[1][0]).toUpperCase()
          : nombre.slice(0, 2).toUpperCase();
      const avatarEl = document.getElementById("asirAvatarIniciales");
      if (avatarEl && iniciales) avatarEl.textContent = iniciales;
    }
  } catch (_) {}

  const btnUser = document.getElementById("btnUsuarioMenu");
  const userPop = document.getElementById("asirUserPop");
  const userArrow = document.getElementById("asirUserArrow");
  if (btnUser && userPop) {
    btnUser.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const abierto = userPop.classList.toggle("open");
      btnUser.setAttribute("aria-expanded", String(abierto));
      if (userArrow) {
        userArrow.style.transform = abierto ? "rotate(180deg)" : "rotate(0deg)";
      }
    });

    document.addEventListener("click", (ev) => {
      if (!userPop.contains(ev.target) && !btnUser.contains(ev.target)) {
        userPop.classList.remove("open");
        btnUser.setAttribute("aria-expanded", "false");
        if (userArrow) userArrow.style.transform = "rotate(0deg)";
      }
    });
  }

  const sidebarEl = document.getElementById("sidebar");
  const btnColapsar = document.getElementById("btnColapsarSidebar");
  const setColapsado = (estado) => {
    if (!sidebarEl) return;
    sidebarEl.classList.toggle("asir-collapsed", Boolean(estado));
    localStorage.setItem("asir_sidebar_colapsado", estado ? "1" : "0");
  };

  if (localStorage.getItem("asir_sidebar_colapsado") === "1") {
    setColapsado(true);
  }

  if (btnColapsar) {
    btnColapsar.addEventListener("click", () => {
      const estaColapsado = sidebarEl?.classList.contains("asir-collapsed");
      setColapsado(!estaColapsado);
    });
  }

  const chipsModo = Array.from(
    document.querySelectorAll("#asirModesBar .asir-mode-chip"),
  );
  let aplicandoTono = false;

  const aplicarTono = (modo) => {
    if (aplicandoTono) return;
    aplicandoTono = true;

    const valido = ["predeterminado", "oscuro", "claro"].includes(modo)
      ? modo
      : "predeterminado";

    chipsModo.forEach((chip) => {
      chip.classList.toggle("is-selected", chip.dataset.screenMode === valido);
    });

    if (typeof window.cambiarTemaASIR === "function") {
      window.cambiarTemaASIR(valido);
    } else {
      document.documentElement.setAttribute("data-theme", valido);
      localStorage.setItem("asir_tema_visual", valido);
    }

    aplicandoTono = false;
  };

  const inicial =
    localStorage.getItem("asir_tema_visual") ||
    document.documentElement.getAttribute("data-theme") ||
    "predeterminado";
  aplicarTono(inicial);

  window.addEventListener("asir:tema-cambiado", (ev) => {
    const nuevo = ev?.detail?.tema;
    if (nuevo) aplicarTono(nuevo);
  });

  chipsModo.forEach((chip) => {
    chip.addEventListener("click", () => {
      aplicarTono(chip.dataset.screenMode);
    });
  });

  const btnMenu = document.getElementById("btnMenu");
  if (btnMenu) {
    btnMenu.addEventListener("click", () => {
      if (sidebarEl) sidebarEl.classList.toggle("-translate-x-full");
    });
  }
});
