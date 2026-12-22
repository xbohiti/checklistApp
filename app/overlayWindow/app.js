const api = window.checklistApi;
const listId = new URLSearchParams(location.search).get('id');

let state = { lists: [] };
let pendingDelete = {};

const nameEl = document.getElementById('list-name');
const itemsEl = document.getElementById('items');
const progressEl = document.getElementById('progress');
const uncheckAllBtn = document.getElementById('btn-uncheck-all');
const opacitySlider = document.getElementById('opacity');

const dragState = { id: null, targetId: null, position: null };

function list() {
  return state.lists.find((l) => l.id === listId) || null;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function render() {
  const l = list();
  if (!l) {
    uncheckAllBtn.disabled = true;
    return;
  }

  document.title = l.name;
  nameEl.textContent = l.name;
  document.body.style.setProperty('--alpha', String(l.opacity));
  opacitySlider.value = Math.round(l.opacity * 100);

  const done = l.items.filter((i) => i.checked).length;
  progressEl.textContent = `${done} / ${l.items.length} done`;

  uncheckAllBtn.disabled = l.items.length === 0;

  itemsEl.textContent = '';
  if (l.items.length === 0) {
    itemsEl.appendChild(el('li', 'overlay-empty', 'No items. Add them in the main window.'));
    return;
  }

  for (const item of l.items) {
    itemsEl.appendChild(renderItem(l, item));
  }
}

function renderItem(l, item) {
  const row = el('li', 'item-row' + (item.checked ? ' done' : ''));
  row.dataset.id = item.id;
  row.draggable = true;

  const handle = el('span', 'drag-handle', '⋮⋮');
  handle.title = 'Drag to reorder';
  row.appendChild(handle);

  const box = el('span', 'checkbox' + (item.checked ? ' checked' : ''));
  box.innerHTML = '<svg width="11" height="11" viewBox="0 0 12 12"><path d="M1.5 6.5 L4.5 9.5 L10.5 3" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  box.addEventListener('click', (e) => {
    e.stopPropagation();
    api.setItemChecked(listId, item.id, !item.checked).then((s) => { state = s; render(); });
  });
  row.appendChild(box);

  const textEl = el('span', 'item-text', item.text);
  textEl.addEventListener('dblclick', (e) => {
    e.stopPropagation();
    startItemEdit(l, item, textEl);
  });
  row.appendChild(textEl);

  const edit = el('button', 'ov-btn edit item-action', '✎');
  edit.title = 'Edit item';
  edit.addEventListener('click', (e) => {
    e.stopPropagation();
    startItemEdit(l, item, row.querySelector('.item-text'));
  });
  row.appendChild(edit);

  const del = el('button', 'ov-btn delete item-action', '✕');
  del.addEventListener('click', (e) => {
    e.stopPropagation();
    if (pendingDelete[item.id]) {
      delete pendingDelete[item.id];
      api.deleteItem(listId, item.id).then((s) => { state = s; render(); });
    } else {
      pendingDelete[item.id] = true;
      del.classList.add('sure');
      del.textContent = '?';
      setTimeout(() => { delete pendingDelete[item.id]; del.classList.remove('sure'); del.textContent = '✕'; }, 2000);
    }
  });
  row.appendChild(del);

  row.addEventListener('dragstart', (e) => {
    dragState.id = item.id;
    row.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', item.id);
  });
  row.addEventListener('dragend', () => {
    dragState.id = null;
    dragState.targetId = null;
    dragState.position = null;
    clearDropHints();
  });

  return row;
}

function startItemEdit(l, item, textEl) {
  const input = document.createElement('input');
  input.className = 'item-edit-input';
  input.value = item.text;
  textEl.replaceWith(input);
  input.focus();
  input.select();

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    const text = input.value.trim();
    if (text && text !== item.text) {
      api.renameItem(listId, item.id, text).then((s) => { state = s; render(); });
    }
    render();
  };
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') finish();
    if (e.key === 'Escape') render();
  });
  input.addEventListener('blur', finish);
}

function clearDropHints() {
  for (const row of itemsEl.querySelectorAll('.item-row')) {
    row.classList.remove('drop-before', 'drop-after', 'dragging');
  }
}

function setupReorder() {
  itemsEl.addEventListener('dragover', (e) => {
    const l = list();
    if (!l || !dragState.id) return;
    const row = e.target.closest('.item-row');
    if (!row) return;
    e.preventDefault();
    const rect = row.getBoundingClientRect();
    const before = e.clientY < rect.top + rect.height / 2;
    clearDropHints();
    row.classList.add(before ? 'drop-before' : 'drop-after');
    dragState.targetId = row.dataset.id;
    dragState.position = before ? 'before' : 'after';
  });

  itemsEl.addEventListener('drop', (e) => {
    const l = list();
    if (!l) return;
    e.preventDefault();
    if (!dragState.id) return;
    let beforeId = null;
    if (dragState.targetId) {
      const target = l.items.find((i) => i.id === dragState.targetId);
      if (target) {
        const idx = l.items.indexOf(target);
        const next = l.items[idx + 1];
        beforeId = dragState.position === 'before' ? target.id : (next ? next.id : null);
      }
    }
    api.moveItemTo(listId, dragState.id, beforeId).then((s) => { state = s; render(); });
    dragState.id = null;
    dragState.targetId = null;
    dragState.position = null;
    clearDropHints();
  });
}

document.getElementById('btn-uncheck-all').addEventListener('click', () => {
  api.uncheckAll(listId).then((s) => { state = s; render(); });
});

document.getElementById('btn-close').addEventListener('click', () => {
  api.closeOverlay(listId);
});

opacitySlider.addEventListener('input', () => {
  const opacity = opacitySlider.value / 100;
  document.body.style.setProperty('--alpha', String(opacity));
  api.setOpacity(listId, opacity);
});

api.onState((s) => {
  state = s;
  render();
});

api.getState().then((s) => {
  state = s;
  setupReorder();
  render();
});