/**
 * ORBIT — styles. Gateway look shared with COST v2 (shell-d.js): dark tool
 * bar with the orange rule, light numbered page spine, gray page, white
 * cards, a live summary rail with a dark totals card. One accent (orange);
 * everything else ink and gray. Scoped under .orb-app.
 * @module tools/center-of-gravity/ui-styles
 */
export function orbitStyles() {
  return `<style id="orb-styles">
.orb-app{--orb-spine:212px;--orb-rail:300px;display:grid;grid-template-columns:var(--orb-spine) minmax(0,1fr) var(--orb-rail);grid-template-rows:56px minmax(0,1fr);height:calc(100vh - 56px);min-height:560px;background:var(--gw-page,#f4f4f4);color:var(--ies-gray-900,#171717);font-family:var(--font-ui,Inter,system-ui,sans-serif);}
.orb-app--embed{height:100%;}
.orb-app *{box-sizing:border-box;}
.orb-top{grid-column:1/4;display:flex;align-items:center;gap:12px;background:var(--gw-toolbar,#1f1f1f);color:#e5e5e5;padding:0 16px;border-bottom:3px solid var(--ies-orange,#ff3a00);min-width:0;}
.orb-back{background:transparent;border:1px solid #3f3f3f;color:#e5e5e5;border-radius:7px;padding:5px 10px;cursor:pointer;font-size:13px;}
.orb-back:hover{border-color:#737373;}
.orb-mark{width:30px;height:30px;border-radius:7px;border:1.5px solid #e5e5e5;display:grid;place-items:center;color:#fff;flex:none;}
.orb-title{color:#fff;font-size:15px;font-weight:800;letter-spacing:.05em;padding-right:12px;border-right:1px solid #3f3f3f;white-space:nowrap;}
.orb-crumb{font-size:12.5px;color:#a3a3a3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:320px;}
.orb-crumb b{color:#f5f5f5;font-weight:600;}
.orb-chip{font-size:10.5px;font-weight:600;border-radius:99px;padding:3px 9px;white-space:nowrap;}
.orb-chip--ok{background:rgba(21,128,61,.2);color:#4ade80;}
.orb-chip--mod{background:rgba(180,83,9,.24);color:#fbbf24;}
.orb-chip--draft{background:#2b2b2b;color:#a3a3a3;}
.orb-region{display:flex;align-items:center;gap:6px;background:#2b2b2b;border:1px solid #3f3f3f;border-radius:8px;padding:3px 6px;}
.orb-region select{background:transparent;border:none;color:#f5f5f5;font-size:11.5px;font-weight:600;cursor:pointer;outline:none;}
.orb-region select option{color:#171717;}
.orb-spacer{flex:1;}
.orb-btn{font-size:12.5px;font-weight:600;border-radius:7px;border:1px solid #4a4a4a;background:transparent;color:#f5f5f5;padding:7px 14px;cursor:pointer;white-space:nowrap;}
.orb-btn:hover{border-color:#8a8a8a;}
.orb-btn--primary{background:var(--ies-orange,#ff3a00);border-color:var(--ies-orange,#ff3a00);color:#fff;}
.orb-btn--primary:hover{background:#e63400;border-color:#e63400;}
.orb-btn[disabled]{opacity:.55;cursor:progress;}
.orb-spine{background:#fff;border-right:1px solid var(--gw-card-border,#e5e5e5);padding:16px 10px;display:flex;flex-direction:column;gap:2px;overflow-y:auto;}
.orb-label{font-size:10.5px;font-weight:700;letter-spacing:.1em;color:#737373;padding:0 10px 8px;}
.orb-page{display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:0 8px 8px 0;cursor:pointer;border:none;border-left:3px solid transparent;background:transparent;text-align:left;width:100%;color:#262626;}
.orb-page:hover{background:#f4f4f4;}
.orb-page--on{background:#fff1ec;border-left-color:var(--ies-orange,#ff3a00);}
.orb-num{width:25px;height:25px;border-radius:50%;display:grid;place-items:center;font-size:11px;font-weight:700;flex:none;border:2px solid #e5e5e5;color:#404040;}
.orb-num--done{border-color:#15803d;color:#15803d;}
.orb-page--on .orb-num{border-color:var(--ies-orange,#ff3a00);color:var(--ies-orange,#ff3a00);}
.orb-pmeta{display:flex;flex-direction:column;min-width:0;}
.orb-pname{font-size:13.5px;font-weight:600;}
.orb-page--on .orb-pname{font-weight:700;color:#171717;}
.orb-psub{font-size:10.5px;color:#737373;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:150px;}
.orb-spinefoot{margin-top:auto;padding:10px;font-size:10.5px;color:#737373;line-height:1.5;border-top:1px solid #eee;}
.orb-center{overflow-y:auto;padding:20px 28px 60px;min-width:0;}
.orb-head{margin-bottom:16px;}
.orb-head__t{font-family:var(--font-display,Montserrat,sans-serif);font-size:20px;font-weight:700;color:#171717;margin:0 0 3px;}
.orb-head__b{font-size:13px;color:#525252;margin:0;}
.orb-card{background:#fff;border:1px solid var(--gw-card-border,#e5e5e5);border-radius:12px;padding:16px 18px;margin-bottom:14px;}
.orb-card__t{font-size:13.5px;font-weight:700;margin:0 0 4px;color:#171717;display:flex;align-items:center;gap:8px;}
.orb-card__h{font-size:12px;color:#737373;margin:0 0 12px;line-height:1.5;}
.orb-grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;}
.orb-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;}
.orb-field{display:flex;flex-direction:column;gap:4px;min-width:140px;}
.orb-field label,.orb-flabel{font-size:11px;font-weight:600;color:#525252;}
.orb-in,.orb-sel{font-size:13px;padding:7px 9px;border:1px solid #d4d4d4;border-radius:7px;background:#fff;color:#171717;min-width:0;}
.orb-in:focus,.orb-sel:focus{outline:none;border-color:var(--ies-orange,#ff3a00);box-shadow:0 0 0 3px rgba(255,58,0,.12);}
.orb-in--num{width:120px;text-align:right;font-variant-numeric:tabular-nums;}
.orb-unit{font-size:11.5px;color:#737373;}
.orb-src{font-size:10.5px;color:#737373;margin-top:4px;line-height:1.45;}
.orb-seg{display:inline-flex;background:#f4f4f4;border:1px solid #e5e5e5;border-radius:9px;padding:3px;gap:2px;flex-wrap:wrap;}
.orb-seg button{font-size:12px;font-weight:600;padding:6px 12px;border-radius:7px;border:none;background:transparent;color:#525252;cursor:pointer;}
.orb-seg button.on{background:#fff;color:#171717;box-shadow:0 1px 3px rgba(0,0,0,.12);}
.orb-sbtn{font-size:12px;font-weight:600;border-radius:7px;border:1px solid #d4d4d4;background:#fff;color:#262626;padding:6px 12px;cursor:pointer;white-space:nowrap;}
.orb-sbtn:hover{border-color:#a3a3a3;}
.orb-sbtn--primary{background:#171717;border-color:#171717;color:#fff;}
.orb-sbtn--accent{background:var(--ies-orange,#ff3a00);border-color:var(--ies-orange,#ff3a00);color:#fff;}
.orb-sbtn--danger{color:#b91c1c;}
.orb-link{background:none;border:none;padding:0;color:#171717;text-decoration:underline;cursor:pointer;font-size:12px;font-weight:600;}
.orb-table{width:100%;border-collapse:collapse;font-size:12.5px;}
.orb-table th{text-align:left;font-size:10.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:#737373;padding:7px 8px;border-bottom:1px solid #e5e5e5;white-space:nowrap;}
.orb-table td{padding:7px 8px;border-bottom:1px solid #f0f0f0;vertical-align:middle;}
.orb-table td.n,.orb-table th.n{text-align:right;font-variant-numeric:tabular-nums;}
.orb-table tr.orb-x td{color:#a3a3a3;background:#fafafa;}
.orb-tag{display:inline-block;font-size:10px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;border-radius:99px;padding:2px 8px;background:#f4f4f4;color:#525252;}
.orb-tag--supply{background:#ecfdf5;color:#047857;}
.orb-tag--x{background:#fef2f2;color:#b91c1c;}
.orb-tag--good{background:#ecfdf5;color:#047857;}
.orb-tag--warn{background:#fffbeb;color:#b45309;}
.orb-dot{display:inline-block;width:11px;height:11px;border-radius:50%;vertical-align:-1px;margin-right:6px;border:1.5px solid #171717;}
.orb-map{height:340px;border-radius:10px;border:1px solid #e5e5e5;overflow:hidden;background:#eef2f3;}
.orb-map--big{height:520px;}
.orb-mapbar{display:flex;align-items:center;gap:14px;flex-wrap:wrap;font-size:11.5px;color:#525252;margin:8px 0 0;}
.orb-mapbar label{display:inline-flex;align-items:center;gap:5px;cursor:pointer;}
.orb-banner{border-radius:10px;padding:10px 14px;font-size:12.5px;margin-bottom:12px;line-height:1.5;}
.orb-banner--warn{background:#fffbeb;border:1px solid #fde68a;color:#92400e;}
.orb-banner--info{background:#f4f4f4;border:1px solid #e5e5e5;color:#404040;}
.orb-hero{display:flex;gap:28px;flex-wrap:wrap;align-items:flex-end;margin-bottom:6px;}
.orb-hero__k{font-size:10.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#737373;}
.orb-hero__v{font-family:var(--font-display,Montserrat,sans-serif);font-size:24px;font-weight:700;color:#171717;font-variant-numeric:tabular-nums;}
.orb-hero__s{font-size:11px;color:#737373;}
.orb-why{font-size:12.5px;color:#404040;margin:4px 0 14px;}
.orb-chart{width:100%;height:auto;display:block;}
.orb-chart text{font-family:inherit;}
.orb-rail{background:#fff;border-left:1px solid #e5e5e5;display:flex;flex-direction:column;overflow-y:auto;padding:16px;}
.orb-rail h2{font-family:var(--font-display,Montserrat,sans-serif);font-size:14.5px;font-weight:700;margin:0 0 10px;display:flex;align-items:center;gap:8px;}
.orb-live{margin-left:auto;font-size:9.5px;font-weight:700;letter-spacing:.06em;color:#15803d;display:flex;align-items:center;gap:4px;}
.orb-live::before{content:"";width:6px;height:6px;border-radius:50%;background:#15803d;}
.orb-live--busy{color:#b45309;}
.orb-live--busy::before{background:#b45309;animation:orbpulse 1s infinite;}
.orb-live--stale{color:#737373;}
.orb-live--stale::before{background:#a3a3a3;}
@keyframes orbpulse{50%{opacity:.3}}
.orb-rrow{display:flex;justify-content:space-between;gap:8px;font-size:12px;padding:5px 2px;color:#525252;border-bottom:1px solid #f4f4f4;}
.orb-rrow b{color:#171717;font-variant-numeric:tabular-nums;font-weight:600;text-align:right;}
.orb-total{margin:10px 0;padding:11px 12px;border-radius:10px;background:#171717;color:#d4d4d4;}
.orb-total .orb-rrow{border-bottom:none;color:#d4d4d4;}
.orb-total .orb-rrow b{color:#fff;}
.orb-total .orb-big b{font-family:var(--font-display,Montserrat,sans-serif);font-size:17px;}
.orb-railnote{font-size:11px;color:#737373;line-height:1.5;margin-top:8px;}
.orb-empty{padding:28px;text-align:center;color:#737373;font-size:13px;}
.orb-wiz{border:1px solid #fde68a;background:#fffbeb;border-radius:10px;padding:12px 14px;margin-top:12px;}
.orb-wiz table{border-collapse:collapse;font-size:11.5px;width:100%;}
.orb-wiz th,.orb-wiz td{border:1px solid #fde68a;padding:4px 6px;text-align:left;white-space:nowrap;max-width:200px;overflow:hidden;text-overflow:ellipsis;background:#fff;}
.orb-wiz th{background:#fef3c7;}
.orb-list{display:flex;flex-direction:column;gap:6px;margin-top:8px;}
.orb-litem{display:flex;align-items:center;gap:8px;font-size:12.5px;padding:6px 8px;border:1px solid #eee;border-radius:8px;}
.orb-litem span.l{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
details.orb-adv>summary{cursor:pointer;font-size:12.5px;font-weight:700;color:#404040;list-style:none;}
details.orb-adv>summary::before{content:"▸ ";color:#a3a3a3;}
details.orb-adv[open]>summary::before{content:"▾ ";}
.orb-site-marker{width:30px;height:30px;border-radius:50%;border:2.5px solid #fff;box-shadow:0 0 0 1.5px #171717,0 2px 6px rgba(0,0,0,.35);display:grid;place-items:center;color:#fff;font-weight:800;font-size:12px;}
.orb-site-marker--cur{border-radius:5px;background:#fff !important;color:#171717;box-shadow:0 0 0 2px #171717;}
.leaflet-tooltip.orb-tip{font-size:11px;padding:3px 7px;border-radius:6px;border:1px solid #171717;}
@media (max-width:1180px){.orb-app{--orb-spine:64px;--orb-rail:250px;}.orb-pmeta{display:none;}.orb-label{display:none;}.orb-spinefoot{display:none;}}
</style>`;
}
