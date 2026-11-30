// ==========================================================================
// GESTOR GLOBAL DE TEMAS ASIR (Predeterminado / Oscuro / Claro)
// ==========================================================================

(function () {
  const CLAVE_TEMA = "asir_tema_visual";
  const TEMAS_VALIDOS = ["predeterminado", "oscuro", "claro"];

  function obtenerTemaGuardado() {
    const guardado = localStorage.getItem(CLAVE_TEMA);
    if (TEMAS_VALIDOS.includes(guardado)) return guardado;

    const heredado = localStorage.getItem("asir_tema");
    if (heredado === "light") return "claro";
    if (heredado === "neutral") return "oscuro";
    if (heredado === "dark") return "predeterminado";

    return "predeterminado";
  }

  function aplicarTema(tema) {
    const limpio = TEMAS_VALIDOS.includes(tema) ? tema : "predeterminado";
    document.documentElement.setAttribute("data-theme", limpio);
    localStorage.setItem(CLAVE_TEMA, limpio);

    // Mantener compatibilidad con claves previas sin bucles
    if (limpio === "claro") {
      localStorage.setItem("asir_tema", "light");
    } else if (limpio === "oscuro") {
      localStorage.setItem("asir_tema", "neutral");
    } else {
      localStorage.setItem("asir_tema", "dark");
    }

    window.dispatchEvent(
      new CustomEvent("asir:tema-cambiado", { detail: { tema: limpio } }),
    );
  }

  function limpiarSelectorAntiguo() {
    document
      .querySelectorAll(
        "#asirThemeSwitcherBox, #asirMenuDesplegableTema, #asirBtnTemaTrigger",
      )
      .forEach((el) => el.remove());
  }

  window.cambiarTemaASIR = aplicarTema;
  window.setTheme = function (modo) {
    if (modo === "light" || modo === "claro") return aplicarTema("claro");
    if (modo === "neutral" || modo === "oscuro") return aplicarTema("oscuro");
    return aplicarTema("predeterminado");
  };

  // Aplicar tema de inmediato antes del render
  aplicarTema(obtenerTemaGuardado());

  document.addEventListener("DOMContentLoaded", () => {
    limpiarSelectorAntiguo();
    aplicarTema(obtenerTemaGuardado());
  });
})();
