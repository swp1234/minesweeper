// Minesweeper rules without the page: neighbours, what the open numbers prove, and boards that need no guessing.
(function (root) {
  "use strict";

  function neighbours(rows, cols) {
    return Array.from({ length: rows * cols }, (_, cell) => {
      const list = [], row = Math.floor(cell / cols), col = cell % cols;
      for (let r = row - 1; r <= row + 1; r++) for (let c = col - 1; c <= col + 1; c++) {
        if ((r !== row || c !== col) && r >= 0 && r < rows && c >= 0 && c < cols) list.push(r * cols + c);
      }
      return list;
    });
  }

  const numbers = (near, mine) => near.map((list, cell) => (mine[cell] ? -1 : list.reduce((sum, other) => sum + (mine[other] ? 1 : 0), 0)));

  // Opens a cell and, around empty cells, everything connected to it. Returns [cell, distance] in opening order.
  function flood(near, value, open, start, blocked) {
    if (open[start]) return [];
    const queue = [[start, 0]];
    open[start] = true;
    for (let i = 0; i < queue.length; i++) {
      const [cell, distance] = queue[i];
      if (value[cell] !== 0) continue;
      for (const other of near[cell]) {
        if (!open[other] && !(blocked && blocked[other])) { open[other] = true; queue.push([other, distance + 1]); }
      }
    }
    return queue;
  }

  // Everything that follows from the open numbers. Each entry maps a closed cell to the numbers that prove it.
  // With "first", stops as soon as one safe cell is known.
  function prove(near, value, open, first) {
    const safe = new Map(), mines = new Map();
    let changed = true;
    while (changed && !(first && safe.size)) {
      changed = false;
      const groups = [];
      for (let cell = 0; cell < near.length; cell++) {
        if (!open[cell] || value[cell] <= 0) continue;
        let left = value[cell];
        const closed = [];
        for (const other of near[cell]) {
          if (open[other] || safe.has(other)) continue;
          if (mines.has(other)) left--; else closed.push(other);
        }
        if (!closed.length) continue;
        if (left === 0) { closed.forEach(other => safe.set(other, [cell])); changed = true; }
        else if (left === closed.length) { closed.forEach(other => mines.set(other, [cell])); changed = true; }
        else groups.push({ cell, closed, left });
      }
      if (changed) continue;
      const byCell = new Map();
      for (const group of groups) for (const other of group.closed) {
        if (!byCell.has(other)) byCell.set(other, []);
        byCell.get(other).push(group);
      }
      for (const a of groups) {
        const seen = new Set([a]);
        for (const other of a.closed) for (const b of byCell.get(other)) {
          if (seen.has(b)) continue;
          seen.add(b);
          // Mines that must sit in the part of b outside a: b.left minus what the shared part can hold.
          const outside = b.closed.filter(x => !a.closed.includes(x));
          if (!outside.length) continue;
          const shared = b.closed.length - outside.length, inner = a.closed.length - shared;
          const most = b.left - Math.max(0, a.left - inner), least = b.left - Math.min(shared, a.left);
          if (most === 0) { outside.forEach(x => safe.has(x) || mines.has(x) || (safe.set(x, [a.cell, b.cell]), changed = true)); }
          else if (least === outside.length) { outside.forEach(x => safe.has(x) || mines.has(x) || (mines.set(x, [a.cell, b.cell]), changed = true)); }
        }
        if (changed) break;
      }
    }
    return { safe, mines };
  }

  function solvable(near, value, start, count) {
    const open = Array(near.length).fill(false);
    let left = near.length - count - flood(near, value, open, start).length;
    while (left > 0) {
      const { safe } = prove(near, value, open);
      if (!safe.size) return false;
      for (const cell of safe.keys()) left -= flood(near, value, open, cell).length;
    }
    return true;
  }

  // The first cell and its neighbours are always free. "fair" asks for a board that can be solved without guessing;
  // "limit" (ms) gives up on that and takes the last board.
  function deal(rows, cols, count, start, fair, limit, random = Math.random) {
    const near = neighbours(rows, cols), free = new Set([start, ...near[start]]);
    const places = near.map((_, cell) => cell).filter(cell => !free.has(cell));
    const until = Date.now() + limit;
    for (let tries = 1; ; tries++) {
      const mine = Array(near.length).fill(false);
      for (let i = 0; i < count; i++) {
        const j = i + Math.floor(random() * (places.length - i));
        [places[i], places[j]] = [places[j], places[i]];
        mine[places[i]] = true;
      }
      const value = numbers(near, mine);
      const ok = !fair || solvable(near, value, start, count);
      if (ok || Date.now() > until) return { mine, value, fair: fair && ok, tries };
    }
  }

  root.Mines = { neighbours, numbers, flood, prove, solvable, deal };
})(typeof window === "undefined" ? globalThis : window);
