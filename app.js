(function () {
  'use strict';

  // ── State ──
  let symbols = [];
  let annotations = {};
  let currentSearch = '';
  let activeCategory = 'all';
  let expandedCardId = null;

  // ── DOM refs ──
  const searchInput = document.getElementById('search-input');
  const searchClear = document.getElementById('search-clear');
  const categoryFilters = document.getElementById('category-filters');
  const statusBar = document.getElementById('status-bar');
  const symbolList = document.getElementById('symbol-list');
  const exportBtn = document.getElementById('export-btn');

  // ── LocalStorage helpers ──
  const STORAGE_KEY = 'bible-symbols-annotations';

  function loadAnnotations() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function saveAnnotations() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(annotations));
    } catch {
      // storage full or unavailable — silent fail
    }
  }

  // ── Category display names ──
  const categoryLabels = {
    animals: 'Animals',
    nature: 'Nature',
    objects: 'Objects',
    concepts: 'Concepts',
    people_roles: 'People & Roles',
    numbers: 'Numbers',
    colors: 'Colors'
  };

  // ── Build cards ──
  function buildCards() {
    const frag = document.createDocumentFragment();

    symbols.forEach(function (sym) {
      const card = document.createElement('article');
      card.className = 'symbol-card';
      card.dataset.id = sym.id;
      card.dataset.category = sym.category;

      const hasNote = annotations[sym.id] && annotations[sym.id].trim().length > 0;
      if (hasNote) card.classList.add('has-annotation');

      // Searchable text (hidden, used for filtering)
      const searchText = [
        sym.display_name,
        sym.id,
        sym.one_line,
        ...(sym.aliases || [])
      ].join(' ').toLowerCase();
      card.dataset.search = searchText;

      // Header row
      const header = document.createElement('div');
      header.className = 'symbol-header';
      header.tabIndex = 0;
      header.setAttribute('role', 'button');
      header.setAttribute('aria-expanded', 'false');

      header.innerHTML =
        '<span class="category-pill pill-' + sym.category + '">' +
          (categoryLabels[sym.category] || sym.category) +
        '</span>' +
        '<span class="symbol-name">' + escapeHtml(sym.display_name) + '</span>' +
        '<span class="annotation-dot" title="Has notes"></span>' +
        '<span class="symbol-oneline">' + escapeHtml(sym.one_line) + '</span>' +
        '<span class="chevron">&#9660;</span>';

      header.addEventListener('click', function () {
        toggleCard(sym.id);
      });
      header.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleCard(sym.id);
        }
      });

      // Detail panel
      const detail = document.createElement('div');
      detail.className = 'symbol-detail';

      // Aliases
      if (sym.aliases && sym.aliases.length > 0) {
        detail.innerHTML +=
          '<div class="detail-section">' +
            '<div class="detail-label">Aliases</div>' +
            '<div class="detail-text">' + sym.aliases.map(escapeHtml).join(', ') + '</div>' +
          '</div>';
      }

      // Key verses
      if (sym.key_verses && sym.key_verses.length > 0) {
        detail.innerHTML +=
          '<div class="detail-section">' +
            '<div class="detail-label">Key Verses</div>' +
            '<ul class="verses-list">' +
              sym.key_verses.map(function (v) {
                return '<li>' + escapeHtml(v) + '</li>';
              }).join('') +
            '</ul>' +
          '</div>';
      }

      // One-line (full, in detail)
      detail.innerHTML +=
        '<div class="detail-section">' +
          '<div class="detail-label">Summary</div>' +
          '<div class="detail-text">' + escapeHtml(sym.one_line) + '</div>' +
        '</div>';

      // Annotation area
      const noteValue = annotations[sym.id] || '';
      detail.innerHTML +=
        '<div class="annotation-area">' +
          '<div class="detail-label">Your Notes</div>' +
          '<textarea data-symbol="' + sym.id + '" placeholder="Add your thoughts, questions, or observations...">' +
            escapeHtml(noteValue) +
          '</textarea>' +
          '<div class="annotation-buttons">' +
            '<button class="btn-save" data-symbol="' + sym.id + '">Save Note</button>' +
            '<button class="btn-clear" data-symbol="' + sym.id + '">Clear</button>' +
          '</div>' +
          '<div class="saved-indicator" data-indicator="' + sym.id + '">Saved!</div>' +
        '</div>';

      card.appendChild(header);
      card.appendChild(detail);
      frag.appendChild(card);
    });

    symbolList.appendChild(frag);

    // Wire up save/clear buttons via delegation
    symbolList.addEventListener('click', function (e) {
      const saveBtn = e.target.closest('.btn-save');
      const clearBtn = e.target.closest('.btn-clear');

      if (saveBtn) {
        const id = saveBtn.dataset.symbol;
        saveSymbolAnnotation(id);
      } else if (clearBtn) {
        const id = clearBtn.dataset.symbol;
        clearSymbolAnnotation(id);
      }
    });
  }

  // ── Toggle expand/collapse ──
  function toggleCard(id) {
    const allCards = symbolList.querySelectorAll('.symbol-card');

    allCards.forEach(function (card) {
      if (card.dataset.id === id) {
        const isExpanded = card.classList.toggle('expanded');
        card.querySelector('.symbol-header').setAttribute('aria-expanded', isExpanded);
        expandedCardId = isExpanded ? id : null;
      } else {
        card.classList.remove('expanded');
        card.querySelector('.symbol-header').setAttribute('aria-expanded', 'false');
      }
    });
  }

  // ── Filter & render ──
  function renderSymbols() {
    const cards = symbolList.querySelectorAll('.symbol-card');
    let visible = 0;
    let annotated = 0;
    const term = currentSearch.toLowerCase().trim();

    cards.forEach(function (card) {
      const matchesCategory = activeCategory === 'all' || card.dataset.category === activeCategory;
      const matchesSearch = !term || card.dataset.search.indexOf(term) !== -1;
      const show = matchesCategory && matchesSearch;

      card.style.display = show ? '' : 'none';
      if (show) visible++;

      if (card.classList.contains('has-annotation')) annotated++;
    });

    statusBar.textContent =
      'Showing ' + visible + ' of ' + symbols.length +
      (annotated > 0 ? ' \u00B7 ' + annotated + ' annotated' : '');
  }

  // ── Search ──
  let searchTimer = null;

  function handleSearch() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      currentSearch = searchInput.value;
      searchClear.classList.toggle('visible', currentSearch.length > 0);
      renderSymbols();
    }, 150);
  }

  // ── Category filter ──
  function handleCategoryClick(e) {
    const btn = e.target.closest('.cat-btn');
    if (!btn) return;

    activeCategory = btn.dataset.category;

    categoryFilters.querySelectorAll('.cat-btn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.category === activeCategory);
    });

    renderSymbols();
  }

  // ── Annotations CRUD ──
  function saveSymbolAnnotation(id) {
    const textarea = symbolList.querySelector('textarea[data-symbol="' + id + '"]');
    if (!textarea) return;

    const text = textarea.value.trim();
    const card = symbolList.querySelector('.symbol-card[data-id="' + id + '"]');

    if (text) {
      annotations[id] = text;
      card.classList.add('has-annotation');
    } else {
      delete annotations[id];
      card.classList.remove('has-annotation');
    }

    saveAnnotations();

    // Flash indicator
    const indicator = symbolList.querySelector('[data-indicator="' + id + '"]');
    if (indicator) {
      indicator.classList.add('visible');
      setTimeout(function () {
        indicator.classList.remove('visible');
      }, 1500);
    }

    renderSymbols();
  }

  function clearSymbolAnnotation(id) {
    const textarea = symbolList.querySelector('textarea[data-symbol="' + id + '"]');
    if (textarea) textarea.value = '';

    delete annotations[id];
    saveAnnotations();

    const card = symbolList.querySelector('.symbol-card[data-id="' + id + '"]');
    if (card) card.classList.remove('has-annotation');

    renderSymbols();
  }

  // ── Export ──
  function exportAnnotations() {
    const annotatedSymbols = symbols
      .filter(function (sym) {
        return annotations[sym.id] && annotations[sym.id].trim().length > 0;
      })
      .map(function (sym) {
        return {
          id: sym.id,
          display_name: sym.display_name,
          category: sym.category,
          one_line: sym.one_line,
          key_verses: sym.key_verses,
          note: annotations[sym.id]
        };
      });

    if (annotatedSymbols.length === 0) {
      alert('No annotations to export yet. Add some notes first!');
      return;
    }

    const blob = new Blob(
      [JSON.stringify({ exported: new Date().toISOString(), symbols: annotatedSymbols }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bible-symbols-notes.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // ── Utility ──
  function escapeHtml(str) {
    var div = document.createElement('div');
    div.appendChild(document.createTextNode(str));
    return div.innerHTML;
  }

  // ── Init ──
  function init() {
    fetch('symbols.json')
      .then(function (res) {
        if (!res.ok) throw new Error('Failed to load symbols.json');
        return res.json();
      })
      .then(function (data) {
        symbols = data;
        annotations = loadAnnotations();
        buildCards();
        renderSymbols();

        // Wire events
        searchInput.addEventListener('input', handleSearch);
        searchClear.addEventListener('click', function () {
          searchInput.value = '';
          currentSearch = '';
          searchClear.classList.remove('visible');
          renderSymbols();
        });
        categoryFilters.addEventListener('click', handleCategoryClick);
        exportBtn.addEventListener('click', exportAnnotations);
      })
      .catch(function (err) {
        symbolList.innerHTML =
          '<div class="storage-warning">Could not load symbol data. ' +
          'Make sure symbols.json is in the same folder and you\'re serving via HTTP (not file://).</div>';
        console.error(err);
      });
  }

  init();
})();
