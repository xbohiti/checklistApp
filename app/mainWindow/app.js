const api = window.checklistApi;

let state = { lists: [] };
let selectedId = null;
let pendingDelete = {}; // sidebar delete two-step confirm map

const listListEl = document.getElementById('list-list');
const detailEl = document.getElementById('detail');

function listById(id) {
  return state.lists.find((l) => l.id === id) || null;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

async function call(fn) {
  const s = await fn();
  state = s;
  render();
}

/* ---------- Sidebar ---------- */

function renderSidebar() {
  listListEl.textContent = '';
  if (state.lists.length === 0) {
    const row = el('li', 'alert-row', 'No lists yet. Click + to create one.');
    listListEl.appendChild(row);
    return;
  }

  for (const list of state.lists) {
    const li = el('li');
    if (list.id === selectedId) li.classList.add('selected');

    li.appendChild(el('span', 'color-dot'));

    const nameEl = el('span', 'list-name', list.name);
    li.appendChild(nameEl);

    const actions = el('div', 'list-actions');

    const rename = el('button', 'mini-btn', '✎');
    rename.title = 'Rename';
    rename.addEventListener('click', (e) => {
      e.stopPropagation();
      startRename(nameEl, list);
    });
    actions.appendChild(rename);

    const eye = el('button', 'mini-btn' + (list.visible ? ' on' : ''), list.visible ? '◉' : '○');
    eye.title = list.visible ? 'Hide from screen' : 'Show on screen';
    eye.addEventListener('click', (e) => {
      e.stopPropagation();
      call(() => api.setListVisible(list.id, !list.visible));
    });
    actions.appendChild(eye);

    const del = el('button', 'mini-btn danger', '✕');
    del.title = 'Delete list';
    del.addEventListener('click', (e) => {
      e.stopPropagation();
      if (pendingDelete[list.id]) {
        delete pendingDelete[list.id];
        call(() => api.deleteList(list.id));
        if (selectedId === list.id) selectedId = null;
      } else {
        pendingDelete[list.id] = true;
        del.textContent = 'yes?';
        setTimeout(() => { delete pendingDelete[list.id]; del.textContent = '✕'; }, 2000);
      }
    });
    actions.appendChild(del);

    li.appendChild(actions);

    li.addEventListener('click', () => {
      selectedId = list.id;
      render();
    });
    nameEl.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      startRename(nameEl, list);
    });

    listListEl.appendChild(li);
  }
}

function startRename(nameEl, list) {
  const input = document.createElement('input');
  input.className = 'rename-input';
  input.style.cssText = 'flex:1;background:var(--panel);border:1px solid var(--accent);border-radius:5px;color:var(--text);padding:3px 6px;font-size:13px;outline:none;';
  input.value = list.name;
  nameEl.replaceWith(input);
  input.focus();
  input.select();

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    const name = input.value.trim();
    if (name && name !== list.name) call(() => api.renameList(list.id, name));
    render();
  };
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') finish();
    if (e.key === 'Escape') render();
  });
  input.addEventListener('blur', finish);
}

/* ---------- Detail ---------- */

function renderDetail() {
  const list = listById(selectedId);
  detailEl.textContent = '';

  if (!list) {
    const empty = el('div', 'detail-empty', 'Select a list or create a new one.');
    detailEl.appendChild(empty);
    return;
  }

  const header = el('div', 'detail-header');
  const titleWrap = el('div', 'title-wrap');
  const titleEl = el('h2', null, list.name);
  const renameBtn = el('button', 'icon-btn small', '✎');
  renameBtn.title = 'Rename list';
  renameBtn.addEventListener('click', () => startRename(titleEl, list));
  titleWrap.appendChild(titleEl);
  titleWrap.appendChild(renameBtn);
  header.appendChild(titleWrap);

  const toggle = el('label', 'share-toggle');
  const checkInput = document.createElement('input');
  checkInput.type = 'checkbox';
  checkInput.checked = list.visible;
  checkInput.addEventListener('change', () => call(() => api.setListVisible(list.id, checkInput.checked)));
  toggle.appendChild(checkInput);
  toggle.appendChild(el('span', 'track'));
  toggle.appendChild(el('span', null, list.visible ? 'On screen' : 'Off screen'));
  header.appendChild(toggle);
  detailEl.appendChild(header);

  const addRow = el('div', 'add-item-row');
  const input = document.createElement('input');
  input.placeholder = 'Add an item and press Enter…';
  const addBtn = el('button', 'btn accent', 'Add');
  addBtn.addEventListener('click', () => submitItem(input));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitItem(input);
  });
  addRow.appendChild(input);
  addRow.appendChild(addBtn);
  detailEl.appendChild(addRow);

  const done = list.items.filter((i) => i.checked).length;
  const toolbar = el('div', 'items-toolbar');
  const left = el('div', 'progress', `${done} / ${list.items.length} done`);
  const tools = el('div', 'tool-btns');

  const uncheckAll = el('button', 'btn', 'Uncheck All');
  uncheckAll.addEventListener('click', () => call(() => api.uncheckAll(list.id)));
  tools.appendChild(uncheckAll);

  const exportBtn = el('button', 'btn', 'Export');
  exportBtn.title = 'Save this list as a .txt file';
  exportBtn.addEventListener('click', async () => {
    const r = await api.exportTxt(list.id);
    if (r.ok) toast('Exported to ' + r.filePath);
  });
  tools.appendChild(exportBtn);

  const importBtn = el('button', 'btn', 'Import');
  importBtn.title = 'Create a list from a .txt file';
  importBtn.addEventListener('click', async () => {
    const r = await api.importTxt();
    if (r.ok) {
      state = await api.getState();
      selectedId = r.importedId;
      render();
      toast('Imported "' + r.name + '"');
    }
  });
  tools.appendChild(importBtn);

  toolbar.appendChild(left);
  toolbar.appendChild(tools);
  detailEl.appendChild(toolbar);

  const ul = el('ul', null);
  ul.id = 'items';

  if (list.items.length === 0) {
    const hint = el('li', 'alert-row', 'No items yet.');
    ul.appendChild(hint);
  }

  for (const item of list.items) {
    ul.appendChild(renderItem(list, item));
  }
  setupReorder(ul, list);
  detailEl.appendChild(ul);
}

function renderItem(list, item) {
  const row = el('li', 'item-row' + (item.checked ? ' done' : ''));
  row.dataset.id = item.id;
  row.draggable = true;

  const handle = el('span', 'drag-handle', '⋮⋮');
  handle.title = 'Drag to reorder';
  row.appendChild(handle);

  const box = el('span', 'checkbox' + (item.checked ? ' checked' : ''));
  box.innerHTML = '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M1.5 6.5 L4.5 9.5 L10.5 3" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  box.addEventListener('click', (e) => {
    e.stopPropagation();
    call(() => api.setItemChecked(list.id, item.id, !item.checked));
  });
  row.appendChild(box);

  const textEl = el('span', 'item-text', item.text);
  textEl.addEventListener('dblclick', (e) => {
    e.stopPropagation();
    startItemEdit(list, item, textEl);
  });
  row.appendChild(textEl);

  const edit = el('button', 'mini-btn item-action', '✎');
  edit.title = 'Edit item';
  edit.addEventListener('click', (e) => {
    e.stopPropagation();
    startItemEdit(list, item, row.querySelector('.item-text'));
  });
  row.appendChild(edit);

  const del = el('button', 'mini-btn danger item-action', '✕');
  del.addEventListener('click', (e) => {
    e.stopPropagation();
    if (del.classList.contains('sure')) {
      call(() => api.deleteItem(list.id, item.id));
    } else {
      del.classList.add('sure');
      del.textContent = 'yes?';
      setTimeout(() => { del.classList.remove('sure'); del.textContent = '✕'; }, 2000);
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
    clearDropHints(ul);
  });

  return row;
}

function startItemEdit(list, item, textEl) {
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
    if (text && text !== item.text) call(() => api.renameItem(list.id, item.id, text));
    render();
  };
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') finish();
    if (e.key === 'Escape') render();
  });
  input.addEventListener('blur', finish);
}

const dragState = { id: null, targetId: null, position: null };
let ul = null;

function setupReorder(listEl, list) {
  ul = listEl;

  listEl.addEventListener('dragover', (e) => {
    if (!dragState.id) return;
    const row = e.target.closest('.item-row');
    if (!row) return;
    e.preventDefault();
    const rect = row.getBoundingClientRect();
    const before = e.clientY < rect.top + rect.height / 2;
    clearDropHints(listEl);
    row.classList.add(before ? 'drop-before' : 'drop-after');
    dragState.targetId = row.dataset.id;
    dragState.position = before ? 'before' : 'after';
  });

  listEl.addEventListener('drop', (e) => {
    e.preventDefault();
    if (!dragState.id) return;
    let beforeId = null;
    if (dragState.targetId) {
      const target = list.items.find((i) => i.id === dragState.targetId);
      if (target) {
        const idx = list.items.indexOf(target);
        const next = list.items[idx + 1];
        beforeId = dragState.position === 'before' ? target.id : (next ? next.id : null);
      }
    }
    call(() => api.moveItemTo(list.id, dragState.id, beforeId).then((s) => { state = s; }));
    dragState.id = null;
    dragState.targetId = null;
    dragState.position = null;
    clearDropHints(listEl);
  });
}

function clearDropHints(listEl) {
  for (const row of listEl.querySelectorAll('.item-row')) {
    row.classList.remove('drop-before', 'drop-after', 'dragging');
  }
}

function submitItem(input) {
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  call(() => api.addItem(selectedId, text));
}

const toastEl = document.getElementById('toast');
let toastTimer = null;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
}

/* ---------- Boot ---------- */

function render() {
  renderSidebar();
  renderDetail();
}

document.getElementById('btn-new-list').addEventListener('click', async () => {
  state = await api.createList(`List ${state.lists.length + 1}`);
  if (!state.lists.length) return;
  selectedId = state.lists[state.lists.length - 1].id;
  render();
  const li = listListEl.querySelector('li.selected');
  const newList = state.lists.find((l) => l.id === selectedId);
  if (li && newList) startRename(li.querySelector('.list-name'), newList);
});

api.onState((s) => {
  state = s;
  if (selectedId && !listById(selectedId)) selectedId = null;
  render();
});

api.getState().then((s) => {
  state = s;
  if (state.lists.length > 0) selectedId = state.lists[0].id;
  render();
});