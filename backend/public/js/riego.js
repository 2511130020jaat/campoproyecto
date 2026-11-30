let campoActivoRiegoId = null;
let mapaRiego = null;
let capaPoligonoRiego = null;
let parcelasRiego = [];
let pronosticosRiego = {};
let programacionesCache = [];
let editHorarioId = null;
let filtrarHorariosPorParcela = true;

const STORAGE_INTERVALOS_KEY = "asir_intervalos_humedad_parcelas";

const PERFILES_CULTIVO_SUGERIDOS = {
  General: { min: 35, max: 65 },
  Palta: { min: 45, max: 75 },
  Vid: { min: 30, max: 55 },
  Arándano: { min: 50, max: 75 },
  Cítricos: { min: 40, max: 68 },
  Maíz: { min: 38, max: 65 },
  Tomate: { min: 45, max: 70 },
  Papa: { min: 42, max: 68 },
};

document.addEventListener("DOMContentLoaded", () => {
  prepararControlesEdicionFormulario();
  cargarTodoRiego();
});

async function cargarTodoRiego() {
  await cargarPronosticosRiego();
  await cargarSectoresRiego();
  await cargarProgramaciones();
  await cargarHistorialRiego();
}

async function cargarPronosticosRiego() {
  try {
    const res = await fetch("/api/alertas-agro/" + usuarioSesion.id);
    const lista = await res.json();
    if (Array.isArray(lista)) {
      lista.forEach((item) => {
        pronosticosRiego[item.id] = item.pronostico_6h || null;
      });
    }
  } catch (_) {}
}

function leerIntervalosGuardados() {
  try {
    const raw = localStorage.getItem(STORAGE_INTERVALOS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (_) {
    return {};
  }
}

function guardarIntervaloLocal(idParcela, min, max) {
  const mapa = leerIntervalosGuardados();
  mapa[String(idParcela)] = { min: Number(min), max: Number(max) };
  try {
    localStorage.setItem(STORAGE_INTERVALOS_KEY, JSON.stringify(mapa));
  } catch (_) {}
}

function obtenerIntervaloParcela(p) {
  const mapa = leerIntervalosGuardados();
  const guardado = mapa[String(p.id)];
  const minBase =
    p.umbral_humedad !== null &&
    p.umbral_humedad !== undefined &&
    !isNaN(parseFloat(p.umbral_humedad))
      ? parseFloat(p.umbral_humedad)
      : 35;

  if (
    guardado &&
    typeof guardado.min === "number" &&
    !isNaN(guardado.min) &&
    typeof guardado.max === "number" &&
    !isNaN(guardado.max)
  ) {
    return {
      min: guardado.min,
      max: Math.max(guardado.max, guardado.min + 5),
    };
  }

  return {
    min: minBase,
    max: Math.min(95, Math.max(minBase + 25, 65)),
  };
}

function descripcionModoCampo(modo, intervalo) {
  const min = intervalo?.min ?? 35;
  const max = intervalo?.max ?? 65;
  if (modo === "MANUAL_ON") {
    return "Abre el paso de agua manualmente de forma continua hasta que lo detengas.";
  }
  if (modo === "MANUAL_OFF") {
    return "Mantiene la válvula cerrada y suspende cualquier riego automático o programado.";
  }
  return `Riega automáticamente cuando baja de ${min}% hasta alcanzar ${max}% (intervalo ${min}%–${max}%) si no hay lluvia prevista.`;
}

function construirOpcionesSelectorParcelas(lista) {
  const porCampo = new Map();
  const independientes = [];

  lista.forEach((p) => {
    const cg = (p.campo_general || "").trim();
    if (cg) {
      if (!porCampo.has(cg)) porCampo.set(cg, []);
      porCampo.get(cg).push(p);
    } else {
      independientes.push(p);
    }
  });

  const formatoItem = (p) => {
    const nom = p.parcela || p.nombre || "Parcela #" + p.id;
    const cult = p.cultivo || "General";
    return `<option value="${p.id}">📍 #${p.id} • ${nom} (${cult})</option>`;
  };

  let html = "";
  porCampo.forEach((items, nombreCampo) => {
    html += `<optgroup label="🏡 ${nombreCampo} (${items.length})">`;
    html += items.map(formatoItem).join("");
    html += `</optgroup>`;
  });

  if (independientes.length > 0) {
    html += `<optgroup label="🌱 Parcelas independientes (${independientes.length})">`;
    html += independientes.map(formatoItem).join("");
    html += `</optgroup>`;
  }

  return html;
}

// =========================================================================
// 1. MAPA Y TARJETAS DE CONTROL POR PARCELA / CAMPO
// =========================================================================

function inicializarMapaRiego() {
  const cont = document.getElementById("mapaRiegoSector");
  if (!cont || mapaRiego) return;

  mapaRiego = L.map("mapaRiegoSector", {
    zoomControl: true,
    attributionControl: false,
  }).setView([-12.046374, -77.042793], 15);

  L.tileLayer("https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}", {
    maxZoom: 21,
    subdomains: ["mt0", "mt1", "mt2", "mt3"],
  }).addTo(mapaRiego);

  capaPoligonoRiego = L.layerGroup().addTo(mapaRiego);
}

function refrescarTamanoMapaRiego() {
  if (!mapaRiego) return;
  mapaRiego.invalidateSize();
  setTimeout(() => mapaRiego && mapaRiego.invalidateSize(), 150);
  setTimeout(() => mapaRiego && mapaRiego.invalidateSize(), 400);
}

function actualizarMapaRiegoSector(parcela) {
  if (!mapaRiego) {
    inicializarMapaRiego();
  }
  if (!mapaRiego) return;

  capaPoligonoRiego.clearLayers();
  let bounds = null;

  if (parcela && parcela.poligono_json) {
    try {
      const geo =
        typeof parcela.poligono_json === "string"
          ? JSON.parse(parcela.poligono_json)
          : parcela.poligono_json;
      if (Array.isArray(geo) && geo.length >= 3) {
        const poly = L.polygon(geo, {
          color: "#2CC56A",
          weight: 2.5,
          fillColor: "#2CC56A",
          fillOpacity: 0.22,
        }).addTo(capaPoligonoRiego);

        bounds = poly.getBounds();
        mapaRiego.fitBounds(bounds, { padding: [20, 20], maxZoom: 18 });
      }
    } catch (_) {}
  }

  if (!bounds && parcela && parcela.latitud && parcela.longitud) {
    const lat = parseFloat(parcela.latitud);
    const lng = parseFloat(parcela.longitud);
    if (!isNaN(lat) && !isNaN(lng)) {
      mapaRiego.setView([lat, lng], 17);
      L.marker([lat, lng]).addTo(capaPoligonoRiego);
    }
  }

  const lblMeta = document.getElementById("lblMetaMapaRiego");
  if (lblMeta && parcela) {
    lblMeta.innerText = `#${parcela.id} • ${parcela.parcela || parcela.nombre}`;
  }

  refrescarTamanoMapaRiego();
}

function sincronizarSelectorHorariosConParcela(idParcela) {
  const parcela = parcelasRiego.find((p) => String(p.id) === String(idParcela));
  const lblTurno = document.getElementById("lblParcelaTurnoSincronizada");
  if (lblTurno) {
    lblTurno.innerText = parcela
      ? `#${parcela.id} - ${parcela.parcela || parcela.nombre || "Parcela #" + parcela.id}`
      : "--";
  }

  actualizarEtiquetaFiltroHorarios();
  renderizarTablaProgramaciones();
}

function alternarFiltroHorariosParcela() {
  filtrarHorariosPorParcela = !filtrarHorariosPorParcela;
  actualizarEtiquetaFiltroHorarios();
  renderizarTablaProgramaciones();
}

function actualizarEtiquetaFiltroHorarios() {
  const lbl = document.getElementById("lblFiltroHorariosParcela");
  const btn = document.getElementById("btnAlternarFiltroHorarios");
  const parcela = parcelasRiego.find(
    (p) => String(p.id) === String(campoActivoRiegoId),
  );
  const nombreParc = parcela
    ? parcela.parcela || parcela.nombre || `Parcela #${parcela.id}`
    : "Parcela activa";

  if (lbl) {
    lbl.innerText = filtrarHorariosPorParcela
      ? `Filtrado: ${nombreParc}`
      : "Mostrando todas las parcelas";
  }
  if (btn) {
    btn.innerText = filtrarHorariosPorParcela
      ? "Ver todos"
      : "Filtrar parcela activa";
  }
}

function seleccionarCampoRiegoActivo(idCampo) {
  if (!idCampo) return;
  campoActivoRiegoId = idCampo;

  const selFiltro = document.getElementById("selCampoFiltroRiego");
  if (selFiltro) selFiltro.value = String(idCampo);

  sincronizarSelectorHorariosConParcela(idCampo);

  const parcela =
    parcelasRiego.find((p) => String(p.id) === String(idCampo)) ||
    parcelasRiego[0];
  if (parcela) {
    renderizarTarjetaSectorActivo(parcela);
    actualizarMapaRiegoSector(parcela);
  }
}

function renderizarTarjetaSectorActivo(p) {
  const grid = document.getElementById("gridSectoresRiego");
  if (!grid) return;

  const nombre = p.parcela || p.nombre || "Parcela #" + p.id;
  const campoGeneral = p.campo_general ? `${p.campo_general} • ` : "";
  const cultivoActual = p.cultivo || "General";
  const mac = p.codigo_mac || "Sin sensor";
  const modo = p.modo_riego || "AUTO";
  const intervalo = obtenerIntervaloParcela(p);
  const p6 = pronosticosRiego[p.id];

  let badgeEstado = "";

  if (modo === "MANUAL_ON") {
    badgeEstado =
      '<span class="bg-emerald-500/20 text-emerald-300 text-[11px] px-2.5 py-0.5 rounded-full font-bold animate-pulse">💧 REGANDO AHORA</span>';
  } else if (modo === "MANUAL_OFF") {
    badgeEstado =
      '<span class="bg-rose-500/20 text-rose-300 text-[11px] px-2.5 py-0.5 rounded-full font-bold">🛑 APAGADO</span>';
  } else {
    badgeEstado =
      '<span class="bg-sky-500/20 text-sky-300 text-[11px] px-2.5 py-0.5 rounded-full font-bold">🤖 INTELIGENTE</span>';
  }

  const avisoClima =
    p6 && p6.lluviaInminente
      ? `<div class="bg-sky-500/15 text-sky-300 text-[11px] px-3 py-1.5 rounded-lg font-medium">🌦️ Lluvia prevista (${p6.maxProb6h}% en ${p6.horasHastaLluvia}h): el modo Inteligente pospondrá el riego.</div>`
      : "";

  const clsAuto =
    modo === "AUTO"
      ? "bg-sky-600 text-white"
      : "btn-modo-no-activo text-slate-200 hover:text-white";
  const clsOn =
    modo === "MANUAL_ON"
      ? "bg-emerald-600 text-white"
      : "btn-modo-no-activo text-slate-200 hover:text-white";
  const clsOff =
    modo === "MANUAL_OFF"
      ? "bg-rose-600 text-white"
      : "btn-modo-no-activo text-slate-200 hover:text-white";

  const opcionesCultivo = Object.keys(PERFILES_CULTIVO_SUGERIDOS);
  const esConocido = opcionesCultivo.some(
    (c) => c.toLowerCase() === String(cultivoActual).trim().toLowerCase(),
  );

  grid.innerHTML = `
    <div class="tarjeta-sector-riego p-4 space-y-4">
      <div class="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-800">
        <div>
          <span class="text-xs font-mono text-sky-400 font-bold">${campoGeneral}Campo #${p.id}</span>
          <h4 class="text-base font-bold text-white">${nombre}</h4>
          <p class="text-xs text-slate-300">🌱 Cultivo: <strong class="text-emerald-300">${cultivoActual}</strong> • MAC: ${mac}</p>
        </div>
        ${badgeEstado}
      </div>

      ${avisoClima}

      <div>
        <label class="block text-[11px] font-semibold text-slate-200 mb-1.5 uppercase">Modo de Operación</label>
        <div class="grid grid-cols-3 gap-1 bg-black/50 p-1 rounded-xl text-xs text-center font-bold">
          <button type="button" onclick="cambiarModoRiego(${p.id}, 'AUTO')" class="py-2 rounded-lg transition cursor-pointer ${clsAuto}">🤖 Inteligente</button>
          <button type="button" onclick="cambiarModoRiego(${p.id}, 'MANUAL_ON')" class="py-2 rounded-lg transition cursor-pointer ${clsOn}">💧 Manual ON</button>
          <button type="button" onclick="cambiarModoRiego(${p.id}, 'MANUAL_OFF')" class="py-2 rounded-lg transition cursor-pointer ${clsOff}">🛑 Apagado</button>
        </div>
        <p class="text-[11px] text-slate-300 mt-2">${descripcionModoCampo(modo, intervalo)}</p>
      </div>

      <div class="pt-3 border-t border-slate-800 space-y-3">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label for="selPerfilCultivo_${p.id}" class="block text-[11px] font-semibold text-slate-200 mb-1">
              Cultivo o Planta
            </label>
            <select
              id="selPerfilCultivo_${p.id}"
              onchange="aplicarSugerenciaCultivo(${p.id})"
              class="w-full bg-white text-slate-900 text-xs font-medium rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              ${opcionesCultivo
                .map((c) => {
                  const sel =
                    c.toLowerCase() ===
                    String(cultivoActual).trim().toLowerCase()
                      ? "selected"
                      : "";
                  return `<option value="${c}" ${sel}>${c}</option>`;
                })
                .join("")}
              <option value="__custom__" ${!esConocido ? "selected" : ""}>Personalizado / Otra planta</option>
            </select>
          </div>

          <div>
            <label for="inpCultivo_${p.id}" class="block text-[11px] font-semibold text-slate-200 mb-1">
              Nombre de Cultivo / Planta
            </label>
            <div class="flex gap-1.5">
              <input
                type="text"
                id="inpCultivo_${p.id}"
                value="${cultivoActual}"
                placeholder="Ej. Palta Hass, Vid..."
                class="w-full bg-white text-slate-900 text-xs font-medium rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <button
                type="button"
                onclick="guardarCultivoParcela(${p.id})"
                class="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition shrink-0 cursor-pointer"
              >
                Guardar
              </button>
            </div>
          </div>
        </div>

        <div>
          <div class="flex justify-between items-center text-xs mb-1.5">
            <span class="text-slate-200 font-semibold">Intervalo de Humedad Deseado (%):</span>
            <span id="lblRangoActual_${p.id}" class="font-mono text-sky-400 font-black">${intervalo.min}% – ${intervalo.max}%</span>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <div class="flex items-center gap-1.5">
              <span class="text-[11px] text-slate-200 font-mono">Mín:</span>
              <input
                type="number"
                id="inpUmbralMin_${p.id}"
                value="${intervalo.min}"
                min="5"
                max="90"
                class="w-20 bg-white text-slate-900 text-xs font-semibold rounded-lg px-2 py-1 font-mono focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
            <div class="flex items-center gap-1.5">
              <span class="text-[11px] text-slate-200 font-mono">Máx:</span>
              <input
                type="number"
                id="inpUmbralMax_${p.id}"
                value="${intervalo.max}"
                min="10"
                max="100"
                class="w-20 bg-white text-slate-900 text-xs font-semibold rounded-lg px-2 py-1 font-mono focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
            <button
              type="button"
              onclick="guardarIntervaloHumedad(${p.id})"
              class="bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold px-3 py-1 rounded-lg transition cursor-pointer"
            >
              Guardar Intervalo
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function aplicarSugerenciaCultivo(idParcela) {
  const sel = document.getElementById("selPerfilCultivo_" + idParcela);
  const inpCultivo = document.getElementById("inpCultivo_" + idParcela);
  const inpMin = document.getElementById("inpUmbralMin_" + idParcela);
  const inpMax = document.getElementById("inpUmbralMax_" + idParcela);
  if (!sel) return;

  const val = sel.value;
  if (val !== "__custom__") {
    if (inpCultivo) inpCultivo.value = val;
    const perfil = PERFILES_CULTIVO_SUGERIDOS[val];
    if (perfil && inpMin && inpMax) {
      inpMin.value = perfil.min;
      inpMax.value = perfil.max;
    }
  } else if (inpCultivo) {
    inpCultivo.focus();
  }
}

async function guardarCultivoParcela(idParcela) {
  const inpCultivo = document.getElementById("inpCultivo_" + idParcela);
  const parcela = parcelasRiego.find((p) => String(p.id) === String(idParcela));
  if (!inpCultivo || !parcela) return;

  const cultivoLimpio = inpCultivo.value.trim();
  if (!cultivoLimpio) {
    alert("Ingresa el nombre del cultivo o planta.");
    return;
  }

  let poligonoArr = null;
  if (parcela.poligono_json) {
    try {
      poligonoArr =
        typeof parcela.poligono_json === "string"
          ? JSON.parse(parcela.poligono_json)
          : parcela.poligono_json;
    } catch (_) {}
  }

  try {
    const res = await fetch("/api/parcelas/" + idParcela, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id_usuario: usuarioSesion.id,
        id_campo: parcela.id_campo ?? null,
        campo_general: parcela.campo_general ?? null,
        nombre: parcela.parcela || parcela.nombre || `Parcela #${idParcela}`,
        cultivo: cultivoLimpio,
        latitud: parcela.latitud ?? null,
        longitud: parcela.longitud ?? null,
        codigo_mac: parcela.codigo_mac ?? null,
        poligono: poligonoArr,
        area_m2: parcela.area_m2 ?? null,
      }),
    });

    if (res.ok) {
      alert("✅ Cultivo actualizado a: " + cultivoLimpio);
      await cargarSectoresRiego();
    } else {
      const errData = await res.json().catch(() => ({}));
      alert(errData.error || "No se pudo actualizar el cultivo.");
    }
  } catch (_) {
    alert("Error de conexión al guardar el cultivo.");
  }
}

async function guardarIntervaloHumedad(idParcela) {
  const inpMin = document.getElementById("inpUmbralMin_" + idParcela);
  const inpMax = document.getElementById("inpUmbralMax_" + idParcela);
  if (!inpMin || !inpMax) return;

  const min = parseFloat(inpMin.value);
  const max = parseFloat(inpMax.value);

  if (isNaN(min) || min < 5 || min > 90) {
    alert("Ingresa una humedad mínima válida entre 5% y 90%.");
    return;
  }
  if (isNaN(max) || max < 10 || max > 100 || max <= min) {
    alert("Ingresa una humedad máxima mayor que la mínima (hasta 100%).");
    return;
  }

  try {
    const res = await fetch("/api/parcelas/" + idParcela + "/umbral", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ umbral: min }),
    });

    if (res.ok) {
      guardarIntervaloLocal(idParcela, min, max);
      alert(`✅ Intervalo de humedad guardado: ${min}% – ${max}%`);
      await cargarSectoresRiego();
    } else {
      alert("No se pudo actualizar el umbral en el servidor.");
    }
  } catch (_) {
    alert("Error al guardar el intervalo de humedad.");
  }
}

async function cambiarModoRiego(idParcela, nuevoModo) {
  await cambiarModoSector(idParcela, nuevoModo);
}

async function cargarSectoresRiego() {
  const grid = document.getElementById("gridSectoresRiego");
  const lblResumen = document.getElementById("lblResumenValvulas");

  try {
    const res = await fetch("/api/parcelas?id_usuario=" + usuarioSesion.id);
    parcelasRiego = await res.json();

    const kpiAuto = document.getElementById("kpiCamposAuto");
    const kpiDetalle = document.getElementById("kpiDetalleCampos");

    if (!parcelasRiego || parcelasRiego.length === 0) {
      if (lblResumen) lblResumen.innerText = "0 campos registrados";
      if (kpiAuto) kpiAuto.innerText = "0 / 0";
      if (kpiDetalle) kpiDetalle.innerText = "(sin campos)";
      if (grid) {
        grid.innerHTML =
          '<div class="tarjeta-sector-riego p-6 text-center">' +
          '<p class="text-sm text-slate-300">Aún no tienes campos registrados.</p>' +
          '<a href="/gestion-parcelas.html" class="inline-block mt-3 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold px-4 py-2 rounded-lg">' +
          "➕ Registrar Mi Primer Campo</a></div>";
      }
      return;
    }

    const enAuto = parcelasRiego.filter(
      (p) => (p.modo_riego || "AUTO") === "AUTO",
    ).length;
    const forzadosOn = parcelasRiego.filter(
      (p) => p.modo_riego === "MANUAL_ON",
    ).length;

    if (kpiAuto) kpiAuto.innerText = `${enAuto} / ${parcelasRiego.length}`;
    if (kpiDetalle) kpiDetalle.innerText = `(${forzadosOn} en manual)`;

    if (lblResumen) {
      lblResumen.innerText =
        parcelasRiego.length +
        (parcelasRiego.length === 1 ? " campo" : " campos") +
        " • " +
        enAuto +
        " en modo Inteligente";
    }

    const selFiltro = document.getElementById("selCampoFiltroRiego");
    if (selFiltro) {
      selFiltro.innerHTML = construirOpcionesSelectorParcelas(parcelasRiego);

      if (
        !campoActivoRiegoId ||
        !parcelasRiego.some((p) => String(p.id) === String(campoActivoRiegoId))
      ) {
        campoActivoRiegoId = parcelasRiego[0].id;
      }
      selFiltro.value = String(campoActivoRiegoId);
    }

    if (campoActivoRiegoId) {
      seleccionarCampoRiegoActivo(campoActivoRiegoId);
    }
  } catch (err) {
    console.error("Error cargando sectores de riego:", err);
  }
}

async function cambiarModoSector(idParcela, nuevoModo) {
  try {
    const res = await fetch("/api/parcelas/" + idParcela + "/modo", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ modo: nuevoModo }),
    });

    if (res.ok) {
      await cargarSectoresRiego();
      await cargarHistorialRiego();
    }
  } catch (_) {
    alert("Error de conexión al cambiar modo de riego.");
  }
}

async function apagarTodoEmergencia() {
  if (!parcelasRiego || parcelasRiego.length === 0) return;

  const confirmar = confirm(
    "¿Deseas cerrar inmediatamente el riego en TODOS tus campos?",
  );
  if (!confirmar) return;

  try {
    await Promise.all(
      parcelasRiego.map((p) =>
        fetch("/api/parcelas/" + p.id + "/modo", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ modo: "MANUAL_OFF" }),
        }),
      ),
    );
    await cargarSectoresRiego();
    await cargarHistorialRiego();
  } catch (_) {
    alert("Error al ejecutar parada general.");
  }
}

// =========================================================================
// 2. VALIDACIÓN ANTI-SOLAPAMIENTO Y EDICIÓN DE HORARIOS SEMANALES
// =========================================================================

function prepararControlesEdicionFormulario() {
  const form = document.querySelector('form[onsubmit*="crearProgramacion"]');
  if (!form) return;

  const btnSubmit = form.querySelector('button[type="submit"]');
  if (!btnSubmit) return;

  if (!document.getElementById("alertaConflictoHorario")) {
    const alertaDiv = document.createElement("div");
    alertaDiv.id = "alertaConflictoHorario";
    alertaDiv.className =
      "hidden bg-amber-500/15 text-amber-300 text-xs p-3 rounded-xl space-y-2";
    btnSubmit.parentNode.insertBefore(alertaDiv, btnSubmit);
  }

  if (!document.getElementById("grupoBotonesHorario")) {
    const wrapper = document.createElement("div");
    wrapper.id = "grupoBotonesHorario";
    wrapper.className = "flex gap-2";
    btnSubmit.parentNode.insertBefore(wrapper, btnSubmit);
    btnSubmit.id = "btnGuardarHorario";
    wrapper.appendChild(btnSubmit);

    const btnCancel = document.createElement("button");
    btnCancel.type = "button";
    btnCancel.id = "btnCancelarEdicionHorario";
    btnCancel.onclick = cancelarEdicionHorario;
    btnCancel.className =
      "hidden bg-slate-500/20 hover:bg-slate-500/30 text-slate-300 font-semibold px-4 py-2.5 rounded-xl text-xs transition cursor-pointer";
    btnCancel.innerText = "Cancelar";
    wrapper.appendChild(btnCancel);
  }

  ["txtHoraInicio", "txtDuracion"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("change", ocultarAlertaConflicto);
  });
}

function horaATotalMinutos(horaStr) {
  const [hh, mm] = String(horaStr || "00:00")
    .split(":")
    .map(Number);
  return (isNaN(hh) ? 0 : hh) * 60 + (isNaN(mm) ? 0 : mm);
}

function minutosAHoraStr(totalMin) {
  const norm = ((totalMin % 1440) + 1440) % 1440;
  const hh = String(Math.floor(norm / 60)).padStart(2, "0");
  const mm = String(norm % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

function detectarConflictoLocal(
  idParcela,
  diasSeleccionados,
  horaInicio,
  duracionMin,
  excluirId = null,
) {
  const iniNuevo = horaATotalMinutos(horaInicio);
  const finNuevo = iniNuevo + duracionMin;

  for (const h of programacionesCache) {
    if (String(h.id_parcela) !== String(idParcela)) continue;
    if (excluirId && String(h.id) === String(excluirId)) continue;

    const diasExistentes = String(h.dias_semana || "")
      .split(",")
      .map((d) => d.trim())
      .filter(Boolean);

    const diasComunes = diasSeleccionados.filter((d) =>
      diasExistentes.includes(d),
    );
    if (diasComunes.length === 0) continue;

    const iniExist = horaATotalMinutos(h.hora_inicio);
    const finExist = iniExist + (parseInt(h.duracion_minutos, 10) || 15);

    if (iniNuevo < finExist && iniExist < finNuevo) {
      return {
        id: h.id,
        diasComunes,
        horaInicio: h.hora_inicio,
        horaFin: minutosAHoraStr(finExist),
        duracion: h.duracion_minutos,
      };
    }
  }

  return null;
}

function mostrarAlertaConflicto(mensaje, idTurnoConflicto = null) {
  const box = document.getElementById("alertaConflictoHorario");
  if (!box) {
    alert(mensaje);
    return;
  }

  box.innerHTML = `
    <p class="font-semibold leading-relaxed">⚠️ ${mensaje}</p>
    ${
      idTurnoConflicto
        ? `<button type="button" onclick="editarHorario(${idTurnoConflicto})" class="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] px-3 py-1.5 rounded-lg transition cursor-pointer">
            ✏️ Editar ese turno existente en lugar de duplicarlo
          </button>`
        : ""
    }
  `;
  box.classList.remove("hidden");
}

function ocultarAlertaConflicto() {
  const box = document.getElementById("alertaConflictoHorario");
  if (box) {
    box.classList.add("hidden");
    box.innerHTML = "";
  }
}

function toggleDia(btn) {
  ocultarAlertaConflicto();
  const activo = btn.classList.contains("bg-sky-600");
  if (activo) {
    btn.className =
      "dia-pill bg-slate-500/15 text-slate-400 font-bold text-xs py-2 rounded-lg transition cursor-pointer";
  } else {
    btn.className =
      "dia-pill bg-sky-600 text-white font-bold text-xs py-2 rounded-lg transition cursor-pointer";
  }
}

function editarHorario(id) {
  const turno = programacionesCache.find((h) => String(h.id) === String(id));
  if (!turno) return;

  ocultarAlertaConflicto();
  editHorarioId = turno.id;

  if (String(turno.id_parcela) !== String(campoActivoRiegoId)) {
    seleccionarCampoRiegoActivo(turno.id_parcela);
  }

  const diasActivos = String(turno.dias_semana || "")
    .split(",")
    .map((d) => d.trim());

  document.querySelectorAll(".dia-pill").forEach((btn) => {
    const marcado = diasActivos.includes(btn.dataset.dia);
    btn.className = marcado
      ? "dia-pill bg-sky-600 text-white font-bold text-xs py-2 rounded-lg transition cursor-pointer"
      : "dia-pill bg-slate-500/15 text-slate-400 font-bold text-xs py-2 rounded-lg transition cursor-pointer";
  });

  const inputHora = document.getElementById("txtHoraInicio");
  const inputDur = document.getElementById("txtDuracion");
  if (inputHora) inputHora.value = turno.hora_inicio;
  if (inputDur) inputDur.value = turno.duracion_minutos;

  const btnGuardar = document.getElementById("btnGuardarHorario");
  const btnCancel = document.getElementById("btnCancelarEdicionHorario");

  if (btnGuardar) {
    btnGuardar.innerText = "💾 Actualizar Turno #" + turno.id;
    btnGuardar.className =
      "flex-grow bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold py-2.5 rounded-xl text-xs transition cursor-pointer";
  }
  if (btnCancel) {
    btnCancel.classList.remove("hidden");
  }

  if (inputHora) {
    inputHora.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

function cancelarEdicionHorario() {
  editHorarioId = null;
  ocultarAlertaConflicto();

  const btnGuardar = document.getElementById("btnGuardarHorario");
  const btnCancel = document.getElementById("btnCancelarEdicionHorario");

  if (btnGuardar) {
    btnGuardar.innerText = "➕ Guardar Horario";
    btnGuardar.className =
      "w-full bg-sky-600 hover:bg-sky-500 text-white font-bold py-2.5 rounded-xl text-xs transition cursor-pointer";
  }
  if (btnCancel) {
    btnCancel.classList.add("hidden");
  }
}

async function crearProgramacion(e) {
  e.preventDefault();
  ocultarAlertaConflicto();

  const id_parcela = campoActivoRiegoId || "";
  const hora_inicio = document.getElementById("txtHoraInicio").value;
  const duracion_minutos =
    parseInt(document.getElementById("txtDuracion").value, 10) || 15;

  if (!id_parcela) {
    alert("Selecciona una parcela arriba primero.");
    return;
  }

  const diasSeleccionados = Array.from(
    document.querySelectorAll(".dia-pill.bg-sky-600"),
  ).map((b) => b.dataset.dia);

  if (diasSeleccionados.length === 0) {
    alert("Selecciona al menos un día de la semana.");
    return;
  }

  const conflicto = detectarConflictoLocal(
    id_parcela,
    diasSeleccionados,
    hora_inicio,
    duracion_minutos,
    editHorarioId,
  );

  if (conflicto) {
    mostrarAlertaConflicto(
      `Horario repetido o superpuesto en ${conflicto.diasComunes.join(", ")}: ya existe un turno de ${conflicto.horaInicio} a ${conflicto.horaFin} (${conflicto.duracion} min) en este campo.`,
      conflicto.id,
    );
    return;
  }

  const esEdicion = editHorarioId !== null;
  const url = esEdicion
    ? "/api/riego/programaciones/" + editHorarioId
    : "/api/riego/programaciones";
  const metodo = esEdicion ? "PUT" : "POST";

  try {
    const res = await fetch(url, {
      method: metodo,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id_parcela,
        dias_semana: diasSeleccionados.join(","),
        hora_inicio,
        duracion_minutos,
      }),
    });

    const data = await res.json();
    if (res.ok) {
      cancelarEdicionHorario();
      await cargarProgramaciones();
      await cargarHistorialRiego();
    } else {
      mostrarAlertaConflicto(
        data.error || "No se pudo guardar el horario",
        data.conflicto?.id_conflicto || null,
      );
    }
  } catch (_) {
    alert("Error de conexión con el servidor.");
  }
}

function obtenerNombresCampoYParcela(
  idParcela,
  fallbackParcela = "",
  fallbackCampo = "",
) {
  const parc = parcelasRiego.find((p) => String(p.id) === String(idParcela));
  const nombreParcela =
    fallbackParcela || parc?.parcela || parc?.nombre || `Parcela #${idParcela}`;
  const nombreCampo =
    fallbackCampo ||
    (parc?.campo_general && String(parc.campo_general).trim()) ||
    "Campo general";
  return { nombreCampo, nombreParcela };
}

function renderizarTablaProgramaciones() {
  const tbody = document.getElementById("tablaProgramaciones");
  const contador = document.getElementById("contadorHorarios");
  if (!tbody || !contador) return;

  const listaVisible =
    filtrarHorariosPorParcela && campoActivoRiegoId
      ? programacionesCache.filter(
          (h) => String(h.id_parcela) === String(campoActivoRiegoId),
        )
      : programacionesCache;

  contador.innerText =
    listaVisible.length +
    (listaVisible.length === 1 ? " horario" : " horarios");

  if (listaVisible.length === 0) {
    const msg =
      filtrarHorariosPorParcela && campoActivoRiegoId
        ? "No hay horarios programados para la parcela seleccionada. Puedes crear uno a la izquierda o pulsar «Ver todos»."
        : "Aún no hay horarios programados. Configura uno en el formulario izquierdo.";
    tbody.innerHTML =
      '<tr><td colspan="7" class="p-6 text-center text-slate-400 text-xs">' +
      msg +
      "</td></tr>";
    return;
  }

  tbody.innerHTML = "";
  listaVisible.forEach((h) => {
    const { nombreCampo, nombreParcela } = obtenerNombresCampoYParcela(
      h.id_parcela,
      h.parcela,
      h.campo_general,
    );

    const diasBadges = String(h.dias_semana || "")
      .split(",")
      .map(
        (d) =>
          '<span class="inline-block bg-sky-500/15 text-sky-400 font-bold text-[10px] px-1.5 py-0.5 rounded">' +
          d +
          "</span>",
      )
      .join(" ");

    const iniMin = horaATotalMinutos(h.hora_inicio);
    const horaFin = minutosAHoraStr(
      iniMin + (parseInt(h.duracion_minutos, 10) || 15),
    );

    const activo = Number(h.activo) === 1;
    const clsFila = activo ? "" : "opacity-50";
    const clsEstado = activo
      ? "bg-emerald-500/15 text-emerald-500"
      : "bg-slate-500/15 text-slate-400";

    tbody.innerHTML +=
      '<tr class="hover:bg-slate-500/5 transition ' +
      clsFila +
      '">' +
      '<td class="p-3 font-medium text-slate-300">' +
      nombreCampo +
      "</td>" +
      '<td class="p-3 font-semibold text-slate-200">' +
      nombreParcela +
      "</td>" +
      '<td class="p-3 space-x-1">' +
      diasBadges +
      "</td>" +
      '<td class="p-3 font-mono font-bold text-amber-500 whitespace-nowrap">' +
      h.hora_inicio +
      ' <span class="text-slate-400 font-normal">→ ' +
      horaFin +
      "</span></td>" +
      '<td class="p-3 text-xs text-slate-400">' +
      h.duracion_minutos +
      " min</td>" +
      '<td class="p-3">' +
      '<button type="button" onclick="alternarEstadoHorario(' +
      h.id +
      ", " +
      (activo ? 0 : 1) +
      ')" class="text-xs font-bold px-2.5 py-1 rounded-full transition cursor-pointer ' +
      clsEstado +
      '">' +
      (activo ? "● Activo" : "○ Pausado") +
      "</button></td>" +
      '<td class="p-3 text-right space-x-1.5 whitespace-nowrap">' +
      '<button type="button" onclick="editarHorario(' +
      h.id +
      ')" title="Editar horario" class="bg-amber-500/15 hover:bg-amber-500/25 text-amber-500 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer">✏️</button>' +
      '<button type="button" onclick="eliminarHorario(' +
      h.id +
      ')" title="Eliminar horario" class="bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer">🗑️</button>' +
      "</td></tr>";
  });
}

async function cargarProgramaciones() {
  try {
    const res = await fetch(
      "/api/riego/programaciones?id_usuario=" + usuarioSesion.id,
    );
    const lista = await res.json();
    programacionesCache = Array.isArray(lista) ? lista : [];
    renderizarTablaProgramaciones();
  } catch (err) {
    console.error("Error cargando programaciones:", err);
  }
}

async function alternarEstadoHorario(id, nuevoEstado) {
  if (nuevoEstado === 1) {
    const turno = programacionesCache.find((h) => String(h.id) === String(id));
    if (turno) {
      const dias = String(turno.dias_semana || "")
        .split(",")
        .map((d) => d.trim());
      const conflicto = detectarConflictoLocal(
        turno.id_parcela,
        dias,
        turno.hora_inicio,
        parseInt(turno.duracion_minutos, 10) || 15,
        id,
      );
      if (conflicto) {
        alert(
          `⚠️ No se puede activar porque se cruza en ${conflicto.diasComunes.join(", ")} con otro turno (${conflicto.horaInicio} a ${conflicto.horaFin}). Edita o elimina uno de ellos primero.`,
        );
        return;
      }
    }
  }

  try {
    await fetch("/api/riego/programaciones/" + id + "/estado", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ activo: nuevoEstado }),
    });
    cargarProgramaciones();
  } catch (err) {
    console.error(err);
  }
}

async function eliminarHorario(id) {
  if (!confirm("¿Eliminar esta programación de riego?")) return;
  try {
    await fetch("/api/riego/programaciones/" + id, { method: "DELETE" });
    if (String(editHorarioId) === String(id)) {
      cancelarEdicionHorario();
    }
    cargarProgramaciones();
  } catch (err) {
    console.error(err);
  }
}

// =========================================================================
// 3. HISTORIAL DE EVENTOS
// =========================================================================

async function cargarHistorialRiego() {
  const tbody = document.getElementById("tablaHistorialRiego");
  const kpiEvitados = document.getElementById("kpiRiegosEvitados");
  const kpiDetalleClima = document.getElementById("kpiResumenClimaDetalle");

  try {
    const res = await fetch(
      "/api/riego/historial?id_usuario=" + usuarioSesion.id,
    );
    const eventos = await res.json();

    const pospuestos = (eventos || []).filter(
      (ev) => ev.accion === "RIEGO POSPUESTO",
    );

    if (kpiEvitados) {
      kpiEvitados.innerText =
        pospuestos.length + (pospuestos.length === 1 ? " turno" : " turnos");
    }
    if (kpiDetalleClima) {
      kpiDetalleClima.innerText = "Monitoreo activo";
    }

    if (!tbody) return;

    if (!eventos || eventos.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="6" class="p-6 text-center text-slate-500 text-xs">' +
        "Sin eventos de riego registrados todavía." +
        "</td></tr>";
      return;
    }

    tbody.innerHTML = "";
    eventos.forEach((ev) => {
      const idParc = ev.id_parcela ?? ev.parcela_id ?? "";
      const { nombreCampo, nombreParcela } = obtenerNombresCampoYParcela(
        idParc,
        ev.parcela,
        ev.campo_general,
      );

      let colorAccion = "text-emerald-600";
      if (ev.accion === "RIEGO POSPUESTO") colorAccion = "text-sky-600";
      else if (ev.accion === "RIEGO DETENIDO") colorAccion = "text-slate-500";

      tbody.innerHTML +=
        '<tr class="hover:bg-slate-50 transition">' +
        '<td class="py-3 px-3.5 font-medium text-slate-600">' +
        nombreCampo +
        "</td>" +
        '<td class="py-3 px-3.5 font-semibold text-slate-900">' +
        nombreParcela +
        "</td>" +
        '<td class="py-3 px-3.5"><span class="bg-slate-100 border border-slate-200 text-sky-700 text-[11px] font-mono px-2 py-0.5 rounded">' +
        ev.origen +
        "</span></td>" +
        '<td class="py-3 px-3.5 font-bold text-xs ' +
        colorAccion +
        '">' +
        ev.accion +
        "</td>" +
        '<td class="py-3 px-3.5 text-xs text-slate-700">' +
        (ev.detalle || "--") +
        "</td>" +
        '<td class="py-3 px-3.5 text-xs text-slate-500 font-mono whitespace-nowrap">' +
        new Date(ev.fecha_registro).toLocaleString() +
        "</td></tr>";
    });
  } catch (err) {
    console.error("Error cargando historial:", err);
  }
}
