/**
 * Ícone da viatura em escala realista (travado em ~40 px na tela).
 * - Parado ou < 10 km/h: ponteiro triangular dourado (#C5A869).
 * - Em movimento (>= 10 km/h): vista superior/traseira da viatura Duster PMMG
 *   (preto fosco + caqui/dourado + giroflex discreto) orientada pelo rumo da via.
 */
window.AzimuteVehicleIcon = (() => {
  const POINTER_SVG = `
    <svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg" aria-label="Ponteiro de posição">
      <circle cx="20" cy="20" r="15" fill="rgba(197, 168, 105, 0.14)" stroke="rgba(197, 168, 105, 0.35)" stroke-width="1"/>
      <path d="M20 6 L31 30 L20 24.5 L9 30 Z" fill="#C5A869" stroke="#0D0D0D" stroke-width="1.6" stroke-linejoin="round"/>
    </svg>
  `;

  const DUSTER_PMMG_SVG = `
    <svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg" aria-label="Viatura Duster PMMG">
      <!-- Sombra de solo -->
      <ellipse cx="20" cy="21" rx="9.5" ry="16" fill="rgba(0,0,0,0.5)"/>
      <!-- Carroceria preto fosco -->
      <rect x="11.5" y="4.5" width="17" height="31" rx="4.5" fill="#18181c" stroke="#2f2f37" stroke-width="1"/>
      <!-- Faixa lateral/capô caqui-dourado PMMG -->
      <path d="M12.5 11.5 L27.5 11.5 L27.5 29.5 L12.5 29.5 Z" fill="#b8a06d" opacity="0.9"/>
      <!-- Capô preto fosco central -->
      <path d="M14.2 5.5 L25.8 5.5 L26.5 12.2 L13.5 12.2 Z" fill="#141418"/>
      <!-- Para-brisa dianteiro -->
      <path d="M13.6 12.5 L26.4 12.5 L25.4 16.8 L14.6 16.8 Z" fill="#090a0f" stroke="#2c2c35" stroke-width="0.6"/>
      <!-- Teto preto fosco -->
      <rect x="14" y="17.2" width="12" height="10.2" rx="1.2" fill="#17171c"/>
      <!-- Rack de teto discreto -->
      <line x1="14.5" y1="17.5" x2="14.5" y2="27.2" stroke="#5a5a64" stroke-width="0.9"/>
      <line x1="25.5" y1="17.5" x2="25.5" y2="27.2" stroke="#5a5a64" stroke-width="0.9"/>
      <!-- Barra de giroflex discreta (vermelho / azul) -->
      <rect x="15" y="18.6" width="10" height="2.4" rx="0.8" fill="#101014" stroke="#3a3a44" stroke-width="0.5"/>
      <rect class="giro-red" x="15.4" y="18.9" width="4.2" height="1.8" rx="0.5" fill="#e03e3e"/>
      <rect class="giro-blue" x="20.4" y="18.9" width="4.2" height="1.8" rx="0.5" fill="#3a86ff"/>
      <!-- Vidro traseiro -->
      <path d="M14.6 27.8 L25.4 27.8 L26.3 31.6 L13.7 31.6 Z" fill="#090a0f" stroke="#2c2c35" stroke-width="0.6"/>
      <!-- Faróis dianteiros -->
      <rect x="12.5" y="4.9" width="3.2" height="1.3" rx="0.5" fill="#f3e3b3"/>
      <rect x="24.3" y="4.9" width="3.2" height="1.3" rx="0.5" fill="#f3e3b3"/>
      <!-- Lanternas traseiras -->
      <rect x="12.5" y="34" width="3.2" height="1.2" rx="0.5" fill="#b83232"/>
      <rect x="24.3" y="34" width="3.2" height="1.2" rx="0.5" fill="#b83232"/>
    </svg>
  `;

  function createVehicleElement() {
    const el = document.createElement("div");
    el.className = "az-vehicle-marker";
    el.innerHTML = POINTER_SVG;
    el.dataset.mode = "pointer";
    return el;
  }

  function updateVehicleMode(el, speedKmh) {
    const nextMode = speedKmh >= 10 ? "duster" : "pointer";
    if (el.dataset.mode !== nextMode) {
      el.dataset.mode = nextMode;
      el.innerHTML = nextMode === "duster" ? DUSTER_PMMG_SVG : POINTER_SVG;
    }
  }

  return {
    createVehicleElement,
    updateVehicleMode
  };
})();
