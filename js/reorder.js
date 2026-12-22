// 拖曳「把手」調整順序，滑鼠和手指都能用；也可以在把手上按上下鍵。

function findScroller(node) {
  for (let p = node.parentElement; p; p = p.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight) return p;
  }
  return document.scrollingElement;
}

export function enableReorder(list, onMove) {
  let drag = null;

  function update() {
    const { rows, boxes, from, scroller } = drag;
    const moved = drag.y - drag.startY + scroller.scrollTop - drag.startScroll;
    const last = boxes.at(-1);
    const me = boxes[from];
    const dy = Math.max(boxes[0].top - me.top, Math.min(moved, last.top + last.height - me.top - me.height));
    const center = me.top + me.height / 2 + dy;
    // 往上拖過別列的中線就排到它前面，往下同理
    drag.to = boxes.filter((b, i) => i !== from && b.top + b.height / 2 < center + (i > from ? me.height / 2 : -me.height / 2)).length;
    rows.forEach((row, i) => {
      let shift = 0;
      if (i === from) shift = dy;
      else if (i > from && i <= drag.to) shift = -me.height;
      else if (i < from && i >= drag.to) shift = me.height;
      row.style.transform = shift ? `translateY(${shift}px)` : '';
    });
  }

  // 拖到清單邊緣時自動捲動
  function autoScroll() {
    if (!drag) return;
    const { scroller } = drag;
    const page = scroller === document.scrollingElement;
    const box = page ? { top: 0, bottom: window.innerHeight } : scroller.getBoundingClientRect();
    const step = drag.y < box.top + 40 ? -8 : drag.y > box.bottom - 40 ? 8 : 0;
    if (step) {
      scroller.scrollTop += step;
      update();
    }
    drag.frame = requestAnimationFrame(autoScroll);
  }

  function finish(commit) {
    if (!drag) return;
    const { rows, from, to, frame } = drag;
    cancelAnimationFrame(frame);
    rows.forEach((row) => { row.style.transform = ''; });
    rows[from].classList.remove('dragging');
    list.classList.remove('reordering');
    drag = null;
    if (commit && to !== from) onMove(rows[from].dataset.key, to);
  }

  list.addEventListener('pointerdown', (event) => {
    const row = event.target.closest('.handle')?.closest('li');
    if (!row || drag || event.button !== 0) return;
    const rows = [...list.children];
    const scroller = findScroller(list);
    drag = {
      rows, scroller, from: rows.indexOf(row), to: rows.indexOf(row),
      boxes: rows.map((r) => ({ top: r.offsetTop, height: r.offsetHeight })),
      startY: event.clientY, y: event.clientY, startScroll: scroller.scrollTop,
    };
    list.setPointerCapture(event.pointerId);
    row.classList.add('dragging');
    list.classList.add('reordering');
    drag.frame = requestAnimationFrame(autoScroll);
  });
  list.addEventListener('pointermove', (event) => {
    if (!drag) return;
    drag.y = event.clientY;
    update();
  });
  list.addEventListener('pointerup', () => finish(true));
  list.addEventListener('pointercancel', () => finish(false));
  list.addEventListener('lostpointercapture', () => finish(false));

  list.addEventListener('keydown', (event) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    const row = event.target.closest('.handle')?.closest('li');
    if (!step || !row || drag) return;
    event.preventDefault();
    const { key } = row.dataset;
    const to = [...list.children].indexOf(row) + step;
    if (to < 0 || to >= list.children.length) return;
    onMove(key, to);
    list.querySelector(`[data-key="${key}"] .handle`)?.focus();
  });

  return { cancel: () => finish(false) };
}
