// 계산 전용. 화면과 무관하며 엑셀 표와 같은 식을 씁니다.
(function (root) {
  const E = 1e-6;
  const DEFAULTS = { hp: 225, hpGrow: 0.055, fuse: 2.75, delay: 0, armor: 50, base: 1, diff: 0 };
  const foeLevel = (level, S, diff = S.diff) => Math.max(1, level + diff);
  const pufferHp = (level, S) => S.hp * Math.pow(1 + S.hpGrow, level - S.base);
  const first = (n, k) => Math.min(n, k);

  // 평타만으로 부술 때. 특성을 아직 고를 수 없는 레벨이면 null
  function autoAttack(a, level, tough, S, diff) {
    const foe = foeLevel(level, S, diff);
    if (foe < a.from) return null;
    const hp = pufferHp(level, S), arm = tough ? 1 - S.armor / 100 : 1;
    const g = Math.pow(1 + a.grow, foe - S.base);
    const period = a.period / (1 + a.as), point = a.point / (1 + a.as);
    const phys = (a.dmg * g + a.flat) * (a.kind === '기술' ? arm : 1);
    const total = n => {
      const nth = a.nth ? Math.floor(n / a.nth) : 0;
      let d = phys * (n * (1 + a.pct) + nth * a.nthPct + first(n, a.firstN) * a.firstPct);
      d += arm * g * (n * a.magic + first(n, a.magicFirstN) * a.magicFirst + nth * a.magicNth);
      if (a.dot || a.dotPct) {
        const ticks = t => Math.floor(t * period / a.dotEvery + E);
        let k = 0;
        for (let s = 0; s < a.dotStacks; s++) if (n > s) k += ticks(n - 1) - ticks(s);
        d += arm * (a.dot * g + a.dotPct * hp) * k;
      }
      return d;
    };
    let n = 1;
    while (n < 61 && total(n) < hp - E) n++;
    let time;
    if (a.fastN) {
      const fast = 1 + a.as + a.fastAs;
      time = a.point / fast + Math.min(n - 1, a.fastN - 1) * a.period / fast + Math.max(0, n - a.fastN) * period;
    } else time = point + (n - 1) * period;
    if (a.mag) time += Math.floor((n - 1) / a.mag) * a.reload;
    const left = Math.round((S.fuse - S.delay - time) * 1e4) / 1e4;
    return { hits: n, left, ok: left > 0 };
  }

  // 기술을 먼저 쓰고 평타를 이어 칠 때 (0.0625초 단위)
  function skillAttack(c, a, level, tough, S, diff) {
    const foe = foeLevel(level, S, diff), hp = pufferHp(level, S);
    const arm = tough ? 1 - S.armor / 100 : 1, pow = r => Math.pow(1 + r, foe - S.base), g = pow(a.grow);
    for (let i = 0; i < 44; i++) {
      const t = i * 0.0625, x = t - c.off - a.point;
      let n = 0;
      if ((a.dmg || a.dot) && x >= -E) {
        if (a.mag) {
          const cyc = a.mag * a.period + a.reload, m = Math.floor((x + E) / cyc);
          n = m * a.mag + Math.min(a.mag, Math.floor((x + E - m * cyc) / a.period) + 1);
        } else n = Math.floor((x + E) / a.period) + 1;
      }
      let d = n * a.dmg * g;
      if (c.dot && (a.dot || a.dotPct) && x >= 0) d += arm * (a.dot * g + a.dotPct * hp) * Math.floor((x + E) / a.dotEvery);
      for (const [at, dmg, r, basic] of c.ev) if (at <= t + E) d += dmg * (basic ? g : pow(r) * arm);
      if (d >= hp - E) {
        const left = S.fuse - S.delay - t;
        return left > E ? { hits: n, left, ok: true } : { hits: null, left: null, ok: false };
      }
    }
    return { hits: null, left: null, ok: false };
  }

  // 머키 피해. M: {t4, sticky10, dream, t16, t20}
  function murky(level, M, S) {
    const g = Math.pow(1.04, level - S.base), has = (k, v, l) => M[k] === v && level >= l;
    const dream = has('t4', '꿈은 이루어진다', 4) ? 1 + M.dream : 1;
    const puffer = 330 * g * dream;
    return {
      puffer,
      pufferSlimed: puffer * (has('t4', '질긴 복어', 4) ? 1.5 : 1),
      slime: 86 * g * dream,
      slimeAgain: (210 * g + (has('t4', '찐득한 점액', 4) && M.sticky10 ? 125 : 0)) * dream,
      octo: (level < 10 ? 0 : has('t20', '문어 친구 상어', 20) ? 137 * g * 3 : 3) * dream,
      attack: 60 * g,
      rage: has('t16', '복어의 분노', 16) ? 0.16 : 0
    };
  }
  const heroHp = (h, level, S) => {
    const foe = foeLevel(level, S);
    return { hp: h.hp * Math.pow(1 + h.grow, foe - S.base), shield: h.shield * Math.pow(1.04, foe - S.base) };
  };
  function combos(level, M, S, slimes = 0, attacks = 0) {
    const d = murky(level, M, S), two = d.pufferSlimed + d.slime;
    const c = [d.puffer, two, two + d.slimeAgain, two + 2 * d.slimeAgain, two + 2 * d.slimeAgain + d.octo];
    c.push(c[4] + slimes * d.slimeAgain + attacks * d.attack);
    return { d, totals: c };
  }
  function burst(h, level, M, S, slimes, attacks) {
    const { d, totals } = combos(level, M, S, slimes, attacks), { hp, shield } = heroHp(h, level, S);
    const pct = totals.map(t => (t + d.rage * hp) / (hp + shield));
    return { hp, shield, pct, left: Math.max(0, (hp + shield) * (1 - pct[5])), finish: Math.max(0, Math.ceil((hp + shield) * (1 - pct[4]) / d.attack - E)) };
  }
  // 방어 특성이 없을 때와 하나 적용했을 때의 전체 조합 비율 (기본 보호막은 피해에서 뺌)
  function withoutTrait(h, level, M, S) {
    const { d, totals } = combos(level, M, S), { hp, shield } = heroHp(h, level, S);
    return Math.max(0, totals[4] + d.rage * hp - shield) / hp;
  }
  function withTrait(z, h, level, M, S) {
    const foe = foeLevel(level, S);
    if (foe < z.level) return null;
    if (z.immune) return 0;
    const { d, totals } = combos(level, M, S), b = heroHp(h, level, S), hp = b.hp * (1 + z.hpPct) + z.hp;
    const all = totals[4] + d.rage * hp;
    const covered = z.hits ? d.pufferSlimed + (z.hits - 1) * d.slimeAgain : all;
    const dmg = all - z.armor / 100 * covered;
    return Math.max(0, dmg - z.shield * Math.pow(1 + z.shieldGrow, foe - S.base) - z.shieldPct * hp - b.shield) / hp;
  }
  root.CALC = { DEFAULTS, foeLevel, pufferHp, autoAttack, skillAttack, murky, combos, burst, withoutTrait, withTrait };
})(typeof window === 'undefined' ? globalThis : window);
