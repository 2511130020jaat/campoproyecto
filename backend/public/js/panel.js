let parcelasNodos = [];
let camposRegistrados = [];
let esquemasIoPorParcela = {};
let lecturasPorParcela = {};
let parcelaSeleccionadaId = null;
let campoSeleccionadoNombre = null;
let modoSeleccionSuperior = "parcela"; // "parcela" | "campo"
let nodoIoSeleccionadoKey = null;
let filtroTipoElemento = "sensores"; // "sensores" | "valvulas"
let variableClimaActiva = "temperatura"; // "temperatura" | "humedad_aire" | "ambos"
let posicionNodoClimaLatLng = null;

let mapaPanel = null;
let capaMarcadoresNodos = null;
let capaPoligonoPanel = null;

let mapaContornoClima = null;
let capaPoligonoClima = null;
let markerClimaMovible = null;

let chartHumedad = null;
let chartTemperatura = null;
let intervaloLive = null;
let actualizandoAhora = false;
let ultimaParcelaEncuadradaId = null;
let ultimoNodoEnfocadoKey = null;

const ASIR_IO_API_URL_PANEL =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1"
    ? window.location.origin
    : "";

document.addEventListener("DOMContentLoaded", () => {
  inicializarSensoresVivo();
  actualizarResumenAlcanceYCosto();
});

window.addEventListener("beforeunload", () => {
  if (intervaloLive) clearInterval(intervaloLive);
});

// =========================================================================
// 1. INICIALIZACIÓN Y SINCRONIZACIÓN EN VIVO (CADA 5 SEGUNDOS)
// =========================================================================

async function inicializarSensoresVivo() {
  if (typeof usuarioSesion === "undefined" || !usuarioSesion) {
    mostrarEstadoSinNodos();
    return;
  }

  await actualizarTelemetriaVivo();

  if (intervaloLive) clearInterval(intervaloLive);
  intervaloLive = setInterval(() => {
    actualizarTelemetriaVivo(true);
  }, 5000);
}

async function cargarCamposUsuario() {
  const camposMap = new Map();

  try {
    const resCampos = await fetch(
      "/api/campos?id_usuario=" + encodeURIComponent(usuarioSesion.id),
    );
    if (resCampos.ok) {
      const dataCampos = await resCampos.json();
      const listaCampos = Array.isArray(dataCampos)
        ? dataCampos
        : Array.isArray(dataCampos?.campos)
          ? dataCampos.campos
          : [];
      listaCampos.forEach((c) => {
        const nombreCampo = String(
          c.nombre || c.campo || c.titulo || "",
        ).trim();
        if (nombreCampo) {
          camposMap.set(nombreCampo.toLowerCase(), {
            id: c.id || nombreCampo,
            nombre: nombreCampo,
          });
        }
      });
    }
  } catch (_) {}

  parcelasNodos.forEach((p) => {
    const nombreCampo = String(p.campo_general || p.campo || "").trim();
    if (nombreCampo && !camposMap.has(nombreCampo.toLowerCase())) {
      camposMap.set(nombreCampo.toLowerCase(), {
        id: `campo_${nombreCampo}`,
        nombre: nombreCampo,
      });
    }
  });

  camposRegistrados = Array.from(camposMap.values());
}

async function actualizarTelemetriaVivo(silencioso = false) {
  if (
    actualizandoAhora ||
    typeof usuarioSesion === "undefined" ||
    !usuarioSesion
  ) {
    return;
  }

  actualizandoAhora = true;
  const badgeLive = document.getElementById("badgeEstadoLive");
  if (badgeLive && !silencioso) {
    badgeLive.innerText = "🔄 Sincronizando...";
  }

  try {
    const resParcelas = await fetch(
      "/api/parcelas?id_usuario=" + encodeURIComponent(usuarioSesion.id),
    );
    if (!resParcelas.ok) {
      throw new Error(`HTTP ${resParcelas.status} en /api/parcelas`);
    }

    const lista = await resParcelas.json();
    parcelasNodos = Array.isArray(lista) ? lista : [];
    await cargarCamposUsuario();

    if (parcelasNodos.length === 0 && camposRegistrados.length === 0) {
      mostrarEstadoSinNodos();
      if (badgeLive) {
        badgeLive.className =
          "text-[11px] font-mono bg-slate-700/70 text-slate-300 border border-slate-600 px-3 py-1.5 rounded-xl";
        badgeLive.innerText = "⚪ Sin nodos";
      }
      return;
    }

    if (!parcelaSeleccionadaId && parcelasNodos.length > 0) {
      parcelaSeleccionadaId = parcelasNodos[0].id;
    } else if (
      parcelaSeleccionadaId &&
      parcelasNodos.length > 0 &&
      !parcelasNodos.some((p) => String(p.id) === String(parcelaSeleccionadaId))
    ) {
      parcelaSeleccionadaId = parcelasNodos[0].id;
    }

    try {
      esquemasIoPorParcela = await cargarEsquemasIoUsuario(parcelasNodos);
    } catch (_) {
      esquemasIoPorParcela = {};
    }

    const promesasTelemetria = parcelasNodos.map(async (p) => {
      try {
        const resTel = await fetch(
          `/api/telemetria?parcela_id=${encodeURIComponent(p.id)}`,
        );
        if (!resTel.ok) return { id: p.id, lecturas: [] };
        const datos = await resTel.json();
        return { id: p.id, lecturas: Array.isArray(datos) ? datos : [] };
      } catch (_) {
        return { id: p.id, lecturas: [] };
      }
    });

    const resultados = await Promise.all(promesasTelemetria);
    resultados.forEach((item) => {
      lecturasPorParcela[item.id] = item.lecturas;
    });

    actualizarSelectorParcelasPanel();
    renderizarTarjetasNodosEsp32();
    renderizarDetalleNodoSeleccionado();
    actualizarResumenAlcanceYCosto();

    if (badgeLive) {
      badgeLive.className =
        "text-[11px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-3 py-1.5 rounded-xl";
      badgeLive.innerText = "🟢 En vivo (5s)";
    }
  } catch (err) {
    console.error("Error sincronizando sensores en vivo:", err);
    if (badgeLive) {
      badgeLive.className =
        "text-[11px] font-mono bg-rose-500/15 text-rose-300 border border-rose-500/30 px-3 py-1.5 rounded-xl";
      badgeLive.innerText = "⚠️ Sin conexión";
    }
  } finally {
    actualizandoAhora = false;
  }
}

function mostrarEstadoSinNodos() {
  const select = document.getElementById("selFiltroParcelaPanel");
  const grid = document.getElementById("gridNodosEsp32");
  const conteo = document.getElementById("lblConteoNodos");
  const tabla = document.getElementById("tablaTelemetriaVivo");

  if (select) {
    select.innerHTML = '<option value="">Sin campos ni parcelas</option>';
  }
  if (conteo) {
    conteo.innerText = "0 sensores · 0 válvulas";
  }
  if (grid) {
    grid.innerHTML = `
      <div class="sub-bloque-oscuro-fijo border rounded-xl p-5 text-center space-y-2">
        <span class="text-2xl block">📡</span>
        <h4 class="text-xs font-bold text-white">No hay campos ni parcelas vinculadas</h4>
        <p class="text-[11px] text-slate-300">
          Crea un campo o parcela y diseña tus sensores o válvulas en ASIR IO.
        </p>
      </div>
    `;
  }
  if (tabla) {
    tabla.innerHTML = `
      <tr>
        <td colspan="6" class="p-6 text-center text-slate-400">
          Sin paquetes telemétricos registrados.
        </td>
      </tr>
    `;
  }
}

// =========================================================================
// 2. CARGA DE ESQUEMAS ASIR IO + FILTRO SENSORES / VÁLVULAS
// =========================================================================

function extraerNodosDesdeObjetoDiseno(obj) {
  if (!obj || typeof obj !== "object") return [];

  const candidatosArrays = [
    obj.elementos,
    obj.datos?.elementos,
    obj.diseno?.elementos,
    obj.nodos,
    obj.diseno?.nodos,
  ];

  const listaElementos =
    candidatosArrays.find((arr) => Array.isArray(arr) && arr.length > 0) || [];

  const tiposHardware = new Set([
    "esp32",
    "nodo_esp32",
    "sensor",
    "repetidor",
    "bomba",
    "valvula",
    "válvula",
    "aspersor",
  ]);

  return listaElementos
    .filter((el) => {
      if (!el || typeof el !== "object") return false;
      const tipoNorm = String(
        el.tipo || el.categoria || el.clase || el.rol || "",
      )
        .trim()
        .toLowerCase();
      return tiposHardware.has(tipoNorm);
    })
    .map((el, idx) => {
      const tipoRaw = String(
        el.tipo || el.categoria || el.clase || el.rol || "sensor",
      )
        .trim()
        .toLowerCase();
      const tipoNorm =
        tipoRaw === "válvula"
          ? "valvula"
          : tipoRaw === "nodo_esp32"
            ? "esp32"
            : tipoRaw;

      const esValvula =
        tipoNorm === "valvula" ||
        tipoNorm === "bomba" ||
        tipoNorm === "aspersor";

      const nombreBase =
        el.nombre ||
        el.etiqueta ||
        el.label ||
        el.titulo ||
        (tipoNorm === "esp32"
          ? `Sensor Suelo #${idx + 1}`
          : tipoNorm === "bomba"
            ? `Bomba #${idx + 1}`
            : tipoNorm === "valvula"
              ? `Válvula #${idx + 1}`
              : tipoNorm === "aspersor"
                ? `Aspersor #${idx + 1}`
                : `Sensor Suelo #${idx + 1}`);

      return {
        key: String(el.id || `${tipoNorm}_${idx}`),
        id: el.id || `${tipoNorm}_${idx}`,
        tipo: tipoNorm,
        categoriaUI: esValvula ? "valvula" : "sensor_humedad",
        nombre: String(nombreBase),
        x: typeof el.x === "number" ? el.x : null,
        y: typeof el.y === "number" ? el.y : null,
        mac: el.mac || el.codigo_mac || null,
      };
    });
}

async function cargarEsquemasIoUsuario(parcelas) {
  const mapaPorParcela = {};
  const listaParcelas = Array.isArray(parcelas) ? parcelas : [];

  await Promise.all(
    listaParcelas.map(async (p) => {
      const pid = String(p.id);
      if (!ASIR_IO_API_URL_PANEL) return;

      try {
        const urlLista = `${ASIR_IO_API_URL_PANEL}/api/esquemas?id_usuario=${encodeURIComponent(usuarioSesion.id)}&id_parcela=${encodeURIComponent(pid)}`;
        const resp = await fetch(urlLista);
        if (!resp.ok) return;
        const data = await resp.json();
        const esquemas = Array.isArray(data?.esquemas)
          ? data.esquemas
          : Array.isArray(data)
            ? data
            : [];

        if (esquemas.length === 0) return;

        const plano = esquemas[0];
        let detalle = plano;

        if (!Array.isArray(plano?.elementos) && plano?.id) {
          try {
            const detResp = await fetch(
              `${ASIR_IO_API_URL_PANEL}/api/esquemas/${encodeURIComponent(plano.id)}?id_usuario=${encodeURIComponent(usuarioSesion.id)}`,
            );
            if (detResp.ok) {
              const detData = await detResp.json();
              if (detData?.esquema) detalle = detData.esquema;
            }
          } catch (_) {}
        }

        const nodosIo = extraerNodosDesdeObjetoDiseno(detalle);
        if (nodosIo.length > 0) {
          mapaPorParcela[pid] = {
            id: plano.id,
            nombre: plano.nombre || "Esquema ASIR IO",
            nodos: nodosIo,
          };
        }
      } catch (_) {}
    }),
  );

  await Promise.all(
    listaParcelas.map(async (p) => {
      const pid = String(p.id);
      if (mapaPorParcela[pid] && mapaPorParcela[pid].nodos.length > 0) return;

      try {
        const resD = await fetch(`/api/diseno2d/${encodeURIComponent(pid)}`);
        if (!resD.ok) return;
        const dataD = await resD.json();
        const objDiseno = dataD?.diseno || dataD?.datos || dataD;
        const nodosD = extraerNodosDesdeObjetoDiseno(objDiseno);
        if (nodosD.length > 0) {
          mapaPorParcela[pid] = {
            id: objDiseno?.id || `2d_${pid}`,
            nombre: objDiseno?.nombre || `Diseño 2D Parcela #${pid}`,
            nodos: nodosD,
          };
        }
      } catch (_) {}
    }),
  );

  listaParcelas.forEach((p) => {
    const pid = String(p.id);
    if (!mapaPorParcela[pid]) {
      mapaPorParcela[pid] = { id: null, nombre: null, nodos: [] };
    }
  });

  return mapaPorParcela;
}

function obtenerNodosParaParcela(parcela) {
  if (!parcela) return [];
  const esqInfo = esquemasIoPorParcela[String(parcela.id)];
  const nodosIo = Array.isArray(esqInfo?.nodos) ? esqInfo.nodos : [];
  const macParcela = (parcela.codigo_mac || "").trim();

  if (nodosIo.length > 0) {
    let asignoMacPrincipal = false;
    return nodosIo.map((n) => {
      let macAsignada = n.mac || null;
      if (
        !macAsignada &&
        n.categoriaUI === "sensor_humedad" &&
        !asignoMacPrincipal &&
        macParcela
      ) {
        macAsignada = macParcela;
        asignoMacPrincipal = true;
      }
      return {
        ...n,
        mac: macAsignada,
        origen: esqInfo?.nombre || "ASIR IO",
        parcelaId: parcela.id,
        parcelaNombre:
          parcela.parcela || parcela.nombre || `Parcela #${parcela.id}`,
      };
    });
  }

  if (macParcela) {
    return [
      {
        key: `parcela_${parcela.id}`,
        id: `parcela_${parcela.id}`,
        tipo: "esp32",
        categoriaUI: "sensor_humedad",
        nombre: `Sensor Suelo (${macParcela})`,
        mac: macParcela,
        origen: "Parcela",
        parcelaId: parcela.id,
        parcelaNombre:
          parcela.parcela || parcela.nombre || `Parcela #${parcela.id}`,
      },
    ];
  }

  return [];
}

function obtenerParcelasEnContexto() {
  if (modoSeleccionSuperior === "campo" && campoSeleccionadoNombre) {
    return parcelasNodos.filter(
      (p) =>
        String(p.campo_general || p.campo || "")
          .trim()
          .toLowerCase() ===
        String(campoSeleccionadoNombre).trim().toLowerCase(),
    );
  }
  const actual = parcelasNodos.find(
    (p) => String(p.id) === String(parcelaSeleccionadaId),
  );
  return actual ? [actual] : parcelasNodos.slice(0, 1);
}

function obtenerElementosEnContexto() {
  const parcelasCtx = obtenerParcelasEnContexto();
  const acum = [];
  parcelasCtx.forEach((p) => {
    obtenerNodosParaParcela(p).forEach((n) => {
      acum.push({
        ...n,
        key: `${p.id}__${n.key}`,
        parcelaId: p.id,
        parcelaNombre: p.parcela || p.nombre || `Parcela #${p.id}`,
      });
    });
  });
  return acum;
}

function obtenerLecturasEnContexto() {
  const parcelasCtx = obtenerParcelasEnContexto();
  const combinadas = [];

  parcelasCtx.forEach((p) => {
    const nombreParcela = p.parcela || p.nombre || `Parcela #${p.id}`;
    const lista = Array.isArray(lecturasPorParcela[p.id])
      ? lecturasPorParcela[p.id]
      : [];
    lista.forEach((reg) => {
      combinadas.push({
        ...reg,
        _parcelaObj: p,
        _parcelaNombre: nombreParcela,
      });
    });
  });

  combinadas.sort(
    (a, b) =>
      new Date(b.fecha_registro || 0).getTime() -
      new Date(a.fecha_registro || 0).getTime(),
  );

  return combinadas;
}

function cambiarFiltroTipoElemento(nuevoFiltro) {
  filtroTipoElemento = nuevoFiltro === "valvulas" ? "valvulas" : "sensores";

  const btnSensores = document.getElementById("btnFiltroSensores");
  const btnValvulas = document.getElementById("btnFiltroValvulas");

  if (btnSensores && btnValvulas) {
    if (filtroTipoElemento === "sensores") {
      btnSensores.className =
        "px-3 py-1 rounded-lg text-xs font-extrabold bg-emerald-500 text-slate-950 transition cursor-pointer";
      btnValvulas.className =
        "px-3 py-1 rounded-lg text-xs font-extrabold text-slate-200 hover:text-white transition cursor-pointer";
    } else {
      btnValvulas.className =
        "px-3 py-1 rounded-lg text-xs font-extrabold bg-cyan-400 text-slate-950 transition cursor-pointer";
      btnSensores.className =
        "px-3 py-1 rounded-lg text-xs font-extrabold text-slate-200 hover:text-white transition cursor-pointer";
    }
  }

  nodoIoSeleccionadoKey = null;
  ultimoNodoEnfocadoKey = null;
  renderizarTarjetasNodosEsp32();
  renderizarDetalleNodoSeleccionado();
}

function actualizarSelectorParcelasPanel() {
  const select = document.getElementById("selFiltroParcelaPanel");
  if (!select) return;

  const opciones = [];
  const parcelasEnCampo = new Set();

  if (camposRegistrados.length > 0) {
    camposRegistrados.forEach((c) => {
      const hijas = parcelasNodos.filter(
        (p) =>
          String(p.campo_general || p.campo || "")
            .trim()
            .toLowerCase() === c.nombre.toLowerCase(),
      );

      opciones.push(
        `<option value="campo:${encodeURIComponent(c.nombre)}">🏡 ${c.nombre} (${hijas.length} parcelas)</option>`,
      );

      hijas.forEach((p) => {
        parcelasEnCampo.add(String(p.id));
        const nombreP = p.parcela || p.nombre || "Parcela #" + p.id;
        const nodos = obtenerNodosParaParcela(p);
        const detalleCount =
          nodos.length > 0 ? `${nodos.length} en IO` : "Sin IO";
        opciones.push(
          `<option value="parcela:${p.id}">    ↳ ${nombreP} (${detalleCount})</option>`,
        );
      });
    });
  }

  const parcelasIndependientes = parcelasNodos.filter(
    (p) => !parcelasEnCampo.has(String(p.id)),
  );

  if (parcelasIndependientes.length > 0) {
    opciones.push(`<optgroup label="🌱 Parcelas independientes">`);
    parcelasIndependientes.forEach((p) => {
      const nombre = p.parcela || p.nombre || "Parcela #" + p.id;
      const nodos = obtenerNodosParaParcela(p);
      const detalleCount =
        nodos.length > 0 ? `${nodos.length} en IO` : "Sin IO";
      opciones.push(
        `<option value="parcela:${p.id}">📍 ${nombre} (${detalleCount})</option>`,
      );
    });
    opciones.push(`</optgroup>`);
  }

  select.innerHTML = opciones.join("");

  if (modoSeleccionSuperior === "campo" && campoSeleccionadoNombre) {
    select.value = `campo:${encodeURIComponent(campoSeleccionadoNombre)}`;
  } else if (parcelaSeleccionadaId) {
    select.value = `parcela:${parcelaSeleccionadaId}`;
  }
}

function seleccionarOpcionJerarquicaPanel() {
  const select = document.getElementById("selFiltroParcelaPanel");
  if (!select || !select.value) return;

  const val = select.value;
  posicionNodoClimaLatLng = null;
  nodoIoSeleccionadoKey = null;
  ultimoNodoEnfocadoKey = null;
  ultimaParcelaEncuadradaId = null;

  if (val.startsWith("campo:")) {
    modoSeleccionSuperior = "campo";
    campoSeleccionadoNombre = decodeURIComponent(val.slice("campo:".length));
    const primeraParc = parcelasNodos.find(
      (p) =>
        String(p.campo_general || p.campo || "")
          .trim()
          .toLowerCase() === campoSeleccionadoNombre.toLowerCase(),
    );
    if (primeraParc) parcelaSeleccionadaId = primeraParc.id;
  } else if (val.startsWith("parcela:")) {
    modoSeleccionSuperior = "parcela";
    parcelaSeleccionadaId = val.slice("parcela:".length);
    const parcObj = parcelasNodos.find(
      (p) => String(p.id) === String(parcelaSeleccionadaId),
    );
    campoSeleccionadoNombre = parcObj?.campo_general || parcObj?.campo || null;
  }

  renderizarTarjetasNodosEsp32();
  renderizarDetalleNodoSeleccionado();
  actualizarResumenAlcanceYCosto();
}

function seleccionarNodoDesdeTarjeta(parcelaId, nodoKey) {
  nodoIoSeleccionadoKey = nodoKey;
  if (parcelaId && modoSeleccionSuperior !== "campo") {
    parcelaSeleccionadaId = parcelaId;
  }
  renderizarTarjetasNodosEsp32();
  renderizarDetalleNodoSeleccionado();
  abrirModalTelemetriaNodo(parcelaId, nodoKey);
}

function abrirModalTelemetriaNodo(parcelaId, nodoKey) {
  const modal = document.getElementById("modalTelemetriaNodo");
  if (!modal) return;

  const elementosCtx =
    typeof obtenerElementosEnContexto === "function"
      ? obtenerElementosEnContexto()
      : [];

  let elem = elementosCtx.find(
    (n) =>
      String(n.key) === String(nodoKey) &&
      (!parcelaId || String(n.parcelaId) === String(parcelaId)),
  );

  if (!elem) {
    elem = elementosCtx.find((n) => String(n.key) === String(nodoKey)) || {
      key: nodoKey,
      parcelaId: parcelaId || parcelaSeleccionadaId,
      parcelaNombre: "Parcela",
      nombre: String(nodoKey || "Elemento"),
      categoriaUI: "sensor",
      mac: "",
    };
  }

  const parcelaObj = (parcelasNodos || []).find(
    (p) => String(p.id) === String(elem.parcelaId),
  );
  const lecturasActivas =
    (lecturasPorParcela && lecturasPorParcela[elem.parcelaId]) || [];
  const ultimaActiva = lecturasActivas[0] || null;
  const esValvula = elem.categoriaUI === "valvula";
  const tieneMac = Boolean(elem.mac || (!esValvula && parcelaObj?.codigo_mac));

  const lecturaNodo = esValvula
    ? null
    : elem.mac
      ? lecturasActivas.find(
          (l) => String(l.mac || l.codigo_mac || "") === String(elem.mac),
        ) || ultimaActiva
      : ultimaActiva;

  const estado =
    typeof evaluarEstadoConexionNodo === "function"
      ? evaluarEstadoConexionNodo(lecturaNodo, tieneMac, esValvula) || {}
      : {};

  const lblIcono = document.getElementById("modalNodoIcono");
  const lblTitulo = document.getElementById("modalNodoTitulo");
  const lblSubtitulo = document.getElementById("modalNodoSubtitulo");
  const lblMac = document.getElementById("modalNodoMac");
  const lblEstado = document.getElementById("modalNodoEstado");
  const lblSuelo = document.getElementById("modalNodoSuelo");
  const lblClima = document.getElementById("modalNodoClima");
  const lblUltima = document.getElementById("modalNodoUltimaLectura");

  if (lblIcono) lblIcono.innerText = esValvula ? "💧" : "🌱";
  if (lblTitulo) lblTitulo.innerText = elem.nombre || "Elemento";
  if (lblSubtitulo) {
    lblSubtitulo.innerText = `${elem.parcelaNombre || "Parcela"} · ${
      esValvula ? "Válvula / Actuador" : "Sensor de Humedad"
    }`;
  }
  if (lblMac) {
    lblMac.innerText =
      elem.mac || (esValvula ? "Actuador IO" : "Sin MAC en IO");
  }
  if (lblEstado) {
    lblEstado.innerText = estado.etiqueta || "--";
  }

  if (lblSuelo) {
    if (esValvula) {
      lblSuelo.innerText = "N/A (Válvula)";
    } else if (
      lecturaNodo &&
      lecturaNodo.humedad_suelo !== undefined &&
      lecturaNodo.humedad_suelo !== null &&
      !Number.isNaN(Number(lecturaNodo.humedad_suelo))
    ) {
      lblSuelo.innerText = `${Number(lecturaNodo.humedad_suelo).toFixed(1)}%`;
    } else {
      lblSuelo.innerText = "--";
    }
  }

  if (lblClima) {
    const temp =
      lecturaNodo &&
      lecturaNodo.temperatura !== undefined &&
      lecturaNodo.temperatura !== null &&
      !Number.isNaN(Number(lecturaNodo.temperatura))
        ? `${Number(lecturaNodo.temperatura).toFixed(1)}°C`
        : "--°C";
    const humAire =
      lecturaNodo &&
      lecturaNodo.humedad_aire !== undefined &&
      lecturaNodo.humedad_aire !== null &&
      !Number.isNaN(Number(lecturaNodo.humedad_aire))
        ? `${Number(lecturaNodo.humedad_aire).toFixed(0)}%`
        : "--%";
    lblClima.innerText = `${temp} · ${humAire}`;
  }

  if (lblUltima) {
    lblUltima.innerText = estado.haceTexto || "Sin lecturas";
  }

  modal.classList.remove("hidden");
}

function cerrarModalTelemetriaNodo(event) {
  if (event && event.target && event.target.id !== "modalTelemetriaNodo") {
    return;
  }
  const modal = document.getElementById("modalTelemetriaNodo");
  if (modal) {
    modal.classList.add("hidden");
  }
}

function evaluarEstadoConexionNodo(ultimaLectura, tieneMac, esValvula = false) {
  if (esValvula) {
    return {
      enLinea: false,
      etiqueta: tieneMac ? "💧 Hidráulica · Vinculada" : "💧 Válvula IO",
      claseBadge: "bg-cyan-500/20 text-cyan-300 border-cyan-500/40",
      haceTexto: tieneMac ? "Canal asociado" : "Control de sector",
    };
  }

  if (!tieneMac && (!ultimaLectura || !ultimaLectura.fecha_registro)) {
    return {
      enLinea: false,
      etiqueta: "📐 Diseñado en IO · Sin MAC",
      claseBadge: "bg-indigo-500/20 text-indigo-300 border-indigo-500/40",
      haceTexto: "Pendiente de vincular MAC",
    };
  }

  if (!ultimaLectura || !ultimaLectura.fecha_registro) {
    return {
      enLinea: false,
      etiqueta: "⚪ Sin paquetes aún",
      claseBadge: "bg-slate-700/70 text-slate-300 border-slate-600",
      haceTexto: "Nunca",
    };
  }

  const diffMs = Math.max(
    0,
    Date.now() - new Date(ultimaLectura.fecha_registro).getTime(),
  );
  const diffMin = Math.floor(diffMs / 60000);

  if (diffMin < 5) {
    return {
      enLinea: true,
      etiqueta: "🟢 En línea",
      claseBadge: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
      haceTexto: diffMin === 0 ? "Hace unos segundos" : `Hace ${diffMin} min`,
    };
  }

  if (diffMin < 60) {
    return {
      enLinea: false,
      etiqueta: "🟡 En espera",
      claseBadge: "bg-amber-500/20 text-amber-300 border-amber-500/40",
      haceTexto: `Hace ${diffMin} min`,
    };
  }

  const diffHoras = Math.floor(diffMin / 60);
  return {
    enLinea: false,
    etiqueta: "🔴 Sin señal",
    claseBadge: "bg-rose-500/20 text-rose-300 border-rose-500/40",
    haceTexto:
      diffHoras < 24
        ? `Hace ${diffHoras} h`
        : `Hace ${Math.floor(diffHoras / 24)} d`,
  };
}

function renderizarTarjetasNodosEsp32() {
  const grid = document.getElementById("gridNodosEsp32");
  const conteo = document.getElementById("lblConteoNodos");
  if (!grid) return;

  const elementosCtx = obtenerElementosEnContexto();
  const sensoresSuelo = elementosCtx.filter((n) => n.categoriaUI !== "valvula");
  const valvulasActuadores = elementosCtx.filter(
    (n) => n.categoriaUI === "valvula",
  );

  if (conteo) {
    conteo.innerText = `${sensoresSuelo.length} sensores · ${valvulasActuadores.length} válvulas`;
  }

  const listaFiltrada =
    filtroTipoElemento === "valvulas" ? valvulasActuadores : sensoresSuelo;

  if (listaFiltrada.length === 0) {
    const tipoEtiqueta =
      filtroTipoElemento === "valvulas" ? "válvulas" : "sensores de humedad";
    grid.innerHTML = `
      <div class="tarjeta-nodo-panel border rounded-xl p-5 text-center space-y-1.5 text-white">
        <p class="text-xs font-bold text-white">
          No hay ${tipoEtiqueta} en la selección actual
        </p>
        <p class="text-[11px] text-white">
          Alterna entre Sensores y Válvulas o diseña en ASIR IO.
        </p>
      </div>
    `;
    return;
  }

  grid.innerHTML = listaFiltrada
    .map((elem, idx) => {
      const parcelaObj = parcelasNodos.find(
        (p) => String(p.id) === String(elem.parcelaId),
      );
      const lecturasActivas = lecturasPorParcela[elem.parcelaId] || [];
      const ultimaActiva = lecturasActivas[0] || null;

      const esValvula = elem.categoriaUI === "valvula";
      const tieneMac = Boolean(
        elem.mac || (!esValvula && parcelaObj?.codigo_mac),
      );
      const macTexto =
        elem.mac || (esValvula ? "Actuador IO" : "Sin MAC en IO");

      const lecturaNodo = esValvula
        ? null
        : elem.mac
          ? lecturasActivas.find(
              (l) => String(l.mac || l.codigo_mac || "") === String(elem.mac),
            ) || (idx === 0 ? ultimaActiva : null)
          : idx === 0
            ? ultimaActiva
            : null;

      const estado = evaluarEstadoConexionNodo(
        lecturaNodo,
        tieneMac,
        esValvula,
      );
      const seleccionado = nodoIoSeleccionadoKey
        ? nodoIoSeleccionadoKey === elem.key
        : idx === 0;

      const umbral = Number(parcelaObj?.umbral_humedad ?? 35);
      const humSueloNum =
        lecturaNodo && lecturaNodo.humedad_suelo !== undefined
          ? Number(lecturaNodo.humedad_suelo)
          : null;
      const alertaSueloSeco =
        !esValvula &&
        humSueloNum !== null &&
        !Number.isNaN(humSueloNum) &&
        humSueloNum < umbral;

      const bordeTarjeta = seleccionado
        ? "border-sky-400 ring-2 ring-sky-400/30"
        : "border-slate-700 hover:border-slate-500";

      const icono = esValvula ? "💧" : "🌱";

      const badgeMacClase = tieneMac
        ? esValvula
          ? "text-cyan-300 bg-slate-900 border-slate-700"
          : "text-amber-300 bg-slate-900 border-slate-700"
        : "bloque-amarillo-fijo font-black border-amber-500";

      return `
        <div
          onclick="seleccionarNodoDesdeTarjeta('${elem.parcelaId}', '${elem.key}')"
          class="tarjeta-nodo-panel cursor-pointer rounded-xl border ${bordeTarjeta} p-2.5 space-y-1.5 transition text-white"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="font-mono text-[10px] font-bold ${badgeMacClase} px-2 py-0.5 rounded border">
                  ${icono} ${macTexto}
                </span>
                <span class="text-[10px] font-semibold text-white">
                  ${elem.parcelaNombre}
                </span>
              </div>
              <h5 class="text-xs font-extrabold mt-1 truncate" style="color:#ffffff !important;">
                ${elem.nombre}
              </h5>
            </div>

            <span class="border text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${estado.claseBadge}">
              ${estado.etiqueta}
            </span>
          </div>

          <div class="flex items-center justify-between text-[11px] pt-1 border-t border-slate-700/80 text-white">
            ${
              esValvula
                ? `<span class="text-cyan-300 font-semibold">Hidráulica: Actuador</span>
                   <span class="text-white">${estado.haceTexto}</span>`
                : `<span class="text-white">Hum. Suelo: <strong class="${alertaSueloSeco ? "text-rose-400" : "text-emerald-400"}">${humSueloNum !== null && !Number.isNaN(humSueloNum) ? humSueloNum.toFixed(1) + "%" : "--"}</strong></span>
                   <span class="text-white">Último: <strong class="text-white">${estado.haceTexto}</strong></span>`
            }
          </div>
        </div>
      `;
    })
    .join("");
}

// =========================================================================
// 3. MAPA PRINCIPAL + MAPA MOVIBLE DE CONTORNO CLIMA + CURVAS + TABLA
// =========================================================================

function inicializarMapaPanel() {
  const cont = document.getElementById("mapaPanelSensores");
  if (!cont || mapaPanel || typeof L === "undefined") return;

  mapaPanel = L.map("mapaPanelSensores", {
    zoomControl: true,
    attributionControl: false,
  }).setView([-12.046374, -77.042793], 15);

  L.tileLayer("https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}", {
    maxZoom: 21,
    subdomains: ["mt0", "mt1", "mt2", "mt3"],
  }).addTo(mapaPanel);

  capaPoligonoPanel = L.layerGroup().addTo(mapaPanel);
  capaMarcadoresNodos = L.layerGroup().addTo(mapaPanel);
}

function inicializarMapaContornoClima() {
  const cont = document.getElementById("mapaContornoClima");
  if (!cont || mapaContornoClima || typeof L === "undefined") return;

  mapaContornoClima = L.map("mapaContornoClima", {
    zoomControl: true,
    attributionControl: false,
  }).setView([-12.046374, -77.042793], 16);

  L.tileLayer("https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}", {
    maxZoom: 21,
    subdomains: ["mt0", "mt1", "mt2", "mt3"],
  }).addTo(mapaContornoClima);

  capaPoligonoClima = L.layerGroup().addTo(mapaContornoClima);
}

function metrosALatLngEnParcela(xMetros, yMetros, centroLatLng) {
  const lat0 = centroLatLng.lat;
  const lng0 = centroLatLng.lng;
  const mPorLat = 111132.92;
  const mPorLng = 111412.84 * Math.cos((lat0 * Math.PI) / 180);

  return [lat0 - yMetros / mPorLat, lng0 + xMetros / mPorLng];
}

function parsearPoligonoSeguro(poligonoJson) {
  if (!poligonoJson) return null;
  try {
    const geo =
      typeof poligonoJson === "string"
        ? JSON.parse(poligonoJson)
        : poligonoJson;
    return Array.isArray(geo) && geo.length >= 3 ? geo : null;
  } catch (_) {
    return null;
  }
}

function sincronizarEstadoReportePanel(extra = {}) {
  const ctx =
    typeof obtenerContextoTrabajoActual === "function"
      ? obtenerContextoTrabajoActual()
      : null;
  const chkSensorClima = document.getElementById("chkIncluirSensorClima");
  const incluirSensorClima = chkSensorClima
    ? Boolean(chkSensorClima.checked)
    : true;
  const costoRaw = parseFloat(
    document.getElementById("inpCostoEstacionClima")?.value,
  );
  const costoBase = Number.isNaN(costoRaw) ? 0 : costoRaw;
  const costoEstimado = incluirSensorClima ? costoBase : 0;

  const snapshot = {
    actualizadoEn: new Date().toISOString(),
    modoSeleccionSuperior,
    campoSeleccionadoNombre,
    parcelaSeleccionadaId,
    filtroTipoElemento,
    variableClimaActiva,
    contextoTipo: ctx?.tipo || "parcela_independiente",
    contextoTitulo: ctx?.tituloContexto || "",
    incluirSensorClima,
    costoEstimado,
    posicionNodoClimaLatLng,
    totalParcelasContexto: Array.isArray(ctx?.parcelasCtx)
      ? ctx.parcelasCtx.length
      : 0,
    ...extra,
  };

  window.estadoReporteSensoresVivo = snapshot;
  try {
    localStorage.setItem(
      "asir_reporte_sensores_vivo",
      JSON.stringify(snapshot),
    );
  } catch (_) {}

  return snapshot;
}

function puntoEnPoligono(lat, lng, polyLatLngs) {
  if (!Array.isArray(polyLatLngs) || polyLatLngs.length < 3) return true;
  let inside = false;
  for (let i = 0, j = polyLatLngs.length - 1; i < polyLatLngs.length; j = i++) {
    const xi = Number(polyLatLngs[i][1]);
    const yi = Number(polyLatLngs[i][0]);
    const xj = Number(polyLatLngs[j][1]);
    const yj = Number(polyLatLngs[j][0]);

    const intersect =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function centroidePoligono(polyLatLngs, fallbackLatLng) {
  if (
    !Array.isArray(polyLatLngs) ||
    polyLatLngs.length === 0 ||
    typeof L === "undefined"
  ) {
    return fallbackLatLng;
  }
  let sumLat = 0;
  let sumLng = 0;
  let count = 0;
  polyLatLngs.forEach((pt) => {
    if (Array.isArray(pt) && pt.length >= 2) {
      const la = Number(pt[0]);
      const lo = Number(pt[1]);
      if (!Number.isNaN(la) && !Number.isNaN(lo)) {
        sumLat += la;
        sumLng += lo;
        count++;
      }
    }
  });
  return count > 0 ? L.latLng(sumLat / count, sumLng / count) : fallbackLatLng;
}

function actualizarMapaParcelaYNodos(parcela, lecturas) {
  if (typeof L === "undefined") return;
  if (!mapaPanel) inicializarMapaPanel();
  if (!mapaContornoClima) inicializarMapaContornoClima();
  if (!mapaPanel) return;

  capaPoligonoPanel.clearLayers();
  capaMarcadoresNodos.clearLayers();
  if (capaPoligonoClima) capaPoligonoClima.clearLayers();

  const parcelasCtx = obtenerParcelasEnContexto();
  const esVistaCampo =
    modoSeleccionSuperior === "campo" && Boolean(campoSeleccionadoNombre);
  let boundsActiva = null;
  let boundsTotales = null;
  let centroRef = null;
  let geoContorno = null;

  const nodosDisenados = esVistaCampo ? [] : obtenerElementosEnContexto();
  const infoPorParcela = new Map();

  parcelasCtx.forEach((p) => {
    const pid = String(p.id);
    const geo = parsearPoligonoSeguro(p.poligono_json);
    let polyBounds = null;

    if (geo) {
      const esActiva = parcela && String(p.id) === String(parcela.id);
      if (esActiva) geoContorno = geo;

      const poly = L.polygon(geo, {
        color: "#2CC56A",
        weight: esActiva ? 3 : 2,
        fillColor: "#2CC56A",
        fillOpacity: esActiva ? 0.14 : 0.08,
      }).addTo(capaPoligonoPanel);

      polyBounds = poly.getBounds();
      boundsTotales = boundsTotales
        ? boundsTotales.extend(polyBounds)
        : polyBounds;
      if (esActiva) boundsActiva = polyBounds;
    }

    let centroP = polyBounds ? polyBounds.getCenter() : null;
    if (!centroP && geo) centroP = centroidePoligono(geo, null);
    if (!centroP && p.latitud && p.longitud) {
      const lat = parseFloat(p.latitud);
      const lng = parseFloat(p.longitud);
      if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
        centroP = L.latLng(lat, lng);
      }
    }

    const nodosParc = nodosDisenados.filter(
      (n) =>
        String(n.parcelaId) === pid &&
        typeof n.x === "number" &&
        Number.isFinite(n.x) &&
        typeof n.y === "number" &&
        Number.isFinite(n.y),
    );

    let rangoX = null;
    let rangoY = null;
    if (nodosParc.length > 0) {
      const xs = nodosParc.map((n) => n.x);
      const ys = nodosParc.map((n) => n.y);
      rangoX = { min: Math.min(...xs), max: Math.max(...xs) };
      rangoY = { min: Math.min(...ys), max: Math.max(...ys) };
    }

    infoPorParcela.set(pid, {
      geo,
      bounds: polyBounds,
      centroInicial: centroP,
      rangoX,
      rangoY,
    });
  });

  const boundsEncuadre = esVistaCampo
    ? boundsTotales || boundsActiva
    : boundsActiva || boundsTotales;

  if (boundsEncuadre) {
    centroRef = boundsEncuadre.getCenter();
  } else if (parcela && parcela.latitud && parcela.longitud) {
    const lat = parseFloat(parcela.latitud);
    const lng = parseFloat(parcela.longitud);
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
      centroRef = L.latLng(lat, lng);
    }
  }

  if (!centroRef) {
    centroRef = L.latLng(-12.046374, -77.042793);
  }

  infoPorParcela.forEach((info) => {
    if (!info.centroInicial) info.centroInicial = centroRef;
  });

  let nodoEnfocadoCoords = null;
  const nodosUbicadosReporte = [];

  nodosDisenados.forEach((nodo, idx) => {
    const infoP = infoPorParcela.get(String(nodo.parcelaId)) || {
      geo: null,
      bounds: boundsEncuadre,
      centroInicial: centroRef,
      rangoX: null,
      rangoY: null,
    };

    const boundsBase = infoP.bounds || boundsEncuadre;
    const centroBase = boundsBase
      ? boundsBase.getCenter()
      : infoP.centroInicial;
    let posNodo = [centroBase.lat, centroBase.lng];

    if (
      typeof nodo.x === "number" &&
      Number.isFinite(nodo.x) &&
      typeof nodo.y === "number" &&
      Number.isFinite(nodo.y) &&
      boundsBase &&
      infoP.rangoX &&
      infoP.rangoY
    ) {
      const spanX = Math.max(1, infoP.rangoX.max - infoP.rangoX.min);
      const spanY = Math.max(1, infoP.rangoY.max - infoP.rangoY.min);
      const cx2D = (infoP.rangoX.min + infoP.rangoX.max) / 2;
      const cy2D = (infoP.rangoY.min + infoP.rangoY.max) / 2;

      const latSpan = (boundsBase.getNorth() - boundsBase.getSouth()) * 0.82;
      const lngSpan = (boundsBase.getEast() - boundsBase.getWest()) * 0.82;

      const relX = (nodo.x - cx2D) / spanX;
      const relY = (nodo.y - cy2D) / spanY;

      let lat = centroBase.lat - relY * latSpan;
      let lng = centroBase.lng + relX * lngSpan;

      if (infoP.geo && !puntoEnPoligono(lat, lng, infoP.geo)) {
        for (let paso = 1; paso <= 15; paso++) {
          const t = paso / 15;
          const candLat = lat + (centroBase.lat - lat) * t;
          const candLng = lng + (centroBase.lng - lng) * t;
          if (puntoEnPoligono(candLat, candLng, infoP.geo)) {
            lat = candLat;
            lng = candLng;
            break;
          }
        }
      }

      posNodo = [lat, lng];
    } else if (typeof nodo.x === "number" && typeof nodo.y === "number") {
      posNodo = metrosALatLngEnParcela(nodo.x / 24, nodo.y / 24, centroBase);
    } else {
      const angulo = (idx * 2 * Math.PI) / Math.max(1, nodosDisenados.length);
      const radioM = 5;
      posNodo = metrosALatLngEnParcela(
        Math.cos(angulo) * radioM,
        Math.sin(angulo) * radioM,
        centroBase,
      );
    }

    nodosUbicadosReporte.push({
      key: nodo.key,
      nombre: nodo.nombre,
      categoriaUI: nodo.categoriaUI,
      mac: nodo.mac || null,
      parcelaId: nodo.parcelaId,
      parcelaNombre: nodo.parcelaNombre,
      lat: posNodo[0],
      lng: posNodo[1],
    });

    const esValvula = nodo.categoriaUI === "valvula";
    const esSeleccionado = nodoIoSeleccionadoKey
      ? nodoIoSeleccionadoKey === nodo.key
      : idx === 0;

    if (esSeleccionado) {
      nodoEnfocadoCoords = posNodo;
    }

    const colorBorde = esSeleccionado
      ? "#facc15"
      : esValvula
        ? "#22d3ee"
        : "#2CC56A";
    const bgPin = esSeleccionado ? "#1e293b" : "#0a110d";
    const iconoTipo = esValvula ? "💧" : "🌱";

    const customIcon = L.divIcon({
      className: "custom-esp32-pin",
      html: `<div style="background:${bgPin};border:2px solid ${colorBorde};border-radius:999px;width:22px;height:22px;box-shadow:0 2px 6px rgba(0,0,0,0.85);font-size:11px;display:flex;align-items:center;justify-content:center;cursor:pointer;${esSeleccionado ? "transform:scale(1.22);z-index:999;" : ""}" title="${nodo.nombre} (${nodo.parcelaNombre})">
        <span>${iconoTipo}</span>
      </div>`,
      iconSize: [22, 22],
      iconAnchor: [11, 11],
    });

    const marker = L.marker(posNodo, {
      icon: customIcon,
      zIndexOffset: esSeleccionado ? 1000 : idx * 10,
    }).addTo(capaMarcadoresNodos);

    marker.on("click", () => {
      seleccionarNodoDesdeTarjeta(nodo.parcelaId, nodo.key);
    });
  });

  const claveContextoActual = esVistaCampo
    ? `campo:${String(campoSeleccionadoNombre).toLowerCase()}`
    : parcela
      ? `parcela:${String(parcela.id)}`
      : "__none__";
  const cambioContexto = ultimaParcelaEncuadradaId !== claveContextoActual;
  const cambioNodoSeleccionado =
    !esVistaCampo &&
    nodoIoSeleccionadoKey &&
    ultimoNodoEnfocadoKey !== nodoIoSeleccionadoKey;

  if (cambioContexto) {
    ultimaParcelaEncuadradaId = claveContextoActual;
    ultimoNodoEnfocadoKey = null;
    if (boundsEncuadre) {
      mapaPanel.fitBounds(boundsEncuadre, {
        padding: [16, 16],
        maxZoom: esVistaCampo ? 18 : 19,
      });
    } else {
      mapaPanel.setView([centroRef.lat, centroRef.lng], 18);
    }
  } else if (cambioNodoSeleccionado && nodoEnfocadoCoords) {
    ultimoNodoEnfocadoKey = nodoIoSeleccionadoKey;
    const zoomDeseado = Math.max(mapaPanel.getZoom() || 18, 19);
    mapaPanel.panTo(nodoEnfocadoCoords, { animate: true });
    if (mapaPanel.getZoom() < zoomDeseado) {
      mapaPanel.setZoom(zoomDeseado, { animate: true });
    }
  }

  if (mapaContornoClima && capaPoligonoClima) {
    if (!esVistaCampo && geoContorno) {
      const polyClima = L.polygon(geoContorno, {
        color: "#FACC15",
        weight: 2.5,
        fillColor: "#FACC15",
        fillOpacity: 0.14,
      }).addTo(capaPoligonoClima);
      mapaContornoClima.fitBounds(polyClima.getBounds(), {
        padding: [12, 12],
        maxZoom: 20,
      });
    } else if (boundsEncuadre) {
      infoPorParcela.forEach((info) => {
        if (!info.geo) return;
        L.polygon(info.geo, {
          color: "#FACC15",
          weight: 2,
          fillColor: "#FACC15",
          fillOpacity: 0.12,
        }).addTo(capaPoligonoClima);
      });
      mapaContornoClima.fitBounds(boundsEncuadre, {
        padding: [12, 12],
        maxZoom: 19,
      });
    } else {
      mapaContornoClima.setView([centroRef.lat, centroRef.lng], 18);
    }

    const inicialPos = posicionNodoClimaLatLng || [
      centroRef.lat,
      centroRef.lng,
    ];
    posicionNodoClimaLatLng = inicialPos;

    const iconoMovible = L.divIcon({
      className: "custom-clima-draggable",
      html: `<div style="background:#facc15;color:#090d16;border:2px solid #090d16;border-radius:999px;padding:2px 7px;font-size:10px;font-weight:900;box-shadow:0 2px 8px rgba(0,0,0,0.85);cursor:grab;white-space:nowrap;">
        🌡️ Clima
      </div>`,
      iconSize: [68, 22],
      iconAnchor: [34, 11],
    });

    if (markerClimaMovible) {
      mapaContornoClima.removeLayer(markerClimaMovible);
    }

    markerClimaMovible = L.marker(inicialPos, {
      icon: iconoMovible,
      draggable: true,
      zIndexOffset: 1000,
    }).addTo(mapaContornoClima);

    markerClimaMovible.on("drag", (ev) => {
      const ll = ev.target.getLatLng();
      posicionNodoClimaLatLng = [ll.lat, ll.lng];
      const lblCoords = document.getElementById("lblCoordsNodoClima");
      if (lblCoords) {
        lblCoords.innerText = `Nodo clima: ${ll.lat.toFixed(5)}, ${ll.lng.toFixed(5)}`;
      }
    });

    markerClimaMovible.on("dragend", (ev) => {
      const ll = ev.target.getLatLng();
      posicionNodoClimaLatLng = [ll.lat, ll.lng];
      sincronizarEstadoReportePanel();
      const lblEstado = document.getElementById("lblEstadoEstacionAgregada");
      if (lblEstado) {
        lblEstado.innerText = `📍 Nodo movido a (${ll.lat.toFixed(5)}, ${ll.lng.toFixed(5)}).`;
        lblEstado.className = "text-[11px] text-amber-300 font-semibold";
      }
    });
  }

  sincronizarEstadoReportePanel({
    totalNodosMapa: nodosUbicadosReporte.length,
    nodosUbicados: nodosUbicadosReporte,
    totalLecturasContexto: Array.isArray(lecturas) ? lecturas.length : 0,
  });

  setTimeout(() => {
    if (mapaPanel) mapaPanel.invalidateSize();
    if (mapaContornoClima) mapaContornoClima.invalidateSize();
  }, 200);
}

function cambiarVariableClima(nuevaVar) {
  variableClimaActiva = ["temperatura", "humedad_aire", "ambos"].includes(
    nuevaVar,
  )
    ? nuevaVar
    : "temperatura";

  document
    .querySelectorAll(".selector-variables-clima .opcion-variable-clima")
    .forEach((el) => {
      el.classList.toggle(
        "is-active",
        el.getAttribute("data-var") === variableClimaActiva,
      );
    });

  const badgeVar = document.getElementById("badgeVariableClimaActiva");
  if (badgeVar) {
    const etiquetas = {
      temperatura: "Curva: Temperatura",
      humedad_aire: "Curva: Humedad del aire",
      ambos: "Curva: Ambos",
    };
    badgeVar.textContent =
      etiquetas[variableClimaActiva] || "Curva: Temperatura";
  }

  renderizarGraficasNodo(obtenerLecturasEnContexto());
  sincronizarEstadoReportePanel();
}

function actualizarResumenAlcanceYCosto() {
  const ctx =
    typeof obtenerContextoTrabajoActual === "function"
      ? obtenerContextoTrabajoActual()
      : null;

  const chkSensorClima = document.getElementById("chkIncluirSensorClima");
  const incluirSensor = chkSensorClima ? Boolean(chkSensorClima.checked) : true;

  const costoRaw = parseFloat(
    document.getElementById("inpCostoEstacionClima")?.value,
  );
  const costoBase = Number.isNaN(costoRaw) ? 0 : costoRaw;
  const costoEfectivo = incluirSensor ? costoBase : 0;

  const parcela =
    ctx?.parcela ||
    parcelasNodos.find((p) => String(p.id) === String(parcelaSeleccionadaId)) ||
    parcelasNodos[0];
  const nombreParcela = parcela?.parcela || parcela?.nombre || "Parcela";
  const nombreCampo =
    campoSeleccionadoNombre || parcela?.campo_general || "Campo General";

  const textoContexto =
    ctx?.tituloContexto ||
    (modoSeleccionSuperior === "campo" && campoSeleccionadoNombre
      ? `Seleccionado: ${nombreCampo}`
      : `Trabajando con parcela: ${nombreParcela}`);

  const textoCobertura =
    ctx?.tipo === "campo"
      ? `Cobertura general del campo (${nombreCampo})`
      : ctx?.tipo === "parcela_en_campo"
        ? `Parcela ${nombreParcela} dentro de ${nombreCampo}`
        : `Parcela independiente ${nombreParcela} (sin campo)`;

  const coordsTxt = posicionNodoClimaLatLng
    ? `${posicionNodoClimaLatLng[0].toFixed(5)}, ${posicionNodoClimaLatLng[1].toFixed(5)}`
    : "Centro del contexto";

  const lblContextoClima = document.getElementById("lblContextoClimaActual");
  if (lblContextoClima) {
    lblContextoClima.innerText = textoContexto;
  }

  const box = document.getElementById("boxResumenClimaAlcance");
  if (box) {
    box.innerHTML = `
      <div class="font-bold">${textoContexto}</div>
      <div>Cobertura: ${textoCobertura}</div>
      <div>Sensor Temp. y Humedad: <strong>${incluirSensor ? "Sí, añadir sensor" : "No añadir sensor"}</strong></div>
      <div>Ubicación nodo climático: <span class="font-mono">${coordsTxt}</span></div>
      <div class="font-mono font-black">Total estimado: S/ ${costoEfectivo.toFixed(2)}</div>
    `;
  }

  sincronizarEstadoReportePanel({
    incluirSensorClima: incluirSensor,
    costoEstimado: costoEfectivo,
  });
}

function agregarEstacionClima() {
  const ctx =
    typeof obtenerContextoTrabajoActual === "function"
      ? obtenerContextoTrabajoActual()
      : null;

  const chkSensorClima = document.getElementById("chkIncluirSensorClima");
  const incluirSensor = chkSensorClima ? Boolean(chkSensorClima.checked) : true;

  const costoRaw = parseFloat(
    document.getElementById("inpCostoEstacionClima")?.value,
  );
  const costoBase = Number.isNaN(costoRaw) ? 0 : costoRaw;
  const costoEfectivo = incluirSensor ? costoBase : 0;

  const parcela =
    ctx?.parcela ||
    parcelasNodos.find((p) => String(p.id) === String(parcelaSeleccionadaId)) ||
    parcelasNodos[0];
  const destino =
    ctx?.destinoClima ||
    (modoSeleccionSuperior === "campo" && campoSeleccionadoNombre
      ? campoSeleccionadoNombre
      : parcela?.parcela || parcela?.nombre || "Parcela");

  const coordsTxt = posicionNodoClimaLatLng
    ? ` en (${posicionNodoClimaLatLng[0].toFixed(5)}, ${posicionNodoClimaLatLng[1].toFixed(5)})`
    : "";

  const lblEstado = document.getElementById("lblEstadoEstacionAgregada");
  if (lblEstado) {
    lblEstado.innerText = incluirSensor
      ? `✅ Sensor de temperatura y humedad asignado a "${destino}"${coordsTxt} · S/ ${costoEfectivo.toFixed(2)}.`
      : `ℹ️ Sin sensor de temperatura y humedad para "${destino}"${coordsTxt} · S/ 0.00.`;
    lblEstado.className = incluirSensor
      ? "text-[11px] text-emerald-300 font-semibold"
      : "text-[11px] text-slate-300 font-semibold";
  }

  sincronizarEstadoReportePanel({
    estacionConfirmada: true,
    destinoEstacion: destino,
    incluirSensorClima: incluirSensor,
    costoEstimado: costoEfectivo,
  });
}

function obtenerContextoTrabajoActual() {
  const parcelasCtx = obtenerParcelasEnContexto();
  const parcelaAct =
    parcelasNodos.find((p) => String(p.id) === String(parcelaSeleccionadaId)) ||
    parcelasCtx[0] ||
    null;

  if (modoSeleccionSuperior === "campo" && campoSeleccionadoNombre) {
    return {
      tipo: "campo",
      tituloContexto: `Seleccionado: ${campoSeleccionadoNombre}`,
      subtituloClima: `Cobertura ambiental general del campo (${parcelasCtx.length} parcelas)`,
      alcanceClima: "campo",
      destinoClima: campoSeleccionadoNombre,
      parcela: parcelaAct,
      parcelasCtx,
    };
  }

  const nombreParcela =
    parcelaAct?.parcela ||
    parcelaAct?.nombre ||
    `Parcela #${parcelaAct?.id || ""}`;
  const nombreCampo = String(
    parcelaAct?.campo_general || parcelaAct?.campo || "",
  ).trim();

  if (nombreCampo) {
    return {
      tipo: "parcela_en_campo",
      tituloContexto: `Trabajando con parcela: ${nombreParcela} — ${nombreCampo}`,
      subtituloClima: `Parcela dentro de ${nombreCampo} · Puedes añadir sensor de temperatura y humedad`,
      alcanceClima: "parcela",
      destinoClima: `${nombreParcela} (${nombreCampo})`,
      parcela: parcelaAct,
      parcelasCtx,
    };
  }

  return {
    tipo: "parcela_independiente",
    tituloContexto: `Trabajando con parcela: ${nombreParcela} (sin campo)`,
    subtituloClima: `Parcela independiente · Puedes añadir sensor de temperatura y humedad`,
    alcanceClima: "parcela",
    destinoClima: nombreParcela,
    parcela: parcelaAct,
    parcelasCtx,
  };
}

function renderizarDetalleNodoSeleccionado() {
  const ctx = obtenerContextoTrabajoActual();
  const esVistaCampo = ctx.tipo === "campo";
  const parcelasCtx = ctx.parcelasCtx;
  const parcela = ctx.parcela || parcelasNodos[0];

  if (!parcela && camposRegistrados.length === 0) return;

  const nombreParcela = parcela
    ? parcela.parcela || parcela.nombre || "Parcela #" + parcela.id
    : "Todas las parcelas del campo";
  const nombreCampo =
    (modoSeleccionSuperior === "campo" && campoSeleccionadoNombre) ||
    String(parcela?.campo_general || parcela?.campo || "").trim() ||
    "Sin campo asignado";

  const umbral = Number(parcela?.umbral_humedad ?? 35);
  const elementosCtx = obtenerElementosEnContexto();
  const listaFiltrada =
    filtroTipoElemento === "valvulas"
      ? elementosCtx.filter((n) => n.categoriaUI === "valvula")
      : elementosCtx.filter((n) => n.categoriaUI !== "valvula");

  const elementoActivo =
    listaFiltrada.find((n) => n.key === nodoIoSeleccionadoKey) ||
    listaFiltrada[0] ||
    null;

  const lecturas = obtenerLecturasEnContexto();
  const ultima = lecturas[0] || null;

  const lblCampoGen = document.getElementById("lblCampoGeneralPanel");
  const lblTitParc = document.getElementById("lblTituloParcelaPanel");
  const lblSubinfo = document.getElementById("lblSubinfoParcela");

  if (lblCampoGen) {
    lblCampoGen.innerText = nombreCampo;
  }
  if (lblTitParc) {
    lblTitParc.innerText = ctx.tituloContexto;
  }
  if (lblSubinfo) {
    if (ctx.tipo === "campo") {
      lblSubinfo.innerText = `${parcelasCtx.length} parcelas en el campo · ${elementosCtx.length} elementos en IO`;
    } else if (ctx.tipo === "parcela_en_campo") {
      lblSubinfo.innerText = `Campo: ${nombreCampo} · Cultivo: ${parcela.cultivo || "General"} · Umbral suelo: ${umbral}%`;
    } else {
      lblSubinfo.innerText = `Parcela independiente (sin campo) · Cultivo: ${parcela.cultivo || "General"} · Umbral suelo: ${umbral}%`;
    }
  }

  const esValvula = elementoActivo?.categoriaUI === "valvula";
  const etiquetaElemento = elementoActivo
    ? `${elementoActivo.nombre}${elementoActivo.mac ? ` · ${elementoActivo.mac}` : ""}`
    : esVistaCampo
      ? `${elementosCtx.length} elementos en ${parcelasCtx.length} parcelas`
      : parcela?.codigo_mac || "Sin elementos en IO";

  const estado = evaluarEstadoConexionNodo(
    esValvula ? null : ultima,
    Boolean(elementoActivo?.mac || (!esValvula && parcela?.codigo_mac)),
    esValvula,
  );

  const lblMacDetalle = document.getElementById("lblDetalleNodoMac");
  const lblEstadoDetalle = document.getElementById("lblDetalleNodoEstado");
  const lblRolDetalle = document.getElementById("lblDetalleRolElemento");
  const valSuelo = document.getElementById("valDetalleSuelo");

  if (lblMacDetalle) lblMacDetalle.innerText = etiquetaElemento;
  if (lblEstadoDetalle) {
    lblEstadoDetalle.className = `text-[10px] font-bold px-2 py-0.5 rounded-full border ${estado.claseBadge}`;
    lblEstadoDetalle.innerText = estado.etiqueta;
  }
  if (lblRolDetalle) {
    lblRolDetalle.innerText = esValvula
      ? "Tipo: Válvula / Actuador hidráulico"
      : "Tipo: Sensor de humedad de suelo";
  }
  if (valSuelo) {
    if (esValvula) {
      valSuelo.innerText = "Hidráulica: Actuador";
      valSuelo.className = "font-mono font-bold text-cyan-400";
    } else {
      valSuelo.innerText =
        ultima && ultima.humedad_suelo !== undefined
          ? "Suelo: " + Number(ultima.humedad_suelo).toFixed(1) + "%"
          : "Suelo: --";
      valSuelo.className = "font-mono font-bold text-emerald-400";
    }
  }

  const valTemp = document.getElementById("valDetalleTemp");
  const valAire = document.getElementById("valDetalleAire");

  if (valTemp) {
    valTemp.innerText =
      ultima && ultima.temperatura !== undefined && ultima.temperatura !== null
        ? Number(ultima.temperatura).toFixed(1) + "°C"
        : "--°C";
  }
  if (valAire) {
    valAire.innerText =
      ultima &&
      ultima.humedad_aire !== undefined &&
      ultima.humedad_aire !== null
        ? Number(ultima.humedad_aire).toFixed(0) + "%"
        : "--%";
  }

  const titulo = document.getElementById("lblNodoSeleccionadoTitulo");
  if (titulo) {
    titulo.innerHTML = `<span>🌡️</span> Estación Climática y Curvas — ${ctx.tituloContexto} <span class="font-mono text-xs text-amber-300">(${etiquetaElemento})</span>`;
  }

  actualizarResumenAlcanceYCosto();
  actualizarMapaParcelaYNodos(parcela, lecturas);
  renderizarGraficasNodo(lecturas);
  renderizarTablaPaquetesNodo(parcela, lecturas, elementoActivo);
}

function renderizarGraficasNodo(lecturas) {
  if (typeof Chart === "undefined") return;

  const serie = lecturas.slice(0, 20).reverse();
  const labels = serie.map((d) =>
    new Date(d.fecha_registro).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }),
  );

  const datosSuelo = serie.map((d) => Number(d.humedad_suelo));
  const datosAire = serie.map((d) =>
    d.humedad_aire !== null && d.humedad_aire !== undefined
      ? Number(d.humedad_aire)
      : null,
  );
  const datosTemp = serie.map((d) => Number(d.temperatura));

  const canvasHum = document.getElementById("chartSensorHumedad");
  const canvasTemp = document.getElementById("chartSensorTemperatura");

  if (canvasHum) {
    const ctxH = canvasHum.getContext("2d");
    const gradSuelo = ctxH.createLinearGradient(0, 0, 0, 220);
    gradSuelo.addColorStop(0, "rgba(16, 185, 129, 0.2)");
    gradSuelo.addColorStop(1, "rgba(16, 185, 129, 0.0)");

    const datasetsHum = [
      {
        label: "Hum. Suelo (%)",
        data: datosSuelo,
        borderColor: "#10b981",
        backgroundColor: gradSuelo,
        fill: true,
        tension: 0.3,
        pointRadius: 3,
      },
    ];

    if (
      variableClimaActiva === "humedad_aire" ||
      variableClimaActiva === "ambos"
    ) {
      datasetsHum.push({
        label: "Hum. Aire (%)",
        data: datosAire,
        borderColor: "#0284c7",
        borderDash: [5, 4],
        tension: 0.3,
        pointRadius: 2.5,
        spanGaps: true,
      });
    }

    if (chartHumedad) {
      chartHumedad.data.labels = labels;
      chartHumedad.data.datasets = datasetsHum;
      chartHumedad.update("none");
    } else {
      chartHumedad = new Chart(ctxH, {
        type: "line",
        data: { labels, datasets: datasetsHum },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          plugins: {
            legend: {
              labels: {
                color: "#334155",
                font: { size: 11, weight: "600" },
                boxWidth: 16,
                boxHeight: 10,
                padding: 16,
                usePointStyle: false,
              },
            },
          },
          scales: {
            x: {
              ticks: { color: "#64748b", maxRotation: 0, maxTicksLimit: 6 },
              grid: { color: "rgba(148, 163, 184, 0.25)" },
            },
            y: {
              min: 0,
              max: 100,
              ticks: { color: "#0f766e", callback: (v) => v + "%" },
              grid: { color: "rgba(148, 163, 184, 0.25)" },
            },
          },
        },
      });
    }
  }

  if (canvasTemp) {
    const ctxT = canvasTemp.getContext("2d");
    const gradTemp = ctxT.createLinearGradient(0, 0, 0, 220);
    gradTemp.addColorStop(0, "rgba(245, 158, 11, 0.32)");
    gradTemp.addColorStop(1, "rgba(245, 158, 11, 0.0)");

    const datasetsTemp = [
      {
        label: "Temperatura (°C)",
        data: datosTemp,
        borderColor: "#d97706",
        backgroundColor: gradTemp,
        fill: true,
        tension: 0.3,
        pointRadius: 3,
        pointBackgroundColor: "#f59e0b",
      },
    ];

    if (chartTemperatura) {
      chartTemperatura.data.labels = labels;
      chartTemperatura.data.datasets = datasetsTemp;
      chartTemperatura.update("none");
    } else {
      chartTemperatura = new Chart(ctxT, {
        type: "line",
        data: { labels, datasets: datasetsTemp },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          plugins: {
            legend: {
              labels: {
                color: "#334155",
                font: { size: 11, weight: "600" },
                boxWidth: 16,
                boxHeight: 10,
                padding: 16,
                usePointStyle: false,
              },
            },
          },
          scales: {
            x: {
              ticks: { color: "#64748b", maxRotation: 0, maxTicksLimit: 6 },
              grid: { color: "rgba(148, 163, 184, 0.25)" },
            },
            y: {
              suggestedMin: 10,
              suggestedMax: 45,
              ticks: { color: "#b45309", callback: (v) => v + "°C" },
              grid: { color: "rgba(148, 163, 184, 0.25)" },
            },
          },
        },
      });
    }
  }
}

function renderizarTablaPaquetesNodo(parcela, lecturas, nodoActivo = null) {
  const tbody = document.getElementById("tablaTelemetriaVivo");
  const lblTotal = document.getElementById("lblTotalPaquetes");
  if (!tbody) return;

  const esVistaCampo =
    modoSeleccionSuperior === "campo" && campoSeleccionadoNombre;
  const recientes = lecturas.slice(0, 15);
  if (lblTotal) {
    lblTotal.innerText = `${recientes.length} paquetes recientes`;
  }

  if (recientes.length === 0) {
    const descContexto = esVistaCampo
      ? `el campo "${campoSeleccionadoNombre}"`
      : nodoActivo
        ? `${nodoActivo.nombre}${nodoActivo.mac ? ` (${nodoActivo.mac})` : ""}`
        : parcela?.codigo_mac || "esta parcela";
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="p-8 text-center text-slate-400">
          <div class="space-y-1">
            <div class="font-semibold text-slate-300">
              ${descContexto} aún no ha enviado paquetes telemétricos a la base de datos.
            </div>
            <div class="text-[11px] text-slate-400">
              Los nuevos registros aparecerán aquí automáticamente.
            </div>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = recientes
    .map((reg) => {
      const parcFila = reg._parcelaObj || parcela;
      const nombre =
        reg._parcelaNombre ||
        parcFila?.parcela ||
        parcFila?.nombre ||
        (parcFila?.id ? "Parcela #" + parcFila.id : "Parcela");
      const mac =
        reg.mac ||
        reg.codigo_mac ||
        (!esVistaCampo ? nodoActivo?.mac : null) ||
        parcFila?.codigo_mac ||
        "Sin MAC";
      const umbral = Number(parcFila?.umbral_humedad ?? 35);

      const fechaStr = new Date(reg.fecha_registro).toLocaleString([], {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      const humSuelo = Number(reg.humedad_suelo);
      const bajoUmbral = humSuelo < umbral;

      return `
        <tr class="hover:bg-slate-800/70 transition">
          <td class="p-3 font-mono text-slate-400">${fechaStr}</td>
          <td class="p-3 font-semibold text-white">
            ${nombre} <span class="font-mono text-[11px] text-amber-300">(${mac})</span>
          </td>
          <td class="p-3 font-mono font-bold ${bajoUmbral ? "text-rose-400" : "text-emerald-400"}">
            ${humSuelo.toFixed(1)} %
          </td>
          <td class="p-3 font-mono text-amber-300">
            ${Number(reg.temperatura).toFixed(1)} °C
          </td>
          <td class="p-3 font-mono text-sky-300">
            ${reg.humedad_aire !== null && reg.humedad_aire !== undefined ? Number(reg.humedad_aire).toFixed(0) + " %" : "--"}
          </td>
          <td class="p-3 text-right">
            ${
              bajoUmbral
                ? `<span class="bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[10px] font-bold px-2.5 py-0.5 rounded-full">⚠️ Suelo Seco (<${umbral}%)</span>`
                : `<span class="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold px-2.5 py-0.5 rounded-full">✅ Óptimo</span>`
            }
          </td>
        </tr>
      `;
    })
    .join("");
}
