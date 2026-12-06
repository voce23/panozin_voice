// Descarga de la voz natural: la usan el menú (popup) y la página de bienvenida. Pide el estado al fondo, baja la voz y muestra el avance.
(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  const MB = (n) => (n / 1048576).toFixed(0);
  globalThis.VozUI = function conectar({ estado, boton, avance, clave }) {
    let bajando = false;
    const pintar = async () => {
      const e = await api.runtime.sendMessage({ type: 'estado-voz' }).catch(() => null), c = clave();
      if (!e || !e.neuronal || !e.neuronal.disponible) { estado.textContent = 'Tu navegador no puede usar la voz natural: se usa la del navegador.'; estado.className = 'estado mal'; boton.hidden = true; return; }
      if (e.neuronal.voces[c]) { estado.textContent = 'Voz natural: lista ✔ (corre en tu computadora)'; estado.className = 'estado ok'; boton.hidden = true; avance.hidden = true; return; }
      estado.textContent = bajando ? 'Descargando la voz natural…' : 'Voz natural: aún no está descargada. Mientras tanto se usa la del navegador.'; estado.className = 'estado mal'; boton.hidden = bajando;
    };
    api.runtime.onMessage.addListener((m) => {
      if (m && m.type === 'progreso-voz' && m.clave === clave()) { avance.hidden = false; avance.value = Math.round(100 * m.cargado / m.total); estado.textContent = 'Descargando la voz natural… ' + MB(m.cargado) + ' de ' + MB(m.total) + ' MB'; }
    });
    boton.addEventListener('click', async () => {
      bajando = true; boton.hidden = true; avance.hidden = false; avance.value = 0; estado.textContent = 'Descargando la voz natural…'; estado.className = 'estado';
      const r = await api.runtime.sendMessage({ type: 'descargar-voz', clave: clave() }).catch((e) => ({ ok: false, error: String(e) }));
      bajando = false;
      if (!r || !r.ok) { estado.textContent = 'No se pudo descargar: ' + ((r && r.error) || 'sin respuesta') + '. Revisa tu internet y vuelve a intentarlo.'; estado.className = 'estado mal'; boton.hidden = false; avance.hidden = true; return; }
      pintar();
    });
    pintar();
    return { pintar };
  };
})();
