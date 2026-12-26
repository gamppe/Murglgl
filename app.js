{
  const D = window.DATA, C = window.CALC, $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const TIERS = [1, 4, 7, 10, 13, 16, 20], PAGE = 100, NEVER = '파괴 불가', ALWAYS = '항상 파괴 가능';
  const byName = new Map(D.attackers.map(a => [a.name, a]));
  const canHit = D.attackers.filter(a => a.dmg || a.dot);
  const num = (id, lo, hi, def) => { const v = parseFloat($(id).value); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def; };
  const signed = v => v > 0 ? '+' + v : String(v).replace('-', '−');
  const pct = v => v == null ? '' : (v * 100).toFixed(1) + '%';
  const sec = v => v.toFixed(2).replace('-', '−');

  const settings = () => ({
    hp: num('set-hp', 1, 1e6, 225), hpGrow: num('set-grow', 0, 100, 5.5) / 100, fuse: num('set-fuse', 0.25, 2.75, 2.75),
    delay: num('set-delay', 0, 2.75, 0), armor: num('set-armor', 0, 100, 50), base: 1, diff: +$('set-diff').value
  });
  const murkyChoice = () => ({ t4: $('m-t4').value, sticky10: $('m-sticky').value === '1', dream: num('m-dream', 0, 25, 25) / 100, t16: $('m-t16').value, t20: $('m-t20').value });
  const match = (find, ...texts) => { const q = $(find).value.trim().toLowerCase(); return !q || q.split(/\s+/).every(w => texts.join(' ').toLowerCase().includes(w)); };

  // ── 표: 정렬, 100행씩 표시
  const state = {};
  function table(id, cols, rows) {
    const st = state[id] ??= { sort: null, dir: 1, shown: PAGE };
    Object.assign(st, { cols, rows });
    draw(id);
  }
  function draw(id) {
    const st = state[id], { cols } = st; let rows = st.rows;
    const col = cols.find(c => c.key === st.sort);
    if (col) {
      const blank = v => v == null || v === '' || v === '-';
      rows = rows.map((r, i) => [col.value(r), i, r]).sort(([a, i], [b, j]) => {
        if (blank(a) || blank(b)) return blank(a) - blank(b) || i - j;
        const c = typeof a === 'number' && typeof b === 'number' ? a - b : typeof a === 'number' ? -1 : typeof b === 'number' ? 1 : String(a).localeCompare(String(b), 'ko');
        return c * st.dir || i - j;
      }).map(x => x[2]);
    }
    const head = cols.map(c => `<th scope="col" class="${c.type || ''}" aria-sort="${c.key === st.sort ? (st.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" class="sort" data-key="${esc(c.key)}">${esc(c.label)}</button></th>`).join('');
    const body = rows.slice(0, st.shown).map(r => '<tr>' + cols.map((c, i) => {
      const text = esc(c.text ? c.text(r) : c.value(r)), cls = [c.type || '', c.cls ? c.cls(r) : ''].join(' ').trim();
      return i ? `<td class="${cls}">${text}</td>` : `<th scope="row" class="${cls}">${text}</th>`;
    }).join('') + '</tr>').join('');
    const left = rows.length - st.shown, box = $(id);
    box.innerHTML = `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>` + (rows.length ? '' : '<p class="empty">조건에 맞는 행이 없습니다. 찾기나 필터를 바꿔 보세요.</p>') + (left > 0 ? `<button type="button" class="button show-more">${Math.min(PAGE, left)}행 더 보기 (남은 ${left}행)</button>` : '');
  }
  document.addEventListener('click', e => {
    const box = e.target.closest('.table-wrap'); if (!box || !state[box.id]) return;
    const st = state[box.id], s = e.target.closest('.sort');
    if (s) {
      if (st.sort !== s.dataset.key) { st.sort = s.dataset.key; st.dir = 1; } else if (st.dir > 0) st.dir = -1; else { st.sort = null; st.dir = 1; }
      const x = box.scrollLeft; draw(box.id); box.scrollLeft = x; box.querySelector(`.sort[data-key="${CSS.escape(s.dataset.key)}"]`)?.focus();
    } else if (e.target.closest('.show-more')) { st.shown += PAGE; draw(box.id); }
  });
  const text = (key, label, type = '') => ({ key, label, type, value: r => r[key] });

  // ── 평타 계열 칸 색: more 늘어남 / fail 불가 / never 전 레벨 불가 / empty 특성 레벨 전
  const cellClass = (r, x, ref) => !x ? 'is-empty' : r.never ? 'is-never' : !x.ok ? 'is-fail' : ref != null && x.hits !== ref ? 'is-more' : '';
  const cellText = (x, show) => !x ? '' : x.left == null ? '불가' : show === 'left' ? sec(x.left) : x.hits;
  const levelCols = (labels, show) => labels.map((l, i) => ({ key: 'c' + i, label: l, type: 'cell', value: r => r.cells[i] ? (r.cells[i].left == null ? '불가' : r.cells[i][show]) : null, text: r => cellText(r.cells[i], show), cls: r => cellClass(r, r.cells[i], r.ref) }));
  function verdict(cells, levels) {
    const v = cells.map((c, i) => [c, levels[i]]).filter(x => x[0]);
    if (!v.length) return '레벨 부족';
    const bad = v.find(x => !x[0].ok);
    return !bad ? ALWAYS : v.some(x => x[0].ok) ? bad[1] + '레벨부터 불가' : NEVER;
  }
  const verdictCol = { key: 'verdict', label: '판정', type: 'verdict', value: r => r.verdict, cls: r => r.verdict === ALWAYS ? 'is-always' : r.verdict === NEVER || r.verdict === '레벨 부족' ? 'is-never' : 'is-fail' };
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

  const views = {
    quick() {
      const S = settings(), a = byName.get($('quick-who').value.trim()), level = Math.round(num('quick-level', 1, 20, 20));
      const st = $('quick-status');
      if (!a) { st.textContent = '목록에 있는 공격자 이름을 고르세요.'; $('quick-table').innerHTML = ''; return; }
      st.textContent = `머키 ${level}레벨, 상대 ${C.foeLevel(level, S)}레벨, 복어 체력 ${Math.round(C.pufferHp(level, S))}` + (a.count ? ` · ${a.effect}` : '') + (a.note ? ` · ${a.note}` : '');
      const rows = [];
      if (a.dmg || a.dot) rows.push({ how: '평타만', order: '-', cond: '', n: C.autoAttack(a, level, false, S), t: level >= 4 ? C.autoAttack(a, level, true, S) : undefined });
      for (const c of D.combos) if (c.n === a.name) rows.push({ how: c.c.split('').join('+') + ' + 평타', order: c.o.join(' → '), cond: c.cond ? '△' : '', n: C.skillAttack(c, a, level, false, S), t: level >= 4 ? C.skillAttack(c, a, level, true, S) : undefined });
      const f = (k, w) => ({ key: k + w, type: 'cell', value: r => r[k]?.ok ? r[k][w] : null, text: r => r[k] === undefined ? '4레벨부터' : r[k] === null ? '특성 레벨 전' : !r[k].ok ? '불가' : w === 'left' ? sec(r[k].left) : r[k].hits, cls: r => r[k] && !r[k].ok ? 'is-fail' : '' });
      table('quick-table', [text('how', '공격 방법'), text('order', '시전 순서'), { ...f('n', 'hits'), label: '일반 복어: 평타 수' }, { ...f('n', 'left'), label: '일반 복어: 남은 시간(초)' }, { ...f('t', 'hits'), label: '질긴 복어: 평타 수' }, { ...f('t', 'left'), label: '질긴 복어: 남은 시간(초)' }, text('cond', '조건부')], rows);
    },
    attack() {
      const S = settings(), tough = $('attack-tough').value === '1', show = $('attack-show').value, lv = range(tough ? 4 : 1, 20), res = $('attack-result').value;
      const rows = canHit.filter(a => (!$('attack-cond').value || a.cond === $('attack-cond').value) && (!$('attack-role').value || a.cls === $('attack-role').value) && match('attack-find', a.name, a.effect)).map(a => {
        const cells = lv.map(l => C.autoAttack(a, l, tough, S)), v = verdict(cells, lv);
        return { ...a, cells, verdict: v, never: v === NEVER, ref: cells.find(Boolean)?.hits };
      }).filter(r => !res || (res === 'always' ? r.verdict === ALWAYS : res === 'never' ? r.never : r.verdict.endsWith('부터 불가')));
      $('attack-status').textContent = `${rows.length}행. 상대가 머키와 ${S.diff ? Math.abs(S.diff) + '레벨 ' + (S.diff > 0 ? '높음' : '낮음') : '같은 레벨'}`;
      table('attack-table', [text('name', '공격자', 'name'), text('cond', '조건', 'tag'), text('effect', '적용 효과', 'effect'), verdictCol, ...levelCols(lv.map(String), show)], rows);
    },
    levels() {
      const S = settings(), level = Math.round(num('levels-level', 1, 20, 10)), tough = $('levels-tough').value === '1' && level >= 4, show = $('levels-show').value, ds = range(-3, 3);
      const rows = canHit.filter(a => (!$('levels-cond').value || a.cond === $('levels-cond').value) && match('levels-find', a.name, a.effect)).map(a => {
        const cells = ds.map(d => C.autoAttack(a, level, tough, S, d)), any = cells.some(Boolean), i = cells.findIndex(c => c?.ok);
        return { ...a, cells, ref: cells[3]?.hits, never: any && i < 0, need: !any ? '레벨 부족' : i < 0 ? '불가' : ds[i] };
      });
      $('levels-status').textContent = `${rows.length}행. 머키 ${level}레벨, 상대 ${Math.max(1, level - 3)}~${level + 3}레벨` + ($('levels-tough').value === '1' && level < 4 ? '. 질긴 복어는 4레벨부터라 일반 복어로 계산했습니다' : '');
      table('levels-table', [text('name', '공격자', 'name'), text('cond', '조건', 'tag'), text('effect', '적용 효과', 'effect'), { key: 'need', label: '부술 수 있는 최소 레벨 차이', type: 'verdict', value: r => r.need, text: r => typeof r.need === 'number' ? signed(r.need) : r.need, cls: r => typeof r.need === 'number' ? '' : 'is-never' }, ...levelCols(ds.map(d => d ? signed(d) : '같은 레벨'), show)], rows);
    },
    skills() {
      const S = settings(), tough = $('skills-tough').value === '1', show = $('skills-show').value, lv = range(tough ? 4 : 1, 20), k = $('skills-count').value;
      const rows = D.combos.filter(c => (!k || c.c.length === +k) && match('skills-find', c.n)).map(c => {
        const a = byName.get(c.n), cells = lv.map(l => C.skillAttack(c, a, l, tough, S)), v = verdict(cells, lv);
        return { name: c.n, combo: c.c.split('').join('+'), order: c.o.join(' → '), cond: c.cond ? '△' : '', cells, verdict: v, never: v === NEVER, ref: cells[0].hits };
      });
      $('skills-status').textContent = `${rows.length}행`;
      table('skills-table', [text('name', '공격자', 'name'), text('combo', '조합'), text('order', '시전 순서'), text('cond', '조건부'), verdictCol, ...levelCols(lv.map(String), show)], rows);
      table('skills-none', [text('name', '공격자', 'name'), text('why', '이유', 'effect')], D.noSkill.map(([name, why]) => ({ name, why })));
    },
    burst() {
      const S = settings(), M = murkyChoice(), level = Math.round(num('burst-level', 1, 30, 20)), low = num('m-low', 0, 100, 20) / 100;
      const rows = D.heroes.filter(h => match('burst-find', h.name, h.role)).map(h => { const b = C.burst(h, level, M, S, num('m-slimes', 0, 50, 0), num('m-attacks', 0, 50, 0)); return { ...h, ...b, result: b.pct[5] >= 1 ? '처치' : 1 - b.pct[5] <= low + 1e-7 ? '빈사' : '생존' }; });
      const d = C.murky(level, M, S);
      $('burst-status').textContent = `머키 ${level}레벨, 상대 ${C.foeLevel(level, S)}레벨 · 복어 ${Math.round(d.pufferSlimed)}, 점액 ${Math.round(d.slime)}, 재적중 점액 ${Math.round(d.slimeAgain)}, 문어발 ${Math.round(d.octo)}, 평타 ${Math.round(d.attack)}`;
      const names = ['복어', '복어 + 점액', '복어 + 점액 2번', '복어 + 점액 3번', '복어 + 점액 3번 + 문어발', '내 조합'];
      table('burst-table', [text('name', '영웅', 'name'), text('role', '역할'), { ...text('hp', '체력', 'number'), text: r => Math.round(r.hp + 0).toLocaleString() + (r.shield ? ` + 보호막 ${Math.round(r.shield)}` : '') }, ...names.map((n, i) => ({ key: 'p' + i, label: n, type: 'cell', value: r => r.pct[i], text: r => pct(r.pct[i]), cls: r => burstClass(r.pct[i], low) })), { key: 'result', label: '내 조합 판정', type: 'verdict', value: r => r.result, cls: r => ({ 처치: 'is-kill', 빈사: 'is-low' })[r.result] || '' }, { ...text('left', '내 조합 뒤 남은 체력', 'number'), text: r => Math.round(r.left).toLocaleString() }, text('finish', '문어발까지 쓴 뒤 필요한 평타', 'number'), text('note', '비고', 'effect')], rows);
    },
    defense() {
      const S = settings(), M = murkyChoice(), low = num('m-low', 0, 100, 20) / 100, heroes = new Map(D.heroes.map(h => [h.name, h])), tier = $('defense-tier').value;
      const rows = D.defenses.filter(z => (!tier || z.level === +tier) && match('defense-find', z.hero, z.name)).map(z => {
        const h = heroes.get(z.hero), now = C.withTrait(z, h, z.level, M, S), none = C.withoutTrait(h, z.level, M, S);
        const parts = [z.armor && `방어력 ${z.armor}` + (z.hits ? ` (${z.hits}타)` : ''), z.hpPct && `체력 +${+(z.hpPct * 100).toFixed(1)}%`, z.hp && `체력 +${z.hp}`, z.shield && `보호막 ${z.shield}`, z.shieldPct && `보호막 체력의 ${+(z.shieldPct * 100).toFixed(1)}%`, z.immune && '완전 회피'].filter(Boolean).join(', ');
        return { ...z, parts, now, none, cut: now == null ? null : none - now, tiers: TIERS.map(l => C.withTrait(z, h, l, M, S)) };
      });
      $('defense-status').textContent = `${rows.length}행`;
      const p = (key, label) => ({ key, label, type: 'cell', value: r => r[key], text: r => pct(r[key]), cls: r => key === 'cut' ? '' : burstClass(r[key], low) });
      table('defense-table', [text('hero', '영웅', 'name'), text('level', '특성 레벨', 'number'), text('name', '특성', 'trait'), text('when', '발동', 'tag'), text('parts', '효과', 'effect'), p('none', '특성 레벨: 없음'), p('now', '특성 레벨: 적용'), p('cut', '줄어든 폭'), ...TIERS.map((l, i) => ({ key: 't' + l, label: `${l}레벨`, type: 'cell', value: r => r.tiers[i], text: r => pct(r.tiers[i]), cls: r => burstClass(r.tiers[i], low) })), text('note', '비고', 'effect')], rows);
    },
    summary() {
      const S = settings(), M = murkyChoice(), low = num('m-low', 0, 100, 20) / 100, imm = $('summary-immune').value === '1';
      const rows = D.heroes.filter(h => match('summary-find', h.name, h.role)).map(h => {
        const zs = D.defenses.filter(z => z.hero === h.name && (imm || !z.immune)), none = TIERS.map(l => C.withoutTrait(h, l, M, S)); let pick = null;
        const best = TIERS.map((l, i) => { let m = none[i]; pick = null; for (const z of zs) { const v = C.withTrait(z, h, l, M, S); if (v != null && v < m - 1e-9) { m = v; pick = z; } } return m; });
        return { ...h, none, best, pick: pick ? `${pick.level}레벨 ${pick.name}` : '-' };
      });
      $('summary-status').textContent = `${rows.length}명. 머키 특성은 결정력 화면의 선택을 따릅니다`;
      const cs = (k, t) => TIERS.map((l, i) => ({ key: k + l, label: `${l}레벨 ${t}`, type: 'cell', value: r => r[k][i], text: r => pct(r[k][i]), cls: r => burstClass(r[k][i], low) }));
      table('summary-table', [text('name', '영웅', 'name'), text('role', '역할'), ...cs('none', '없음'), ...cs('best', '최선'), text('pick', '20레벨에서 가장 많이 막는 특성', 'effect')], rows);
    },
    traits() {
      const rows = D.traits.filter(t => (!$('traits-cond').value || t.cond === $('traits-cond').value) && match('traits-find', t.hero, t.name, t.effect));
      $('traits-status').textContent = `${rows.length}개`;
      table('traits-table', [text('hero', '영웅', 'name'), text('level', '레벨', 'number'), text('name', '특성', 'trait'), text('cond', '조건', 'tag'), text('effect', '효과', 'effect'), text('note', '비고', 'effect')], rows);
      const why = [text('hero', '영웅', 'name'), text('level', '레벨', 'number'), text('name', '특성', 'trait'), text('why', '이유', 'effect')];
      table('held-table', why, D.held); table('excluded-table', why, D.excluded);
    },
    notes() { $('data-version').textContent = D.version; $('data-date').textContent = D.dataDate; }
  };
  const burstClass = (v, low) => v == null ? 'is-empty' : v >= 1 ? 'is-kill' : 1 - v <= low + 1e-7 ? 'is-low' : '';

  // ── 화면 전환, 입력 기억
  const opt = (id, first, list) => $(id).innerHTML = `<option value="">${first}</option>` + list.map(v => `<option>${esc(v)}</option>`).join('');
  const conds = ['특성 없음', '상시', '퀘스트 완료', '조건부'];
  opt('attack-cond', '전체', conds); opt('levels-cond', '전체', conds); opt('traits-cond', '전체', conds.slice(1));
  opt('attack-role', '전체', [...new Set(D.attackers.map(a => a.cls))]);
  $('who-list').innerHTML = D.attackers.map(a => `<option value="${esc(a.name)}">`).join('');
  const legend = (sel, items) => document.querySelectorAll(sel).forEach(el => el.innerHTML = items.map(([c, t]) => `<span class="legend-item"><i class="swatch ${c}"></i>${t}</span>`).join(''));
  legend('.legend-attack', [['is-more', '첫 레벨보다 평타가 더 필요함'], ['is-fail', '이 레벨부터 폭발 전에 못 부숨'], ['is-never', '모든 레벨에서 못 부숨'], ['is-empty', '아직 특성을 고를 수 없음']]);
  legend('.legend-levels', [['is-more', '같은 레벨일 때와 평타 수가 다름'], ['is-fail', '폭발 전에 못 부숨'], ['is-never', '어떤 차이에서도 못 부숨'], ['is-empty', '아직 특성을 고를 수 없음']]);
  legend('.legend-burst', [['is-kill', '처치'], ['is-low', '빈사 (남은 체력이 기준 이하)']]);
  const inputs = [...document.querySelectorAll('input[id],select[id]')], KEY = 'murglgl';
  const initial = Object.fromEntries(inputs.map(i => [i.id, i.value]));
  try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const i of inputs) if (i.id in s) { i.value = s[i.id]; if (i.tagName === 'SELECT' && i.selectedIndex < 0) i.value = initial[i.id]; } } catch { }
  const current = () => views[location.hash.slice(1)] ? location.hash.slice(1) : 'quick';
  function show() {
    const id = current();
    document.querySelectorAll('.panel').forEach(p => p.hidden = p.id !== id);
    document.querySelectorAll('.tabs a').forEach(a => a.hash === '#' + id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    views[id]();
  }
  let timer;
  document.addEventListener('input', e => {
    if (!e.target.id) return;
    for (const k in state) state[k].shown = PAGE;
    clearTimeout(timer); timer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(inputs.map(i => [i.id, i.value])))); } catch { } show(); }, 120);
  });
  $('settings').addEventListener('submit', e => e.preventDefault());
  $('set-reset').addEventListener('click', () => { for (const i of inputs) if (i.id.startsWith('set-')) i.value = initial[i.id]; $('set-hp').dispatchEvent(new Event('input', { bubbles: true })); });
  addEventListener('hashchange', () => { show(); top(); document.querySelector('.tabs [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); });
  history.scrollRestoration = 'manual';
  const top = () => { scrollTo(0, 0); requestAnimationFrame(() => scrollTo(0, 0)); };
  show(); top();
  addEventListener('load', top);
}
