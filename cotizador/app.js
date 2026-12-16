(() => {
'use strict';
const C = window.GS_CONFIG || {};
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const usd = (v, d = 2) => 'US$ ' + Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const n0 = v => Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
const fecha = (iso, add = 0) => { const d = new Date(iso); d.setDate(d.getDate() + add); return d.toLocaleDateString('es-PE', { timeZone: 'America/Lima', day: '2-digit', month: '2-digit', year: 'numeric' }); };
const fechaLarga = iso => new Date(iso).toLocaleDateString('es-PE', { timeZone: 'America/Lima', day: 'numeric', month: 'long', year: 'numeric' });
const EMPRESA = { nombre: 'GS AUTOMOTRIZ', razon: 'Sullca Mamani Gregorio Doroteo', ruc: '10293841328', dir: 'Jr. Lambayeque 434, Juliaca, Puno' };
const TERMINOS = [
  ['Validez', 'La presente oferta tiene una validez de 15 días calendario contados desde su fecha de emisión.'],
  ['Precio referencial', 'Los precios son referenciales. El precio final será determinado en la etapa de Inventario Físico Valorado de Transferencia.'],
  ['Inventario Físico Valorado de Transferencia', 'Las partes realizarán un inventario físico valorado de los bienes en la fecha y hora que acuerden. Su resultado constará en un acta firmada por ambas partes, en la que se fijarán las cantidades, el precio final y la transferencia de la propiedad y posesión de los bienes. Sin dicha acta firmada no hay transferencia.'],
  ['Estado de los bienes', 'Los bienes se venden en el estado en que se encuentran, sin garantía de fabricante. El comprador declara haberlos verificado durante el inventario físico; firmada el acta, no se aceptan reclamos ni devoluciones por estado, modelo o aplicación.'],
  ['Forma de pago', 'El pago del precio final será al contado, mediante depósito o transferencia a la cuenta que indique GS Automotriz, a más tardar en el acto de suscripción del acta. Se emitirá el comprobante de pago que corresponda según ley.'],
  ['Entrega y retiro', 'La entrega se realiza en el almacén de GS Automotriz en Juliaca, una vez firmada el acta y confirmado el pago. La carga, el traslado y los gastos de retiro corren por cuenta del comprador, quien deberá retirar los bienes dentro de los 15 días calendario siguientes.']
];

let S = { token: null, user: null, cat: null, postores: [], cots: [], last: null, esc: null };
try { S.token = localStorage.getItem('gs-cot-token'); } catch (e) {}

function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 3200); }

async function rpc(fn, args = {}) {
  if (!C.url || C.url.startsWith('PEGAR')) throw new Error('Falta configurar la conexión a la base de datos (config.js).');
  const h = { apikey: C.key, 'Content-Type': 'application/json' };
  if (!String(C.key).startsWith('sb_')) h.Authorization = 'Bearer ' + C.key;
  let r;
  try { r = await fetch(C.url.replace(/\/$/, '') + '/rest/v1/rpc/' + fn, { method: 'POST', headers: h, body: JSON.stringify(args) }); }
  catch (e) { throw new Error('Sin conexión con la base de datos. Revise su internet e intente otra vez.'); }
  const txt = await r.text(); let j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) {}
  if (!r.ok) {
    const msg = (j && (j.message || j.hint)) || 'Error ' + r.status;
    if (/Sesión no válida/.test(msg)) { salir(true); }
    throw new Error(msg);
  }
  return j;
}
const T = () => ({ p_token: S.token });

// ---------- sesión ----------
function setSesion(res) {
  S.token = res.token; S.user = res.usuario;
  try { localStorage.setItem('gs-cot-token', S.token); } catch (e) {}
  entrar();
}
async function salir(silencioso) {
  if (S.token && !silencioso) { try { await rpc('salir', T()); } catch (e) {} }
  S.token = null; S.user = null;
  try { localStorage.removeItem('gs-cot-token'); } catch (e) {}
  document.body.classList.remove('admin');
  $('me').hidden = true; $('tabs').hidden = true;
  location.hash = ''; show('login');
}
async function entrar() {
  $('me').hidden = false; $('tabs').hidden = false;
  $('meName').textContent = S.user.nombre + ' ' + S.user.apellido + (S.user.rol === 'admin' ? ' · Administrador' : '');
  document.body.classList.toggle('admin', S.user.rol === 'admin');
  try {
    S.cat = await rpc('catalogo', T());
    pintarMarcas();
    await Promise.all([cargarPostores(), cargarCots()]);
  } catch (e) { toast(e.message); }
  route();
  precio();
}

document.querySelectorAll('.seg button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.seg button').forEach(x => x.classList.toggle('on', x === b));
  $('fAsesor').hidden = b.dataset.l !== 'asesor'; $('fAdmin').hidden = b.dataset.l !== 'admin'; $('loginErr').textContent = '';
}));
$('fAsesor').addEventListener('submit', async e => {
  e.preventDefault(); const f = new FormData(e.target); $('loginErr').textContent = '';
  try { setSesion(await rpc('entrar_asesor', { p_nombre: f.get('nombre'), p_apellido: f.get('apellido'), p_celular: f.get('celular') })); }
  catch (er) { $('loginErr').textContent = er.message; }
});
$('fAdmin').addEventListener('submit', async e => {
  e.preventDefault(); const f = new FormData(e.target); $('loginErr').textContent = '';
  try { setSesion(await rpc('entrar_admin', { p_celular: f.get('celular'), p_clave: f.get('clave') })); }
  catch (er) { $('loginErr').textContent = er.message; }
});
$('btnSalir').addEventListener('click', () => salir());
$('btnPerfil').addEventListener('click', () => { $('fPerfil').correo.value = S.user.correo || ''; $('dPerfil').showModal(); });
$('fPerfil').addEventListener('submit', async e => {
  e.preventDefault();
  try { S.user = await rpc('mi_correo', { ...T(), p_correo: e.target.correo.value }); $('dPerfil').close(); toast('Correo guardado'); }
  catch (er) { toast(er.message); }
});
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));

// ---------- navegación ----------
const VIEWS = ['login', 'cotizar', 'cotizaciones', 'postores', 'asesores', 'avance', 'ofertas', 'escenarios'];
const ADMIN_VIEWS = ['asesores', 'avance', 'ofertas', 'escenarios'];
function show(v) {
  VIEWS.forEach(x => { $('v-' + x).hidden = x !== v; });
  document.querySelectorAll('.tabs a').forEach(a => a.toggleAttribute('aria-current', a.getAttribute('href') === '#' + v));
  document.querySelectorAll('.tabs a[aria-current]').forEach(a => a.setAttribute('aria-current', 'page'));
}
function route() {
  if (!S.token || !S.user) return show('login');
  let v = location.hash.slice(1) || 'cotizar';
  if (!VIEWS.includes(v) || v === 'login') v = 'cotizar';
  if (ADMIN_VIEWS.includes(v) && S.user.rol !== 'admin') v = 'cotizar';
  show(v);
  if (v === 'asesores') cargarAsesores();
  if (v === 'escenarios') cargarEsc();
  if (v === 'cotizaciones') cargarCots();
  if (v === 'avance') cargarAvance();
  if (v === 'ofertas') cargarOfertas();
}
addEventListener('hashchange', route);

// ---------- postores ----------
async function cargarPostores() { S.postores = await rpc('postores_listar', T()); pintarPostores(); }
function pintarPostores() {
  const q = $('buscaPostor').value.trim().toLowerCase();
  const sel = $('selPostor'); const cur = sel.value;
  const fil = S.postores.filter(p => !q || (p.nombre + ' ' + p.num_doc + ' ' + (p.contacto || '')).toLowerCase().includes(q));
  sel.innerHTML = fil.map(p => `<option value="${esc(p.id)}">${esc(p.nombre)} · ${esc(p.tipo_doc)} ${esc(p.num_doc)}</option>`).join('') ||
    '<option disabled>No hay postores. Registre uno con “+ Nuevo postor”.</option>';
  if (fil.some(p => p.id === cur)) sel.value = cur;
  infoPostor();
  const q2 = $('buscaPost2').value.trim().toLowerCase();
  const l2 = S.postores.filter(p => !q2 || (p.nombre + ' ' + p.num_doc + ' ' + (p.contacto || '') + ' ' + (p.ciudad || '')).toLowerCase().includes(q2));
  $('listaPost').innerHTML = l2.map(p => `<div class="it"><div>
      <div class="t">${esc(p.nombre)}</div>
      <div class="s">${esc(p.tipo_doc)} ${esc(p.num_doc)}${p.ciudad ? ' · ' + esc(p.ciudad) : ''}</div>
      <div class="s">${esc(p.contacto || 'Sin contacto')}${p.celular ? ' · ' + esc(p.celular) : ''}${p.correo ? ' · ' + esc(p.correo) : ''}</div>
      <div class="s">Registrado por ${esc(p.registrado_por || '—')} · ${p.cotizaciones} cotización(es)</div></div>
      <div class="a">${(S.user.rol === 'admin' || p.creado_por === S.user.id) ? `<button class="btn sec" data-edit="${esc(p.id)}" type="button">Editar</button>` : ''}
      <button class="btn" data-cot="${esc(p.id)}" type="button">Cotizar</button></div></div>`).join('') || '<p class="hint">Aún no hay postores registrados.</p>';
}
function infoPostor() {
  const p = S.postores.find(x => x.id === $('selPostor').value);
  $('postorInfo').textContent = p ? `${p.contacto || 'Sin contacto'}${p.celular ? ' · ' + p.celular : ''}${p.ciudad ? ' · ' + p.ciudad : ''}` : 'Elija un postor de la lista.';
}
$('buscaPostor').addEventListener('input', pintarPostores);
$('buscaPost2').addEventListener('input', pintarPostores);
$('selPostor').addEventListener('change', infoPostor);
$('listaPost').addEventListener('click', e => {
  const ed = e.target.dataset.edit, co = e.target.dataset.cot;
  if (ed) abrirPostor(S.postores.find(p => p.id === ed));
  if (co) { location.hash = 'cotizar'; $('buscaPostor').value = ''; pintarPostores(); $('selPostor').value = co; infoPostor(); }
});
let editPostor = null;
function abrirPostor(p) {
  editPostor = p || null; const f = $('fPostor'); f.reset(); $('postErr').textContent = '';
  $('dPostorT').textContent = p ? 'Editar postor' : 'Nuevo postor';
  if (p) ['tipo_doc', 'num_doc', 'nombre', 'contacto', 'celular', 'correo', 'ciudad'].forEach(k => { f[k].value = p[k] || ''; });
  $('dPostor').showModal();
}
$('nuevoPostor').addEventListener('click', () => abrirPostor());
$('nuevoPostor2').addEventListener('click', () => abrirPostor());
$('fPostor').addEventListener('submit', async e => {
  e.preventDefault(); const f = new FormData(e.target); $('postErr').textContent = '';
  try {
    const r = await rpc('postor_guardar', { ...T(), p_id: editPostor ? editPostor.id : null, p_tipo_doc: f.get('tipo_doc'), p_num_doc: f.get('num_doc'),
      p_nombre: f.get('nombre'), p_contacto: f.get('contacto'), p_celular: f.get('celular'), p_correo: f.get('correo'), p_ciudad: f.get('ciudad') });
    $('dPostor').close(); toast('Postor guardado');
    await cargarPostores(); $('buscaPostor').value = ''; pintarPostores(); $('selPostor').value = r.id; infoPostor();
  } catch (er) { $('postErr').textContent = er.message; }
});

// ---------- cotizar ----------
function modo() { return document.querySelector('input[name=modo]:checked').value; }
function marcasSel() { return [...document.querySelectorAll('#marcasBox input:checked')].map(i => i.value); }
function pintarMarcas() {
  const c = S.cat; const paq = c.paquetes;
  $('mLote').textContent = `${n0(c.total.items)} productos · ${n0(c.total.unidades)} unidades`;
  $('mSaldo').textContent = `Todo menos los 6 paquetes · ${n0(c.saldo.items)} productos`;
  const lab = m => `<label><input type="checkbox" value="${esc(m.marca)}"> ${esc(m.marca)} <small>${n0(m.items)}</small></label>`;
  $('mkMain').innerHTML = paq.map(p => c.marcas.find(m => m.marca === p)).filter(Boolean).map(lab).join('');
  $('mkOther').innerHTML = c.marcas.filter(m => !paq.includes(m.marca)).map(lab).join('');
}
document.querySelectorAll('input[name=modo]').forEach(r => r.addEventListener('change', () => { $('marcasBox').hidden = modo() !== 'marcas'; precio(); }));
$('marcasBox').addEventListener('change', precio);
$('chips').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { $('desc').value = b.dataset.d; precio(); } });
$('desc').addEventListener('input', precio);
let pT;
function precio() {
  clearTimeout(pT);
  const d = +$('desc').value;
  document.querySelectorAll('#chips button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.d === d));
  $('emitida').hidden = true;
  pT = setTimeout(async () => {
    if (!S.token) return;
    const m = modo(), mk = marcasSel();
    if (m === 'marcas' && !mk.length) { pintarRes(null, 'Marque al menos una marca.'); return; }
    try { pintarRes(await rpc('cotizar_precio', { ...T(), p_modo: m, p_marcas: m === 'marcas' ? mk : null, p_descuento: d })); }
    catch (e) { pintarRes(null, e.message); }
  }, 250);
}
function pintarRes(q, err) {
  $('cotErr').textContent = err || '';
  $('rDesc').textContent = q ? q.descripcion : '';
  $('rItems').textContent = q ? n0(q.items) : '—'; $('rUnid').textContent = q ? n0(q.unidades) : '—';
  $('rDto').textContent = q ? $('desc').value + ' %' : '—';
  $('rPrecio').textContent = q ? usd(q.precio_sin_igv) : '—'; $('rIgv').textContent = q ? usd(q.igv) : '—'; $('rTotal').textContent = q ? usd(q.total_con_igv) : '—';
  $('rWarn').hidden = !(q && q.requiere_gerencia); $('emitir').disabled = !q;
}
$('emitir').addEventListener('click', async () => {
  const pid = $('selPostor').value;
  if (!pid || !S.postores.some(p => p.id === pid)) { $('cotErr').textContent = 'Elija un postor (paso 1).'; return; }
  const m = modo();
  if (+$('desc').value > 50 && !confirmar()) return;
  $('emitir').disabled = true; $('cotErr').textContent = '';
  try {
    S.last = await rpc('cotizacion_emitir', { ...T(), p_postor: pid, p_modo: m, p_marcas: m === 'marcas' ? marcasSel() : null,
      p_descuento: +$('desc').value, p_con_igv: $('conIgv').checked });
    $('eNum').textContent = S.last.numero; $('emitida').hidden = false; toast('Cotización ' + S.last.numero + ' emitida');
    cargarCots(); cargarPostores();
  } catch (e) { $('cotErr').textContent = e.message; }
  $('emitir').disabled = false;
});
function confirmar() { return window.confirm ? (() => { try { return confirm('El descuento supera el 50 %. Esta cotización requiere autorización de Gerencia. ¿Emitirla de todos modos?'); } catch (e) { return true; } })() : true; }
$('ePdf').addEventListener('click', () => S.last && pdf(S.last));
$('eXls').addEventListener('click', () => S.last && excel(S.last));

// ---------- cotizaciones ----------
async function cargarCots() { try { [S.cots, S.ofr] = await Promise.all([rpc('cotizaciones_listar', T()), rpc('ofertas_resumen', T())]); pintarCots(); } catch (e) { toast(e.message); } }
function pintarCots() {
  const q = $('buscaCot').value.trim().toLowerCase(), est = $('filtroEstado').value;
  const l = S.cots.filter(c => (!est || c.estado === est) && (!q || (c.numero + ' ' + c.postor.nombre + ' ' + c.asesor.nombre + ' ' + c.asesor.apellido).toLowerCase().includes(q)));
  const puede = c => S.user.rol === 'admin' || c.asesor.id === S.user.id;
  $('listaCot').innerHTML = l.map(c => `<div class="it"><div>
      <div class="t">${esc(c.numero)} · ${esc(c.postor.nombre)} <span class="tag ${esc(c.estado)}">${esc(c.estado)}</span></div>
      <div class="s">${esc(c.descripcion)}</div>
      <div class="s">${fecha(c.fecha)} · Asesor: ${esc(c.asesor.nombre + ' ' + c.asesor.apellido)} · Descuento ${esc(c.descuento)} % · ${n0(c.items)} productos</div>
      <div class="money">${usd(c.precio_sin_igv)} <span class="s">sin IGV</span></div>
      ${(S.ofr || {})[c.id] ? `<div class="s"><b>${S.ofr[c.id].n} oferta(s)</b> · última: ${usd(S.ofr[c.id].ultima)} sin IGV</div>` : ''}</div>
      <div class="a">${puede(c) ? `<select data-est="${esc(c.id)}" aria-label="Estado">${['Emitida', 'Aceptada', 'Rechazada'].concat(S.user.rol === 'admin' ? ['Anulada'] : []).map(x => `<option ${x === c.estado ? 'selected' : ''}>${x}</option>`).join('')}</select>` : ''}
      ${puede(c) && c.estado !== 'Anulada' ? `<button class="btn sec" data-of="${esc(c.id)}" type="button">Oferta</button>` : ''}
      <button class="btn" data-pdf="${esc(c.id)}" type="button">PDF</button><button class="btn sec" data-xls="${esc(c.id)}" type="button">Excel</button></div></div>`).join('')
    || '<p class="hint">No hay cotizaciones con ese filtro.</p>';
}
$('buscaCot').addEventListener('input', pintarCots);
$('filtroEstado').addEventListener('change', pintarCots);
$('listaCot').addEventListener('click', e => {
  if (e.target.dataset.of) return abrirOferta(S.cots.find(x => x.id === e.target.dataset.of));
  const c = S.cots.find(x => x.id === (e.target.dataset.pdf || e.target.dataset.xls)); if (!c) return;
  if (e.target.dataset.pdf) pdf(c); else excel(c);
});
$('listaCot').addEventListener('change', async e => {
  const id = e.target.dataset.est; if (!id) return;
  try { await rpc('cotizacion_estado', { ...T(), p_id: id, p_estado: e.target.value }); toast('Estado actualizado'); cargarCots(); }
  catch (er) { toast(er.message); cargarCots(); }
});

// ---------- registrar oferta (asesor de la cotización o admin) ----------
let ofCot = null;
async function abrirOferta(c) {
  if (!c) return; ofCot = c; const f = $('fOferta'); f.reset(); $('ofErr').textContent = '';
  $('ofInfo').textContent = `${c.numero} · ${c.postor.nombre} · ${c.descripcion} · Cotizado: ${usd(c.precio_sin_igv)} sin IGV`;
  $('ofHist').textContent = 'Cargando…'; $('dOferta').showModal(); histOferta();
}
async function histOferta() {
  try {
    const h = await rpc('ofertas_de_cotizacion', { ...T(), p_cotizacion: ofCot.id });
    $('ofHist').innerHTML = h.length ? h.map(o => `<div class="kv"><span>${fecha(o.fecha)} · ${esc(o.registrado_por)}${o.observacion ? '<br><small>' + esc(o.observacion) + '</small>' : ''}</span><b>${usd(o.monto_sin_igv)} <small>sin IGV</small></b></div>`).join('') : 'Aún no hay ofertas.';
  } catch (e) { $('ofHist').textContent = e.message; }
}
$('fOferta').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target; $('ofErr').textContent = '';
  try {
    await rpc('oferta_registrar', { ...T(), p_cotizacion: ofCot.id, p_monto: +f.monto.value, p_incluye_igv: f.igv.checked, p_observacion: f.obs.value });
    toast('Oferta registrada'); f.reset(); histOferta(); cargarCots();
  } catch (er) { $('ofErr').textContent = er.message; }
});

// ---------- asesores (admin) ----------
let ases = [], editAse = null;
async function cargarAsesores() {
  try { ases = await rpc('asesores_listar', T()); } catch (e) { toast(e.message); return; }
  $('listaAse').innerHTML = ases.map(a => `<div class="it"><div>
      <div class="t">${esc(a.nombre + ' ' + a.apellido)} ${a.rol === 'admin' ? '<span class="tag">Administrador</span>' : ''} ${a.activo ? '' : '<span class="tag Anulada">Desactivado</span>'}</div>
      <div class="s">Cel. ${esc(a.celular)}${a.correo ? ' · ' + esc(a.correo) : ''} · ${a.cotizaciones} cotización(es) · desde ${fecha(a.creado)}</div></div>
      <div class="a"><button class="btn sec" data-ase="${esc(a.id)}" type="button">Editar</button></div></div>`).join('');
}
$('listaAse').addEventListener('click', e => {
  const a = ases.find(x => x.id === e.target.dataset.ase); if (!a) return; editAse = a;
  const f = $('fAse'); ['nombre', 'apellido', 'celular', 'correo'].forEach(k => { f[k].value = a[k] || ''; }); f.activo.checked = a.activo;
  $('aseErr').textContent = ''; $('dAsesor').showModal();
});
$('fAse').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target;
  try {
    await rpc('asesor_editar', { ...T(), p_id: editAse.id, p_nombre: f.nombre.value, p_apellido: f.apellido.value, p_celular: f.celular.value, p_correo: f.correo.value, p_activo: f.activo.checked });
    $('dAsesor').close(); toast('Usuario actualizado'); cargarAsesores();
  } catch (er) { $('aseErr').textContent = er.message; }
});

// ---------- escenarios (admin) ----------
let escSt = null;
async function cargarEsc() {
  if (!S.esc) { try { S.esc = await rpc('escenarios', T()); } catch (e) { toast(e.message); return; } }
  const paq = S.cat.paquetes;
  const ms = S.esc.marcas.filter(m => !['Otros', 'Sin marca registrada'].includes(m.marca)).slice(0, 16);
  if (!escSt) escSt = { on: Object.fromEntries(ms.map(m => [m.marca, paq.includes(m.marca)])), d: Object.fromEntries(ms.map(m => [m.marca, 30])) };
  $('escTbl').innerHTML = ms.map((m, i) => `<div class="r" id="er${i}"><input type="checkbox" data-i="${i}" aria-label="${esc(m.marca)}"><div><b>${esc(m.marca)}</b><div class="hint">${usd(m.valor, 0)}</div></div>
     <div class="inl"><input type="range" min="0" max="70" step="5" data-r="${i}" aria-label="Descuento ${esc(m.marca)}"><b id="ed${i}"></b></div><div class="v" id="ev${i}"></div></div>`).join('');
  escSt.ms = ms; calcEsc();
}
function calcEsc() {
  const T0 = S.esc.total; let pk = 0, pv = 0;
  escSt.ms.forEach((m, i) => {
    const on = escSt.on[m.marca], d = escSt.d[m.marca];
    document.querySelector(`[data-i="${i}"]`).checked = on; const r = document.querySelector(`[data-r="${i}"]`); r.value = d; r.disabled = !on;
    $('ed' + i).textContent = d + ' %'; $('er' + i).classList.toggle('off', !on);
    $('ev' + i).textContent = on ? usd(m.valor * (1 - d / 100), 0) : 'Al saldo';
    if (on) { pk += m.valor * (1 - d / 100); pv += m.valor; }
  });
  const dl = +$('eLote').value, ds = +$('eSal').value, sv = T0 - pv, sr = sv * (1 - ds / 100), e1 = T0 * (1 - dl / 100), e2 = pk + sr;
  $('eLoteV').textContent = dl + ' %'; $('eSalD').textContent = ds + ' %'; $('eSalV').textContent = usd(sv, 0); $('eSalR').textContent = usd(sr, 0);
  $('e1v').textContent = usd(e1, 0); $('e2v').textContent = usd(e2, 0);
  $('e1s').textContent = `Descuento ${dl} % · con IGV ${usd(e1 * 1.18, 0)}`; $('e2s').textContent = `Paquetes + saldo · con IGV ${usd(e2 * 1.18, 0)}`;
  const df = e2 - e1;
  $('escFind').textContent = Math.abs(df) < 500 ? 'Con estos descuentos, ambos escenarios recuperan lo mismo.' : df > 0 ? `Vender por marcas recupera ${usd(df, 0)} más que el lote total.` : `Vender todo en un lote recupera ${usd(-df, 0)} más que por marcas.`;
}
$('escTbl').addEventListener('input', e => {
  const i = e.target.dataset.i ?? e.target.dataset.r; if (i === undefined) return; const m = escSt.ms[i].marca;
  if (e.target.dataset.i !== undefined) escSt.on[m] = e.target.checked; else escSt.d[m] = +e.target.value; calcEsc();
});
$('eLote').addEventListener('input', calcEsc); $('eSal').addEventListener('input', calcEsc);

// ---------- GERENCIA: utilidades ----------
const SITC = { 'Aceptada': ['#111111', [17, 17, 17]], 'Con oferta': ['#c9a227', [201, 162, 39]], 'Cotizada': ['#ead9a0', [234, 217, 160]], 'Libre': ['#d9d9d4', [217, 217, 212]] };
const pct = (a, b) => b ? (100 * a / b) : 0;
const p1 = v => Number(v || 0).toFixed(1) + ' %';
const hoy = () => new Date().toLocaleDateString('es-PE', { timeZone: 'America/Lima', day: '2-digit', month: '2-digit', year: 'numeric' });
const hoyF = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
async function pdfBase(titulo, sub) {
  const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.setFillColor(0, 0, 0); doc.rect(0, 0, 210, 30, 'F'); doc.setFillColor(201, 162, 39); doc.rect(0, 30, 210, 1.2, 'F');
  try { doc.addImage(await logo(), 'PNG', 14, 2.5, 23, 25.2); } catch (e) {}
  doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text(titulo, 196, 13, { align: 'right' });
  doc.setTextColor(226, 189, 74); doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.text(sub, 196, 20, { align: 'right' });
  doc.setTextColor(200, 200, 200); doc.text('Uso interno · Administración', 196, 25.5, { align: 'right' });
  doc.setTextColor(20, 20, 20); return doc;
}
function pdfPie(doc, nombre) {
  const np = doc.getNumberOfPages();
  for (let i = 1; i <= np; i++) { doc.setPage(i); doc.setFontSize(7.8); doc.setTextColor(120, 120, 120);
    doc.text('GS Automotriz · ' + nombre + ' · ' + hoy(), 14, 290); doc.text('Página ' + i + ' de ' + np, 196, 290, { align: 'right' }); }
}
const AT = { styles: { font: 'helvetica', fontSize: 8.6, cellPadding: 2, textColor: [20, 20, 20] }, headStyles: { fillColor: [0, 0, 0], textColor: [255, 255, 255] }, margin: { left: 14, right: 14 } };
function h3pdf(doc, y, t) { doc.setFont('helvetica', 'bold'); doc.setFontSize(11.5); doc.setTextColor(20, 20, 20); doc.text(t, 14, y); doc.setDrawColor(201, 162, 39); doc.setLineWidth(0.6); doc.line(14, y + 1.6, 60, y + 1.6); return y + 7; }

// ---------- AVANCE ----------
async function cargarAvance(force) {
  if (!S.av || force) { try { S.av = await rpc('gerencia_avance', T()); } catch (e) { toast(e.message); return; } }
  pintarAvance();
}
function avCalc() {
  const a = S.av, tot = a.total.costo, sit = a.situacion || {}, g = k => (sit[k] || { costo: 0, items: 0, marcas: 0 });
  const cot = g('Cotizada').costo + g('Con oferta').costo + g('Aceptada').costo;
  const d = +$('avDesc').value, acc = +a.cotizaciones.monto_aceptado || 0, pend = tot - (+a.cotizaciones.costo_aceptado || 0);
  return { tot, sit, g, cot, d, acc, pend, pendD: pend * (1 - d / 100), proy: acc + pend * (1 - d / 100) };
}
function pintarAvance() {
  const a = S.av, k = avCalc(), c = a.cotizaciones;
  $('avDescV').textContent = k.d + ' %';
  $('avFind').textContent = c.aceptadas ? `Ya hay ${c.aceptadas} cotización(es) aceptada(s) por ${usd(k.acc, 0)}, que cubren el ${p1(pct(k.g('Aceptada').costo, k.tot))} del inventario.`
    : `El ${p1(pct(k.cot, k.tot))} del inventario ya fue cotizado; todavía no hay cotizaciones aceptadas.`;
  const kp = [['Inventario al costo', usd(k.tot, 0), n0(a.total.items) + ' productos', 0],
    ['Cotizado', p1(pct(k.cot, k.tot)), usd(k.cot, 0) + ' al costo', 0],
    ['Con oferta', p1(pct(k.g('Con oferta').costo, k.tot)), c.con_oferta + ' cotización(es) con oferta', 1],
    ['Aceptado', p1(pct(k.g('Aceptada').costo, k.tot)), 'Monto de cierre ' + usd(k.acc, 0), 1],
    ['Cotizaciones', String((c.emitidas || 0) + (c.aceptadas || 0) + (c.rechazadas || 0)), `${c.emitidas || 0} vigentes · ${c.aceptadas || 0} aceptadas · ${c.rechazadas || 0} rechazadas`, 0],
    ['Descuento promedio', c.descuento_promedio == null ? '—' : c.descuento_promedio + ' %', 'En las cotizaciones emitidas', 1]];
  $('avKpis').innerHTML = kp.map(x => `<div class="kpi ${x[3] ? 'gd' : ''}"><div class="l">${x[0]}</div><div class="v">${esc(x[1])}</div><div class="s">${esc(x[2])}</div></div>`).join('');
  const orden = ['Aceptada', 'Con oferta', 'Cotizada', 'Libre'];
  $('avBar').innerHTML = orden.map(s => { const w = pct(k.g(s).costo, k.tot); return w > 0 ? `<div style="width:${w}%;background:${SITC[s][0]}" title="${s}"></div>` : ''; }).join('');
  $('avLeg').innerHTML = orden.map(s => `<span><i style="background:${SITC[s][0]}"></i>${s}: <b>${usd(k.g(s).costo, 0)}</b> (${p1(pct(k.g(s).costo, k.tot))}) · ${k.g(s).marcas} marcas</span>`).join('');
  const al = a.marcas.filter(m => m.alerta);
  $('avAlert').innerHTML = al.length ? al.map(m => `<div class="alert ${m.nivel === 'alta' ? 'bad' : m.nivel === 'info' ? 'info' : ''}"><b>${esc(m.marca)}:</b> ${esc(m.alerta)} (${esc(m.postores || '')})</div>`).join('') : '<p class="hint">Sin alertas: ninguna marca está cotizada ni comprometida con más de un postor.</p>';
  const ms = $('avTodas').checked ? a.marcas : a.marcas.slice(0, 15);
  $('avMarcas').innerHTML = '<tr><th>Marca</th><th class="r">Costo</th><th>Situación</th><th>Postores</th></tr>' + ms.map(m =>
    `<tr><td><b>${esc(m.marca)}</b><br><small>${n0(m.items)} productos</small></td><td class="r">${usd(m.costo, 0)}</td><td><span class="tag" style="background:${SITC[m.situacion][0]};color:${m.situacion === 'Aceptada' ? '#fff' : '#000'}">${m.situacion}</span></td><td>${esc(m.postores || '—')}</td></tr>`).join('');
  $('pjA').textContent = usd(k.acc, 0); $('pjP').textContent = usd(k.pend, 0); $('pjPD').textContent = usd(k.pendD, 0); $('pjT').textContent = usd(k.proy, 0);
  $('pjI').textContent = `Equivale al ${p1(pct(k.proy, k.tot))} del costo total del inventario. Con IGV: ${usd(k.proy * 1.18, 0)}.`;
  $('avAse').innerHTML = '<tr><th>Asesor</th><th class="r">Cotiz.</th><th class="r">Acept.</th><th class="r">Ofertas</th><th class="r">Cotizado</th></tr>' +
    (a.asesores.map(x => `<tr><td>${esc(x.asesor)}</td><td class="r">${x.cotizaciones}</td><td class="r">${x.aceptadas}</td><td class="r">${x.ofertas}</td><td class="r">${usd(x.monto_cotizado, 0)}</td></tr>`).join('') || '<tr><td colspan="5">Sin cotizaciones.</td></tr>');
  $('avPos').innerHTML = '<tr><th>Postor</th><th class="r">Cotiz.</th><th class="r">Ofertas</th><th class="r">Mejor oferta</th></tr>' +
    (a.postores.map(x => `<tr><td>${esc(x.postor)}<br><small>${esc(x.doc)}</small></td><td class="r">${x.cotizaciones}</td><td class="r">${x.ofertas}</td><td class="r">${x.mejor_oferta_pct == null ? '—' : x.mejor_oferta_pct + ' % del costo'}</td></tr>`).join('') || '<tr><td colspan="4">Sin postores con cotización.</td></tr>');
}
$('avDesc').addEventListener('input', () => S.av && pintarAvance());
$('avTodas').addEventListener('change', () => S.av && pintarAvance());
$('avRefresh').addEventListener('click', () => cargarAvance(true));
$('avPdf').addEventListener('click', async () => {
  try {
    await cargarAvance(true); const a = S.av, k = avCalc(), c = a.cotizaciones;
    const doc = await pdfBase('Reporte de avance de la liquidación', 'Corte: ' + hoy());
    let y = 40;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text(doc.splitTextToSize($('avFind').textContent, 182), 14, y); y += 12;
    const kp = [['Inventario al costo', usd(k.tot, 0)], ['Cotizado', p1(pct(k.cot, k.tot))], ['Aceptado', p1(pct(k.g('Aceptada').costo, k.tot))], ['Monto de cierre', usd(k.acc, 0)]];
    kp.forEach((x, i) => { const bx = 14 + i * 46; doc.setFillColor(245, 245, 243); doc.rect(bx, y, 43, 20, 'F'); doc.setFillColor(i % 2 ? 201 : 0, i % 2 ? 162 : 0, i % 2 ? 39 : 0); doc.rect(bx, y, 43, 1.4, 'F');
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(90, 90, 90); doc.text(x[0], bx + 3, y + 7);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(20, 20, 20); doc.text(x[1], bx + 3, y + 15); });
    y += 30; y = h3pdf(doc, y, 'Situación del inventario, al costo');
    let x0 = 14; ['Aceptada', 'Con oferta', 'Cotizada', 'Libre'].forEach(s => { const w = 182 * pct(k.g(s).costo, k.tot) / 100; if (w > 0) { doc.setFillColor(...SITC[s][1]); doc.rect(x0, y, w, 9, 'F'); x0 += w; } });
    y += 14; doc.setFontSize(8.8); doc.setFont('helvetica', 'normal');
    ['Aceptada', 'Con oferta', 'Cotizada', 'Libre'].forEach((s, i) => { const lx = 14 + (i % 2) * 92, ly = y + Math.floor(i / 2) * 5.5; doc.setFillColor(...SITC[s][1]); doc.rect(lx, ly - 3, 3.5, 3.5, 'F');
      doc.setTextColor(20, 20, 20); doc.text(`${s}: ${usd(k.g(s).costo, 0)} (${p1(pct(k.g(s).costo, k.tot))}) · ${k.g(s).marcas} marcas`, lx + 5.5, ly); });
    y += 16; y = h3pdf(doc, y, 'Proyección de cierre');
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
    doc.text(doc.splitTextToSize(`Aceptado ${usd(k.acc, 0)} + pendiente ${usd(k.pend, 0)} al costo con ${k.d} % de descuento (${usd(k.pendD, 0)}) = proyección total ${usd(k.proy, 0)} sin IGV (${p1(pct(k.proy, k.tot))} del costo; con IGV ${usd(k.proy * 1.18, 0)}).`, 182), 14, y); y += 13;
    const al = a.marcas.filter(m => m.alerta);
    y = h3pdf(doc, y, 'Alertas'); doc.setFont('helvetica', 'normal'); doc.setFontSize(9.2);
    if (!al.length) { doc.text('Sin alertas: ninguna marca está comprometida con más de un postor.', 14, y); y += 8; }
    else al.forEach(m => { const t = doc.splitTextToSize(`• ${m.marca}: ${m.alerta} (${m.postores || ''})`, 182); doc.text(t, 14, y); y += t.length * 4.3 + 1.5; });
    y += 3;
    doc.autoTable({ ...AT, startY: y, head: [['Marca de vehículo', 'Productos', 'Costo', 'Situación', 'Postores']],
      body: a.marcas.slice(0, 15).map(m => [m.marca, n0(m.items), usd(m.costo, 0), m.situacion, m.postores || '-']),
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 4: { cellWidth: 60 } } });
    y = doc.lastAutoTable.finalY + 8; if (y > 250) { doc.addPage(); y = 20; }
    y = h3pdf(doc, y, 'Por asesor');
    doc.autoTable({ ...AT, startY: y, head: [['Asesor', 'Cotizaciones', 'Aceptadas', 'Ofertas', 'Monto cotizado']],
      body: a.asesores.map(x => [x.asesor, x.cotizaciones, x.aceptadas, x.ofertas, usd(x.monto_cotizado, 0)]), columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' } } });
    y = doc.lastAutoTable.finalY + 8; if (y > 250) { doc.addPage(); y = 20; }
    y = h3pdf(doc, y, 'Cotizaciones');
    doc.autoTable({ ...AT, startY: y, head: [['N°', 'Fecha', 'Postor', 'Descripción', 'Estado', 'Precio', 'Cierre']],
      body: a.lista.map(x => [x.numero, fecha(x.fecha), x.postor, x.descripcion, x.estado, usd(x.precio, 0), usd(x.cierre, 0)]),
      styles: { ...AT.styles, fontSize: 7.8 }, columnStyles: { 3: { cellWidth: 52 }, 5: { halign: 'right' }, 6: { halign: 'right' } } });
    doc.setFont('helvetica', 'italic'); doc.setFontSize(8); doc.setTextColor(90, 90, 90);
    y = doc.lastAutoTable.finalY + 6; if (y > 280) { doc.addPage(); y = 20; }
    doc.text('Montos sin IGV. Monto de cierre: última oferta registrada o, si no hay ofertas, el precio cotizado.', 14, y);
    pdfPie(doc, 'Reporte de avance'); doc.save('Reporte_avance_liquidacion_' + hoyF() + '.pdf');
  } catch (e) { toast('No se pudo generar el reporte: ' + e.message); }
});
$('avXls').addEventListener('click', async () => {
  try {
    await cargarAvance(true); const a = S.av, k = avCalc(); const of = await rpc('gerencia_ofertas', T());
    const wb = XLSX.utils.book_new(), add = (n, aoa, w) => { const ws = XLSX.utils.aoa_to_sheet(aoa); if (w) ws['!cols'] = w.map(x => ({ wch: x })); XLSX.utils.book_append_sheet(wb, ws, n); };
    add('Resumen', [['GS AUTOMOTRIZ · Avance de la liquidación · ' + hoy()], [], ['Indicador', 'Valor'], ['Inventario al costo (sin IGV)', k.tot],
      ['Cotizado al costo', k.cot], ['Con oferta al costo', k.g('Con oferta').costo], ['Aceptado al costo', k.g('Aceptada').costo], ['Monto de cierre aceptado', k.acc],
      ['Pendiente al costo', k.pend], ['Descuento supuesto para lo pendiente (%)', k.d], ['Proyección total (sin IGV)', k.proy], ['Descuento promedio cotizado (%)', a.cotizaciones.descuento_promedio]], [44, 18]);
    add('Marcas', [['Marca', 'Productos', 'Unidades', 'Costo', 'Situación', 'Cotizaciones', 'Postores', 'Alerta'], ...a.marcas.map(m => [m.marca, m.items, +m.unidades, +m.costo, m.situacion, m.cotizaciones, m.postores || '', m.alerta || ''])], [24, 10, 10, 14, 12, 12, 40, 30]);
    add('Cotizaciones', [['N°', 'Fecha', 'Estado', 'Postor', 'Asesor', 'Descripción', 'Productos', 'Descuento %', 'Precio sin IGV', 'Costo', 'Ofertas', 'Monto de cierre'],
      ...a.lista.map(x => [x.numero, fecha(x.fecha), x.estado, x.postor, x.asesor, x.descripcion, x.items, +x.descuento, +x.precio, +x.costo, x.ofertas, +x.cierre])], [14, 11, 10, 30, 20, 40, 10, 10, 14, 14, 8, 14]);
    add('Ofertas', [['Fecha', 'Cotización', 'Postor', 'Descripción', 'Monto ofrecido', 'Incluye IGV', 'Monto sin IGV', 'Costo', '% del costo', 'Registró', 'Observación'],
      ...of.map(o => [fecha(o.fecha), o.cotizacion, o.postor, o.descripcion, +o.monto, o.incluye_igv ? 'Sí' : 'No', +o.monto_sin_igv, +o.costo, +(pct(o.monto_sin_igv, o.costo)).toFixed(1), o.registrado_por, o.observacion || ''])], [11, 14, 30, 40, 14, 10, 14, 14, 10, 20, 30]);
    add('Asesores', [['Asesor', 'Cotizaciones', 'Aceptadas', 'Ofertas', 'Monto cotizado'], ...a.asesores.map(x => [x.asesor, x.cotizaciones, x.aceptadas, x.ofertas, +x.monto_cotizado])], [28, 12, 10, 10, 16]);
    add('Postores', [['Postor', 'Documento', 'Cotizaciones', 'Aceptadas', 'Ofertas', 'Mejor oferta (% del costo)'], ...a.postores.map(x => [x.postor, x.doc, x.cotizaciones, x.aceptadas, x.ofertas, x.mejor_oferta_pct])], [32, 18, 12, 10, 10, 22]);
    XLSX.writeFile(wb, 'Avance_liquidacion_' + hoyF() + '.xlsx');
  } catch (e) { toast('No se pudo generar el Excel: ' + e.message); }
});

// ---------- OFERTAS ----------
let UMB = { ap: 10, ob: 30, mn: 50 };
try { Object.assign(UMB, JSON.parse(localStorage.getItem('gs-umbrales') || '{}')); } catch (e) {}
async function cargarOfertas() {
  try { S.of = await rpc('gerencia_ofertas', T()); } catch (e) { toast(e.message); return; }
  const sel = $('ofMarca'), cur = sel.value;
  const ms = [...new Set(S.of.flatMap(o => o.marcas || []))].sort();
  sel.innerHTML = '<option value="">Todas las ofertas</option>' + ms.map(m => `<option>${esc(m)}</option>`).join('');
  if (ms.includes(cur)) sel.value = cur;
  $('ofAp').value = UMB.ap; $('ofOb').value = UMB.ob; $('ofMn').value = UMB.mn; pintarOfertas();
}
function evalOf(o) {
  const p = pct(o.monto_sin_igv, o.costo), pA = o.costo * (1 - UMB.ap / 100), pO = o.costo * (1 - UMB.ob / 100), pM = o.costo * (1 - UMB.mn / 100);
  const zona = o.monto_sin_igv >= pO ? ['ok', 'Dentro del objetivo'] : o.monto_sin_igv >= pM ? ['neg', 'Negociable'] : ['bajo', 'Bajo el mínimo: elevar a Gerencia'];
  const contra = o.monto_sin_igv >= pA ? null : Math.max(pO, (o.monto_sin_igv + pA) / 2);
  return { p, zona, contra, pO, pM };
}
function pintarOfertas() {
  const m = $('ofMarca').value;
  let l = S.of.filter(o => !m || (o.marcas || []).includes(m));
  if (m) l = l.slice().sort((a, b) => pct(b.monto_sin_igv, b.costo) - pct(a.monto_sin_igv, a.costo));
  $('ofFind').textContent = !S.of.length ? 'Aún no hay ofertas registradas. Los asesores las registran desde Cotizaciones con el botón “Oferta”.'
    : m ? `${l.length} oferta(s) que incluyen ${m}, ordenadas de la mejor a la peor según el porcentaje del costo que ofrecen.`
    : `${S.of.length} oferta(s) registradas. Umbrales: apertura ${UMB.ap} %, objetivo ${UMB.ob} %, mínimo ${UMB.mn} % de descuento.`;
  $('ofLista').innerHTML = l.map((o, i) => { const e = evalOf(o); return `<div class="it" style="grid-template-columns:minmax(0,1fr)"><div>
      <div class="t">${m ? `<span class="rank">${i + 1}</span>` : ''}${esc(o.postor)} · ${esc(o.cotizacion)} <span class="zona ${e.zona[0]}">${e.zona[1]}</span></div>
      <div class="s">${esc(o.descripcion)} · ${fecha(o.fecha)} · registró ${esc(o.registrado_por)} · cotización ${esc(o.estado)}</div>
      ${o.observacion ? `<div class="s">“${esc(o.observacion)}”</div>` : ''}
      <div class="ofx"><div><small>Oferta sin IGV</small><b>${usd(o.monto_sin_igv, 0)}</b></div><div><small>% del costo</small><b>${p1(e.p)}</b></div>
      <div><small>Descuento implícito</small><b>${p1(100 - e.p)}</b></div><div><small>Precio cotizado</small><b>${usd(o.precio_cotizado, 0)}</b></div>
      <div><small>Precio objetivo</small><b>${usd(e.pO, 0)}</b></div><div><small>Contraoferta sugerida</small><b>${['Aceptada', 'Rechazada'].includes(o.estado) ? 'Cerrada' : e.contra ? usd(e.contra, 0) : 'Aceptable'}</b></div></div></div></div>`; }).join('');
}
['ofAp', 'ofOb', 'ofMn'].forEach(id => $(id).addEventListener('input', () => {
  UMB = { ap: +$('ofAp').value || 0, ob: +$('ofOb').value || 0, mn: +$('ofMn').value || 0 };
  try { localStorage.setItem('gs-umbrales', JSON.stringify(UMB)); } catch (e) {} pintarOfertas();
}));
$('ofMarca').addEventListener('change', pintarOfertas);
$('ofXls').addEventListener('click', () => {
  try {
    const m = $('ofMarca').value, l = S.of.filter(o => !m || (o.marcas || []).includes(m));
    const ws = XLSX.utils.aoa_to_sheet([['GS AUTOMOTRIZ · Ofertas recibidas' + (m ? ' que incluyen ' + m : '') + ' · ' + hoy()], [],
      ['Fecha', 'Cotización', 'Postor', 'Documento', 'Descripción', 'Oferta sin IGV', 'Costo', '% del costo', 'Zona', 'Precio cotizado', 'Contraoferta sugerida', 'Asesor', 'Observación'],
      ...l.map(o => { const e = evalOf(o); return [fecha(o.fecha), o.cotizacion, o.postor, o.postor_doc, o.descripcion, +o.monto_sin_igv, +o.costo, +e.p.toFixed(1), e.zona[1], +o.precio_cotizado, e.contra ? Math.round(e.contra) : '', o.asesor, o.observacion || '']; })]);
    ws['!cols'] = [11, 14, 30, 16, 40, 14, 14, 10, 26, 14, 16, 20, 30].map(w => ({ wch: w }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Ofertas'); XLSX.writeFile(wb, 'Ofertas_' + hoyF() + '.xlsx');
  } catch (e) { toast('No se pudo generar el Excel: ' + e.message); }
});

// ---------- ESCENARIOS: PDF ----------
$('escPdf').addEventListener('click', async () => {
  if (!escSt) return;
  try {
    const doc = await pdfBase('Simulación de escenarios de venta', 'Fecha: ' + hoy());
    let y = 40; doc.setFont('helvetica', 'bold'); doc.setFontSize(12.5); doc.text(doc.splitTextToSize($('escFind').textContent, 182), 14, y); y += 10;
    [['Escenario 1 · Todo en un lote', $('e1v').textContent, $('e1s').textContent, [0, 0, 0]], ['Escenario 2 · Por marcas + saldo', $('e2v').textContent, $('e2s').textContent, [201, 162, 39]]].forEach((e, i) => {
      const bx = 14 + i * 93; doc.setFillColor(245, 245, 243); doc.rect(bx, y, 89, 26, 'F'); doc.setFillColor(...e[3]); doc.rect(bx, y, 89, 1.6, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.text(e[0], bx + 4, y + 8); doc.setFontSize(17); doc.text(e[1], bx + 4, y + 17);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(90, 90, 90); doc.text(e[2], bx + 4, y + 23); doc.setTextColor(20, 20, 20); });
    y += 34; y = h3pdf(doc, y, 'Paquetes por marca');
    const T0 = S.esc.total; let pv = 0;
    const body = escSt.ms.filter(m => escSt.on[m.marca]).map(m => { pv += m.valor; const d = escSt.d[m.marca]; return [m.marca, usd(m.valor, 0), d + ' %', usd(m.valor * (1 - d / 100), 0)]; });
    const ds = +$('eSal').value; body.push(['Saldo (resto)', usd(T0 - pv, 0), ds + ' %', usd((T0 - pv) * (1 - ds / 100), 0)]);
    doc.autoTable({ ...AT, startY: y, head: [['Paquete', 'Valor al costo', 'Descuento', 'Se recupera']], body, columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } } });
    y = doc.lastAutoTable.finalY + 6; doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
    doc.text(`Lote total: descuento ${$('eLote').value} % sobre ${usd(T0, 0)} al costo.`, 14, y);
    doc.setFont('helvetica', 'italic'); doc.setFontSize(8.5); doc.setTextColor(90, 90, 90); doc.text('Montos al costo sin IGV. Simulación con supuestos de descuento; no son ofertas recibidas.', 14, y + 6);
    pdfPie(doc, 'Simulación de escenarios'); doc.save('Simulacion_escenarios_' + hoyF() + '.pdf');
  } catch (e) { toast('No se pudo generar el PDF: ' + e.message); }
});

// ---------- PDF ----------
let logoData = null;
async function logo() {
  if (logoData) return logoData;
  const b = await (await fetch('https://gsautomotriz.github.io/logo.png')).blob();
  logoData = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); });
  return logoData;
}
async function pdf(c) {
  try {
    const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const W = 210, M = 16; let y;
    doc.setFillColor(0, 0, 0); doc.rect(0, 0, W, 34, 'F');
    doc.setFillColor(201, 162, 39); doc.rect(0, 34, W, 1.4, 'F');
    try { doc.addImage(await logo(), 'PNG', M, 3, 25.5, 28); } catch (e) {}
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.text('COTIZACIÓN', W - M, 15, { align: 'right' });
    doc.setTextColor(226, 189, 74); doc.setFontSize(13); doc.text('N° ' + c.numero, W - M, 22.5, { align: 'right' });
    doc.setTextColor(220, 220, 220); doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
    doc.text('Fecha: ' + fecha(c.fecha) + '   ·   Válida hasta: ' + fecha(c.fecha, c.validez_dias), W - M, 29, { align: 'right' });
    doc.setTextColor(20, 20, 20);
    y = 44;
    const box = (x, w, title, lines) => {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(138, 106, 0); doc.text(title, x, y);
      doc.setTextColor(20, 20, 20); let yy = y + 5.5;
      lines.forEach((l, i) => { doc.setFont('helvetica', i === 0 ? 'bold' : 'normal'); doc.setFontSize(i === 0 ? 10.5 : 9.5);
        doc.splitTextToSize(l, w).forEach(t => { doc.text(t, x, yy); yy += i === 0 ? 5 : 4.4; }); });
      return yy;
    };
    const a = c.asesor, p = c.postor, half = (W - 2 * M - 8) / 2;
    const y1 = box(M, half, 'DE', [EMPRESA.nombre, EMPRESA.razon, 'RUC ' + EMPRESA.ruc, EMPRESA.dir,
      'Asesor: ' + a.nombre + ' ' + a.apellido, 'Celular: ' + a.celular + (a.correo ? '   ·   ' + a.correo : '')]);
    const y2 = box(M + half + 8, half, 'PARA', [p.nombre, p.tipo_doc + ' ' + p.num_doc, p.contacto ? 'Contacto: ' + p.contacto : 'Contacto: -',
      'Celular: ' + (p.celular || '-'), p.correo ? 'Correo: ' + p.correo : '', p.ciudad ? 'Ciudad: ' + p.ciudad : ''].filter(Boolean));
    y = Math.max(y1, y2) + 4;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
    doc.text(doc.splitTextToSize('De nuestra consideración: por medio de la presente le hacemos llegar nuestra oferta por la mercadería que se detalla, correspondiente a la liquidación del almacén de GS Automotriz.', W - 2 * M), M, y);
    y += 11;
    const body = [[c.descripcion, n0(c.items), n0(c.unidades), usd(c.precio_sin_igv)]];
    doc.autoTable({ startY: y, margin: { left: M, right: M }, head: [['Descripción', 'Productos', 'Unidades', 'Importe sin IGV']], body,
      styles: { font: 'helvetica', fontSize: 9.5, cellPadding: 3, textColor: [20, 20, 20] }, headStyles: { fillColor: [0, 0, 0], textColor: [255, 255, 255] },
      columnStyles: { 0: { cellWidth: 92 }, 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right', fontStyle: 'bold' } } });
    y = doc.lastAutoTable.finalY + 4;
    const tot = c.con_igv ? [['Subtotal (sin IGV)', usd(c.precio_sin_igv)], ['IGV 18 %', usd(c.igv)], ['TOTAL (incluye IGV)', usd(c.total_con_igv)]]
                          : [['TOTAL (sin IGV)', usd(c.precio_sin_igv)]];
    tot.forEach((r, i) => {
      const last = i === tot.length - 1;
      if (last) { doc.setFillColor(201, 162, 39); doc.rect(W - M - 82, y - 4.6, 82, 7.4, 'F'); }
      doc.setFont('helvetica', last ? 'bold' : 'normal'); doc.setFontSize(last ? 11 : 10);
      doc.text(r[0], W - M - 80, y); doc.text(r[1], W - M - 2, y, { align: 'right' }); y += 7.4;
    });
    doc.setFont('helvetica', 'italic'); doc.setFontSize(8.8); doc.setTextColor(90, 90, 90);
    doc.text(c.con_igv ? 'Precios en dólares americanos (US$).' : 'Precios en dólares americanos (US$). El precio NO incluye IGV, que se agregará según ley.', M, y + 1);
    doc.text('Se adjunta archivo Excel con el detalle de los ' + n0(c.items) + ' productos (' + n0(c.unidades) + ' unidades).', M, y + 5.5);
    y += 13; doc.setTextColor(20, 20, 20);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text('Términos y condiciones', M, y); y += 2;
    doc.setDrawColor(201, 162, 39); doc.setLineWidth(0.6); doc.line(M, y, M + 46, y); y += 5;
    TERMINOS.forEach((t, i) => {
      const txt = doc.splitTextToSize(t[1], W - 2 * M - 7);
      if (y + 5 + txt.length * 4 > 262) { doc.addPage(); y = 20; }
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9.3); doc.text((i + 1) + '. ' + t[0], M, y); y += 4.4;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); txt.forEach(l => { doc.text(l, M + 4, y); y += 4; }); y += 1.8;
    });
    if (y + 26 > 284) { doc.addPage(); y = 40; }
    y = Math.min(Math.max(y + 14, 255), 270);
    doc.setDrawColor(20, 20, 20); doc.setLineWidth(0.3); doc.line(W / 2 - 35, y, W / 2 + 35, y);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text(a.nombre + ' ' + a.apellido, W / 2, y + 5, { align: 'center' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text((a.rol === 'admin' ? 'Administración' : 'Asesor de ventas') + ' · GS Automotriz', W / 2, y + 9.5, { align: 'center' });
    const np = doc.getNumberOfPages();
    for (let i = 1; i <= np; i++) { doc.setPage(i); doc.setFontSize(7.8); doc.setTextColor(120, 120, 120);
      doc.text('GS Automotriz · RUC ' + EMPRESA.ruc + ' · ' + c.numero, M, 290); doc.text('Página ' + i + ' de ' + np, W - M, 290, { align: 'right' }); }
    doc.save(c.numero + '_' + p.nombre.replace(/[^A-Za-z0-9]+/g, '_').slice(0, 40) + '.pdf');
  } catch (e) { toast('No se pudo generar el PDF: ' + e.message); }
}

// ---------- Excel ----------
async function excel(c) {
  try {
    toast('Preparando Excel…');
    const rows = await rpc('cotizacion_productos', { ...T(), p_modo: c.modo, p_marcas: c.marcas });
    const head = ['N°', 'Código GS', 'Código OEM', 'Producto', 'Aplicación', 'Marca de vehículo', 'Marca del producto', 'Medida', 'Stock (unidades)'];
    const aoa = [
      ['GS AUTOMOTRIZ · Detalle de la cotización ' + c.numero], ['Postor: ' + c.postor.nombre + ' (' + c.postor.tipo_doc + ' ' + c.postor.num_doc + ')'],
      ['Fecha: ' + fecha(c.fecha) + ' · Válida hasta: ' + fecha(c.fecha, c.validez_dias)], [c.descripcion], [],
      head, ...rows.map((r, i) => [i + 1, r[0], r[1] || '', r[2] || '', r[3] || '', r[4] || '', r[5] || '', r[6] || '', Number(r[7])]),
      [], ['', '', '', 'TOTAL', '', '', '', n0(rows.length) + ' productos', rows.reduce((s, r) => s + Number(r[7]), 0)],
      [], ['Cantidades según sistema al 12.12.2026. Las cantidades y el precio final se determinan en el Inventario Físico Valorado de Transferencia.']];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [6, 10, 18, 38, 34, 18, 18, 12, 14].map(w => ({ wch: w }));
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 5, c: 0 }, e: { r: 5 + rows.length, c: 8 } }) };
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Detalle');
    XLSX.writeFile(wb, c.numero + '_Detalle_productos.xlsx');
  } catch (e) { toast('No se pudo generar el Excel: ' + e.message); }
}

// ---------- inicio ----------
(async () => {
  if (S.token) {
    try { S.user = await rpc('yo', T()); await entrar(); return; } catch (e) { salir(true); }
  }
  show('login');
})();
})();
