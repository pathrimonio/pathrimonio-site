import{j as e}from"./vendor-react-BwKh17ZG.js";import{s as l}from"./vendor-react-server-mqofj-ea.js";import{Q as m}from"./vendor-qrcode-C-Hx6dN4.js";import{r as p,c}from"./index-CUwawUpQ.js";import{aN as d,l as h,aO as g,aP as f,M as x}from"./vendor-icons-B3xcglYM.js";import"./vendor-COg3n3zL.js";import"./vendor-leaflet-B4iaomRa.js";import"./vendor-ubigeo-CV_XCYeL.js";function u(t){const r=t.trim().length;return r<=16?50:r<=24?42:r<=34?34:27}function b(t,r,a){const s=t.trim(),o=r.trim(),i=!o||s.toLowerCase().includes(o.toLowerCase())?s:s?`${s} · ${o}`:o,n=c(a);return i?`${i}, ${n}`:n}function w({input:t,qrSvg:r}){const a=t.rubro.trim()||"Comercio local",s=p(a),o=t.url.replace(/^https?:\/\//,"").replace(/\/$/,""),i=b(t.address,t.locality,t.country);return e.jsxs("main",{className:"poster",children:[e.jsxs("header",{className:"poster-head",children:[e.jsx("img",{className:"poster-logo",src:t.logoUrl,alt:"SiHay"}),e.jsxs("div",{children:[e.jsx("p",{className:"poster-kicker",children:"¡Escanéame!"}),e.jsxs("p",{className:"poster-tagline",children:["y mira lo que ",e.jsx("b",{children:"sí hay"})," en este negocio"]})]})]}),e.jsxs("section",{className:"poster-body",children:[e.jsxs("div",{className:"poster-rubro",children:[e.jsx(s,{"aria-hidden":"true"}),e.jsx("span",{children:a})]}),e.jsx("h1",{style:{fontSize:`${u(t.name)}pt`},children:t.name}),e.jsx("p",{className:"poster-invite",children:"Revisa nuestro catálogo desde tu celular: qué hay disponible, a qué precio y dónde encontrarlo en tienda."}),e.jsxs("div",{className:"poster-qr-wrap",children:[e.jsxs("span",{className:"poster-qr-tab",children:[e.jsx(d,{"aria-hidden":"true"})," Apunta tu cámara aquí"]}),e.jsx("div",{className:"poster-qr",dangerouslySetInnerHTML:{__html:r}})]}),e.jsxs("ol",{className:"poster-steps",children:[e.jsxs("li",{children:[e.jsxs("span",{className:"poster-step-head",children:[e.jsx("span",{className:"poster-step-n",children:"1"}),e.jsx(h,{"aria-hidden":"true"})]}),"Abre la cámara"]}),e.jsxs("li",{children:[e.jsxs("span",{className:"poster-step-head",children:[e.jsx("span",{className:"poster-step-n",children:"2"}),e.jsx(g,{"aria-hidden":"true"})]}),"Apunta al código"]}),e.jsxs("li",{children:[e.jsxs("span",{className:"poster-step-head",children:[e.jsx("span",{className:"poster-step-n",children:"3"}),e.jsx(f,{"aria-hidden":"true"})]}),"Revisa y reserva"]})]})]}),e.jsxs("footer",{className:"poster-foot",children:[i&&e.jsxs("div",{className:"poster-place",children:[e.jsx(x,{"aria-hidden":"true"})," ",i]}),e.jsx("div",{className:"poster-url",children:o}),e.jsx("div",{className:"poster-free",children:"Sin instalar apps · Gratis para ti"})]})]})}const y=`
@page { size: A4 portrait; margin: 8mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; }
body { font-family: "Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif; color: #111315; background: #e6e6ea; }
.toolbar { position: sticky; top: 0; z-index: 2; display: flex; gap: 14px; align-items: center; justify-content: center; flex-wrap: wrap; padding: 10px 14px; background: #111315; color: #fff; font-size: 13px; }
.toolbar button { background: #FFC107; color: #111315; border: 0; border-radius: 999px; padding: 9px 20px; font-weight: 800; font-size: 14px; cursor: pointer; }
.toolbar span { color: rgba(255,255,255,.75); }
.poster { width: 194mm; height: 280mm; margin: 10mm auto; background: #FFC107; border-radius: 8mm; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 8px 30px rgba(0,0,0,.22); }
@media print { body { background: #fff; } .toolbar { display: none; } .poster { margin: 0 auto; box-shadow: none; } }
.poster svg { flex-shrink: 0; }
.poster-head { background: #111315; color: #fff; display: flex; align-items: center; gap: 7mm; padding: 6mm 10mm; }
.poster-logo { width: 30mm; height: 30mm; border-radius: 50%; flex-shrink: 0; box-shadow: 0 0 0 1.2mm #FFC107; }
.poster-kicker { margin: 0; font-size: 46pt; font-weight: 900; color: #FFC107; line-height: 1; letter-spacing: -.5pt; text-transform: uppercase; }
.poster-tagline { margin: 2.5mm 0 0; font-size: 18pt; font-weight: 600; line-height: 1.2; }
.poster-tagline b { color: #FFC107; }
.poster-body { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; text-align: center; padding: 7mm 12mm 6mm; gap: 3.5mm; }
.poster-rubro { display: inline-flex; align-items: center; gap: 2.5mm; max-width: 100%; background: #111315; color: #FFC107; border-radius: 999px; padding: 2.4mm 6.5mm; font-size: 15pt; font-weight: 800; text-transform: uppercase; letter-spacing: .6pt; }
.poster-rubro svg { width: 7.5mm; height: 7.5mm; }
.poster h1 { margin: 0; font-weight: 900; line-height: 1.04; letter-spacing: -.5pt; max-width: 100%; overflow-wrap: anywhere; text-wrap: balance; }
.poster-invite { margin: 0; max-width: 158mm; text-wrap: balance; font-size: 14.5pt; font-weight: 600; line-height: 1.3; }
.poster-qr-wrap { position: relative; flex: 1 1 0; min-height: 0; max-height: 118mm; margin: 6mm 0 2mm; display: flex; background: #fff; border: 2.2mm solid #111315; border-radius: 7mm; padding: 4.5mm 2.5mm 2.5mm; }
.poster-qr-tab { position: absolute; top: 0; left: 50%; transform: translate(-50%, -62%); display: inline-flex; align-items: center; gap: 2mm; white-space: nowrap; background: #111315; color: #fff; border-radius: 999px; padding: 2mm 6mm; font-size: 12.5pt; font-weight: 800; text-transform: uppercase; letter-spacing: .4pt; }
.poster-qr-tab svg { width: 5.5mm; height: 5.5mm; color: #FFC107; }
.poster-qr { height: 100%; aspect-ratio: 1 / 1; }
.poster-qr svg { display: block; width: 100%; height: 100%; }
.poster-steps { list-style: none; margin: 0; padding: 0; width: 100%; display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; }
.poster-steps li { display: flex; flex-direction: column; align-items: center; gap: 1.6mm; padding: 3mm 2mm; border-radius: 4mm; background: rgba(255,255,255,.6); font-size: 12.5pt; font-weight: 800; }
.poster-step-head { display: inline-flex; align-items: center; gap: 2mm; }
.poster-step-head svg { width: 7mm; height: 7mm; }
.poster-step-n { display: inline-grid; place-items: center; width: 7.5mm; height: 7.5mm; border-radius: 50%; background: #111315; color: #FFC107; font-size: 12pt; font-weight: 900; }
.poster-foot { background: #111315; color: #fff; padding: 4.5mm 10mm; display: grid; gap: 1.4mm; justify-items: center; text-align: center; }
.poster-place { display: inline-flex; align-items: center; gap: 2mm; font-size: 12pt; font-weight: 600; }
.poster-place svg { width: 5mm; height: 5mm; color: #FFC107; }
.poster-url { font-family: ui-monospace, Consolas, "Courier New", monospace; font-size: 12.5pt; font-weight: 700; color: #FFC107; word-break: break-all; }
.poster-free { font-size: 10pt; color: rgba(255,255,255,.7); }
`;function j(t){return t.replace(/[&<>"']/g,r=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[r]??r)}async function $(t){const r=await m.toString(t.url,{type:"svg",margin:3,errorCorrectionLevel:"Q",color:{dark:"#111315",light:"#ffffff"}}),a=l.renderToStaticMarkup(e.jsx(w,{input:t,qrSvg:r})),s=t.autoPrint?"<script>window.addEventListener('load', function () { setTimeout(function () { window.print(); }, 300); });<\/script>":"";return`<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Cartel QR — ${j(t.name)}</title>
<style>${y}</style>
</head>
<body>
<div class="toolbar">
  <button type="button" onclick="window.print()">Imprimir cartel</button>
  <span>Hoja A4 vertical. Si los colores no salen, activa “Gráficos de fondo” al imprimir.</span>
</div>
${a}
${s}
</body>
</html>`}export{$ as buildQrPosterHtml,b as placeLabel};
