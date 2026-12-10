import { FINISH_OPTIONS, PRODUCTS, formatPriceUZS } from './catalog.js';
import { Furniture3DStudio } from './furniture3d.js';
import { sendOrderToTelegramChannel } from './telegram.js';

const CART_STORAGE_KEY = 'monoform_cart_v1';
const ORDERS_STORAGE_KEY = 'monoform_orders_v1';

const state = {
  selectedProductId: PRODUCTS[0].id,
  selectedFinishId: PRODUCTS[0].defaultFinish,
  activeCategory: 'all',
  activeColorFilter: 'all',
  searchQuery: '',
  sortBy: 'default',
  cardFinishes: Object.fromEntries(PRODUCTS.map((p) => [p.id, p.defaultFinish])),
  cart: loadJson(CART_STORAGE_KEY, []),
  orders: loadJson(ORDERS_STORAGE_KEY, []),
  dockCollapsed: false,
  autoRotate: true,
  showDimensions: false,
  isSubmitting: false,
};

let studio = null;

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function getProductById(id) {
  return PRODUCTS.find((p) => p.id === id) || PRODUCTS[0];
}

function showToast(message) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className =
    'pointer-events-auto rounded-lg border border-white/15 bg-[#111113] px-4 py-3 text-xs font-medium text-white shadow-xl transition-all duration-200';
  toast.textContent = message;
  container.appendChild(toast);

  window.setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(6px)';
    window.setTimeout(() => toast.remove(), 220);
  }, 2600);
}

/* ==================== 3D STUDIO ==================== */

function initStudio() {
  const mount = document.getElementById('three-canvas-mount');
  const fallback = document.getElementById('webgl-fallback');
  if (!mount) return;

  studio = new Furniture3DStudio(mount, fallback);
  state.autoRotate = studio.autoRotate;
  syncAutoRotateButton();

  // Generate clean 3D studio snapshot for Konsol product card
  const consoleProduct = getProductById('krono-konsol');
  if (consoleProduct && !consoleProduct.image) {
    const snapshot = studio.renderProductSnapshot(consoleProduct.modelType, 'black');
    if (snapshot) {
      consoleProduct.image = snapshot;
    }
  }

  renderStudioTabs();
  selectStudioProduct(state.selectedProductId, state.selectedFinishId);
  bindStudioControls();
}

function renderStudioTabs() {
  const container = document.getElementById('studio-product-tabs');
  if (!container) return;

  container.innerHTML = '';
  PRODUCTS.forEach((product) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'tab';
    btn.dataset.productId = product.id;
    const isActive = product.id === state.selectedProductId;
    btn.setAttribute('aria-selected', String(isActive));
    btn.className = `studio-tab rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
      isActive ? 'active' : ''
    }`;
    btn.textContent = product.name;
    btn.addEventListener('click', () => {
      selectStudioProduct(product.id, state.cardFinishes[product.id] || product.defaultFinish);
    });
    container.appendChild(btn);
  });
}

function selectStudioProduct(productId, finishId) {
  const product = getProductById(productId);
  state.selectedProductId = product.id;
  state.selectedFinishId = finishId || product.defaultFinish;

  if (studio) {
    studio.setProduct(product.modelType, state.selectedFinishId);
  }

  // Update active tab highlight
  document.querySelectorAll('#studio-product-tabs .studio-tab').forEach((tab) => {
    const active = tab.dataset.productId === product.id;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });

  // Update active finish swatch highlight
  syncFinishSwatches();

  // Update spec & viewport labels
  const finishObj = FINISH_OPTIONS[state.selectedFinishId] || FINISH_OPTIONS.black;
  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  setText('viewer-product-category', product.category);
  setText('viewer-product-title', product.name);
  setText('spec-category', product.category);
  setText('spec-title', product.name);
  setText('spec-price', formatPriceUZS(product.price));
  setText('spec-description', product.description);
  setText('spec-dimensions', product.dimensions);
  setText('spec-material', product.material);
  setText('spec-finish-name', finishObj.label);
}

function syncFinishSwatches() {
  document.querySelectorAll('.finish-swatch').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.finish === state.selectedFinishId);
  });
}

function syncAutoRotateButton() {
  const btn = document.getElementById('autorotate-toggle-btn');
  if (!btn) return;
  btn.classList.toggle('active', state.autoRotate);
  btn.setAttribute('aria-pressed', String(state.autoRotate));
}

function bindStudioControls() {
  // Camera preset buttons
  document.querySelectorAll('.cam-preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = btn.dataset.cam;
      document.querySelectorAll('.cam-preset-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      if (studio) {
        studio.setCameraPreset(preset);
      }
    });
  });

  // Color finish swatches
  document.querySelectorAll('.finish-swatch').forEach((btn) => {
    btn.addEventListener('click', () => {
      const finishId = btn.dataset.finish;
      state.selectedFinishId = finishId;
      state.cardFinishes[state.selectedProductId] = finishId;
      syncFinishSwatches();
      const finishObj = FINISH_OPTIONS[finishId];
      const specFinishEl = document.getElementById('spec-finish-name');
      if (specFinishEl && finishObj) {
        specFinishEl.textContent = finishObj.label;
      }
      if (studio) {
        studio.setFinish(finishId);
      }
      renderCatalog();
    });
  });

  // Exploded view slider
  const explodeSlider = document.getElementById('explode-slider');
  const explodeValue = document.getElementById('explode-value');
  if (explodeSlider) {
    explodeSlider.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      if (explodeValue) explodeValue.textContent = `${val}%`;
      if (studio) studio.setExplode(val);
    });
  }

  // Auto-rotate toggle
  const autoRotateBtn = document.getElementById('autorotate-toggle-btn');
  if (autoRotateBtn) {
    autoRotateBtn.addEventListener('click', () => {
      state.autoRotate = !state.autoRotate;
      syncAutoRotateButton();
      if (studio) studio.setAutoRotate(state.autoRotate);
    });
  }

  // Dimensions wireframe toggle
  const dimBtn = document.getElementById('dimensions-toggle-btn');
  if (dimBtn) {
    dimBtn.addEventListener('click', () => {
      state.showDimensions = !state.showDimensions;
      dimBtn.classList.toggle('active', state.showDimensions);
      dimBtn.setAttribute('aria-pressed', String(state.showDimensions));
      if (studio) studio.setShowDimensions(state.showDimensions);
    });
  }

  // Reset camera & explode
  const resetBtn = document.getElementById('reset-camera-btn');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      if (explodeSlider) explodeSlider.value = '0';
      if (explodeValue) explodeValue.textContent = '0%';
      document.querySelectorAll('.cam-preset-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.cam === 'iso');
      });
      if (studio) {
        studio.setExplode(0);
        studio.setCameraPreset('iso');
      }
    });
  }

  // Collapsible Bottom Dock
  const toggleDockBtn = document.getElementById('toggle-dock-btn');
  const dockWrapper = document.getElementById('studio-dock-wrapper');
  const toggleDockLabel = document.getElementById('toggle-dock-label');
  if (toggleDockBtn && dockWrapper && toggleDockLabel) {
    toggleDockBtn.addEventListener('click', () => {
      state.dockCollapsed = !state.dockCollapsed;
      dockWrapper.classList.toggle('dock-collapsed', state.dockCollapsed);
      toggleDockLabel.textContent = state.dockCollapsed
        ? "Boshqaruvni ko'rsatish"
        : 'Boshqaruvni yashirish';
    });
  }

  // Add to cart & Quick order from Studio
  document.getElementById('studio-add-to-cart-btn')?.addEventListener('click', () => {
    addToCart(state.selectedProductId, state.selectedFinishId);
  });

  document.getElementById('studio-quick-order-btn')?.addEventListener('click', () => {
    addToCart(state.selectedProductId, state.selectedFinishId);
    openCartDrawer(true);
  });

  // Hero button scrolls to 3D Studio
  document.getElementById('hero-inspect-btn')?.addEventListener('click', () => {
    document.getElementById('studio-3d')?.scrollIntoView({ behavior: 'smooth' });
  });
}

/* ==================== CATALOG ==================== */

function getFilteredProducts() {
  const query = state.searchQuery.trim().toLowerCase();
  const filtered = PRODUCTS.filter((product) => {
    const matchCategory =
      state.activeCategory === 'all' || product.category === state.activeCategory;
    const matchColor =
      state.activeColorFilter === 'all' ||
      product.availableFinishes.includes(state.activeColorFilter);
    const matchSearch =
      !query ||
      product.name.toLowerCase().includes(query) ||
      product.category.toLowerCase().includes(query) ||
      product.material.toLowerCase().includes(query) ||
      product.description.toLowerCase().includes(query);
    return matchCategory && matchColor && matchSearch;
  });

  if (state.sortBy === 'price-asc') {
    filtered.sort((a, b) => a.price - b.price);
  } else if (state.sortBy === 'price-desc') {
    filtered.sort((a, b) => b.price - a.price);
  }

  return filtered;
}

function renderCatalog() {
  const grid = document.getElementById('catalog-grid');
  const empty = document.getElementById('catalog-empty');
  if (!grid || !empty) return;

  const items = getFilteredProducts();
  grid.innerHTML = '';

  if (items.length === 0) {
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  items.forEach((product) => {
    const selectedFinish =
      state.activeColorFilter !== 'all'
        ? state.activeColorFilter
        : state.cardFinishes[product.id] || product.defaultFinish;
    state.cardFinishes[product.id] = selectedFinish;
    const finishInfo = FINISH_OPTIONS[selectedFinish] || FINISH_OPTIONS.black;

    const card = document.createElement('article');
    card.className =
      'product-card flex flex-col overflow-hidden rounded-xl border border-[#E2E2DF] bg-white';

    // Media Frame
    const mediaBox = document.createElement('div');
    mediaBox.className = 'relative aspect-[4/3] w-full overflow-hidden bg-[#E5E5E3]';

    if (product.image) {
      const img = document.createElement('img');
      img.src = product.image;
      img.alt = `${product.name} — ${finishInfo.label}`;
      img.referrerPolicy = 'no-referrer';
      img.className = 'h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]';
      img.addEventListener('error', () => {
        img.remove();
        const fallback = document.createElement('div');
        fallback.className =
          'flex h-full w-full items-center justify-center bg-[#E5E5E3] text-xs font-medium text-[#71717A]';
        fallback.textContent = product.name;
        mediaBox.appendChild(fallback);
      });
      mediaBox.appendChild(img);
    } else {
      const fallback = document.createElement('div');
      fallback.className =
        'flex h-full w-full items-center justify-center bg-[#E5E5E3] text-xs font-medium text-[#71717A]';
      fallback.textContent = product.name;
      mediaBox.appendChild(fallback);
    }

    // Card 3D Inspect Overlay Button
    const view3DBtn = document.createElement('button');
    view3DBtn.type = 'button';
    view3DBtn.className =
      'absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-[#111113]/90 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#111113] whitespace-nowrap cursor-pointer';
    view3DBtn.textContent = "360° 3D ko'rish";
    view3DBtn.addEventListener('click', () => {
      selectStudioProduct(product.id, state.cardFinishes[product.id]);
      document.getElementById('studio-3d')?.scrollIntoView({ behavior: 'smooth' });
    });
    mediaBox.appendChild(view3DBtn);

    // Card Content
    const body = document.createElement('div');
    body.className = 'flex flex-1 flex-col justify-between p-5';

    const metaRow = document.createElement('div');
    metaRow.className = 'flex items-center gap-2 text-xs text-[#71717A]';
    metaRow.innerHTML = `<span>${product.category}</span><span aria-hidden="true">·</span><span>${product.dimensions}</span>`;

    const title = document.createElement('h3');
    title.className = 'mt-1.5 font-display text-lg font-semibold text-[#111113]';
    title.textContent = product.name;

    const desc = document.createElement('p');
    desc.className = 'mt-1.5 text-xs leading-relaxed text-[#52525B]';
    desc.textContent = product.description;

    // Color Swatches Row
    const swatchRow = document.createElement('div');
    swatchRow.className = 'mt-4 flex items-center justify-between gap-3';

    const swatchGroup = document.createElement('div');
    swatchGroup.className = 'flex items-center gap-2';

    product.availableFinishes.forEach((fId) => {
      const f = FINISH_OPTIONS[fId];
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.title = f.label;
      sw.setAttribute('aria-label', `${product.name} — ${f.label}`);
      const isSelected = fId === selectedFinish;
      sw.className = `h-5 w-5 rounded-full border transition-transform cursor-pointer ${
        isSelected ? 'ring-2 ring-[#111113] ring-offset-2 scale-105' : 'border-[#D4D4D8] hover:scale-105'
      }`;
      sw.style.backgroundColor = f.hex;
      sw.addEventListener('click', () => {
        state.cardFinishes[product.id] = fId;
        if (state.selectedProductId === product.id) {
          selectStudioProduct(product.id, fId);
        }
        renderCatalog();
      });
      swatchGroup.appendChild(sw);
    });

    const colorLabel = document.createElement('span');
    colorLabel.className = 'text-xs font-medium text-[#52525B]';
    colorLabel.textContent = finishInfo.shortLabel;

    swatchRow.appendChild(swatchGroup);
    swatchRow.appendChild(colorLabel);

    // Price & Action Footer
    const footer = document.createElement('div');
    footer.className =
      'mt-5 flex items-center justify-between gap-3 border-t border-[#EEEEEC] pt-4';

    const priceEl = document.createElement('div');
    priceEl.className = 'font-mono text-base font-semibold tabular-nums text-[#111113]';
    priceEl.textContent = formatPriceUZS(product.price);

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className =
      'rounded-lg bg-[#111113] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#27272A] active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer';
    addBtn.textContent = "Savatga qo'shish";
    addBtn.addEventListener('click', () => {
      addToCart(product.id, state.cardFinishes[product.id]);
    });

    footer.appendChild(priceEl);
    footer.appendChild(addBtn);

    body.appendChild(metaRow);
    body.appendChild(title);
    body.appendChild(desc);
    body.appendChild(swatchRow);
    body.appendChild(footer);

    card.appendChild(mediaBox);
    card.appendChild(body);
    grid.appendChild(card);
  });
}

function bindCatalogFilters() {
  document.querySelectorAll('#category-filters .filter-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeCategory = btn.dataset.category || 'all';
      document.querySelectorAll('#category-filters .filter-tab').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      renderCatalog();
    });
  });

  document.querySelectorAll('#color-filters .color-filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeColorFilter = btn.dataset.color || 'all';
      document.querySelectorAll('#color-filters .color-filter-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      renderCatalog();
    });
  });

  document.getElementById('catalog-search')?.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderCatalog();
  });

  document.getElementById('catalog-sort')?.addEventListener('change', (e) => {
    state.sortBy = e.target.value;
    renderCatalog();
  });

  document.getElementById('reset-filters-btn')?.addEventListener('click', () => {
    state.activeCategory = 'all';
    state.activeColorFilter = 'all';
    state.searchQuery = '';
    state.sortBy = 'default';

    const searchInput = document.getElementById('catalog-search');
    const sortSelect = document.getElementById('catalog-sort');
    if (searchInput) searchInput.value = '';
    if (sortSelect) sortSelect.value = 'default';

    document.querySelectorAll('#category-filters .filter-tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.category === 'all');
    });
    document.querySelectorAll('#color-filters .color-filter-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.color === 'all');
    });
    renderCatalog();
  });
}

/* ==================== CART & TELEGRAM CHECKOUT ==================== */

function addToCart(productId, finishId) {
  const product = getProductById(productId);
  const finish = finishId || product.defaultFinish;
  const existing = state.cart.find(
    (item) => item.productId === product.id && item.finishId === finish,
  );

  if (existing) {
    existing.qty += 1;
  } else {
    state.cart.push({
      productId: product.id,
      name: product.name,
      price: product.price,
      finishId: finish,
      image: product.image,
      qty: 1,
    });
  }

  saveJson(CART_STORAGE_KEY, state.cart);
  renderCart();
  const finishName = FINISH_OPTIONS[finish]?.shortLabel || finish;
  showToast(`${product.name} (${finishName}) savatga qo'shildi`);
}

function updateCartItemQty(index, delta) {
  const item = state.cart[index];
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) {
    state.cart.splice(index, 1);
  }
  saveJson(CART_STORAGE_KEY, state.cart);
  renderCart();
}

function removeCartItem(index) {
  state.cart.splice(index, 1);
  saveJson(CART_STORAGE_KEY, state.cart);
  renderCart();
}

function getCartTotals() {
  const count = state.cart.reduce((sum, item) => sum + item.qty, 0);
  const total = state.cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  return { count, total };
}

function renderCart() {
  const { count, total } = getCartTotals();

  const headerCount = document.getElementById('header-cart-count');
  if (headerCount) headerCount.textContent = `(${count})`;

  const subtitle = document.getElementById('cart-subtitle');
  if (subtitle) subtitle.textContent = `${count} ta mahsulot tanlangan`;

  const totalEl = document.getElementById('cart-total-price');
  if (totalEl) totalEl.textContent = formatPriceUZS(total);

  const emptyState = document.getElementById('cart-empty-state');
  const itemsContainer = document.getElementById('cart-items-container');
  const form = document.getElementById('telegram-checkout-form');
  const footer = document.getElementById('cart-drawer-footer');
  const successView = document.getElementById('order-success-view');

  if (!itemsContainer || !emptyState || !form || !footer) return;

  if (count === 0) {
    itemsContainer.innerHTML = '';
    const isShowingSuccess = successView && !successView.classList.contains('hidden');
    emptyState.classList.toggle('hidden', isShowingSuccess);
    form.classList.add('hidden');
    footer.classList.add('hidden');
    return;
  }

  if (successView) successView.classList.add('hidden');
  emptyState.classList.add('hidden');
  form.classList.remove('hidden');
  footer.classList.remove('hidden');

  itemsContainer.innerHTML = '';
  state.cart.forEach((item, index) => {
    const finishInfo = FINISH_OPTIONS[item.finishId] || FINISH_OPTIONS.black;
    const row = document.createElement('div');
    row.className = 'flex gap-3.5 rounded-xl border border-[#E2E2DF] bg-[#F8F8F7] p-3';

    const thumb = document.createElement('div');
    thumb.className = 'h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-[#E5E5E3]';
    if (item.image) {
      const img = document.createElement('img');
      img.src = item.image;
      img.alt = item.name;
      img.referrerPolicy = 'no-referrer';
      img.className = 'h-full w-full object-cover';
      thumb.appendChild(img);
    }

    const info = document.createElement('div');
    info.className = 'flex flex-1 flex-col justify-between min-w-0';

    const top = document.createElement('div');
    top.className = 'flex items-start justify-between gap-2';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'min-w-0';
    const nameEl = document.createElement('div');
    nameEl.className = 'truncate font-display text-sm font-semibold text-[#111113]';
    nameEl.textContent = item.name;
    const colorEl = document.createElement('div');
    colorEl.className = 'mt-0.5 text-xs text-[#71717A]';
    colorEl.textContent = `Rang: ${finishInfo.label}`;
    titleWrap.appendChild(nameEl);
    titleWrap.appendChild(colorEl);

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'text-xs text-[#71717A] hover:text-[#111113] cursor-pointer';
    removeBtn.textContent = "O'chirish";
    removeBtn.addEventListener('click', () => removeCartItem(index));

    top.appendChild(titleWrap);
    top.appendChild(removeBtn);

    const bottom = document.createElement('div');
    bottom.className = 'mt-2 flex items-center justify-between gap-2';

    const stepper = document.createElement('div');
    stepper.className = 'inline-flex items-center rounded-md border border-[#D4D4D8] bg-white';
    const decBtn = document.createElement('button');
    decBtn.type = 'button';
    decBtn.className = 'h-7 w-7 text-xs font-semibold text-[#111113] hover:bg-[#F4F4F5] cursor-pointer';
    decBtn.textContent = '−';
    decBtn.setAttribute('aria-label', 'Kamaytirish');
    decBtn.addEventListener('click', () => updateCartItemQty(index, -1));

    const qtySpan = document.createElement('span');
    qtySpan.className = 'w-7 text-center font-mono text-xs font-semibold tabular-nums text-[#111113]';
    qtySpan.textContent = String(item.qty);

    const incBtn = document.createElement('button');
    incBtn.type = 'button';
    incBtn.className = 'h-7 w-7 text-xs font-semibold text-[#111113] hover:bg-[#F4F4F5] cursor-pointer';
    incBtn.textContent = '+';
    incBtn.setAttribute('aria-label', "Ko'paytirish");
    incBtn.addEventListener('click', () => updateCartItemQty(index, 1));

    stepper.appendChild(decBtn);
    stepper.appendChild(qtySpan);
    stepper.appendChild(incBtn);

    const linePrice = document.createElement('div');
    linePrice.className = 'font-mono text-xs font-semibold tabular-nums text-[#111113]';
    linePrice.textContent = formatPriceUZS(item.price * item.qty);

    bottom.appendChild(stepper);
    bottom.appendChild(linePrice);

    info.appendChild(top);
    info.appendChild(bottom);

    row.appendChild(thumb);
    row.appendChild(info);
    itemsContainer.appendChild(row);
  });
}

function openCartDrawer(focusForm = false) {
  const backdrop = document.getElementById('cart-drawer-backdrop');
  const drawer = document.getElementById('cart-drawer');
  if (!backdrop || !drawer) return;

  backdrop.classList.remove('hidden');
  requestAnimationFrame(() => {
    drawer.classList.remove('translate-x-full');
  });

  if (focusForm && state.cart.length > 0) {
    window.setTimeout(() => {
      document.getElementById('order-name')?.focus();
    }, 280);
  }
}

function closeCartDrawer() {
  const backdrop = document.getElementById('cart-drawer-backdrop');
  const drawer = document.getElementById('cart-drawer');
  if (!backdrop || !drawer) return;

  drawer.classList.add('translate-x-full');
  window.setTimeout(() => {
    backdrop.classList.add('hidden');
  }, 260);
}

function showCheckoutFeedback(message, isError = true) {
  const box = document.getElementById('checkout-feedback');
  if (!box) return;
  box.textContent = message;
  box.className = isError
    ? 'rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800'
    : 'rounded-lg border border-zinc-300 bg-zinc-100 px-3.5 py-2.5 text-xs font-medium text-zinc-900';
}

function clearCheckoutFeedback() {
  const box = document.getElementById('checkout-feedback');
  if (box) box.className = 'hidden';
}

function renderOrderHistory() {
  const list = document.getElementById('orders-history-list');
  const clearBtn = document.getElementById('clear-orders-btn');
  if (!list) return;

  list.innerHTML = '';
  if (state.orders.length === 0) {
    if (clearBtn) clearBtn.classList.add('hidden');
    const empty = document.createElement('div');
    empty.className =
      'col-span-full rounded-xl border border-[#E2E2DF] bg-[#F8F8F7] p-6 text-sm text-[#71717A]';
    empty.textContent =
      "Hozircha bu qurilmadan buyurtma yuborilmagan. Savatga mebel qo'shib Telegram orqali buyurtma bering.";
    list.appendChild(empty);
    return;
  }

  if (clearBtn) clearBtn.classList.remove('hidden');

  state.orders.slice(0, 6).forEach((order) => {
    const card = document.createElement('div');
    card.className = 'rounded-xl border border-[#E2E2DF] bg-[#F8F8F7] p-5';

    const itemsSummary = order.items
      .map((i) => `${i.name} (${FINISH_OPTIONS[i.finishId]?.shortLabel || i.finishId}) × ${i.qty}`)
      .join(', ');

    const headerRow = document.createElement('div');
    headerRow.className = 'flex items-center justify-between text-xs text-[#71717A]';
    const idSpan = document.createElement('span');
    idSpan.className = 'font-mono font-semibold text-[#111113]';
    idSpan.textContent = order.orderId;
    const timeSpan = document.createElement('span');
    timeSpan.textContent = order.createdAtLabel;
    headerRow.append(idSpan, timeSpan);

    const nameDiv = document.createElement('div');
    nameDiv.className = 'mt-2 font-display text-sm font-semibold text-[#111113]';
    nameDiv.textContent = order.customerName;

    const itemsDiv = document.createElement('div');
    itemsDiv.className = 'mt-1 text-xs text-[#52525B] line-clamp-2';
    itemsDiv.textContent = itemsSummary;

    const footerRow = document.createElement('div');
    footerRow.className = 'mt-4 flex items-center justify-between border-t border-[#E2E2DF] pt-3 text-xs';
    const statusSpan = document.createElement('span');
    statusSpan.className = 'text-[#71717A]';
    statusSpan.textContent = 'Telegram kanalga yuborildi';
    const totalSpan = document.createElement('span');
    totalSpan.className = 'font-mono font-semibold tabular-nums text-[#111113]';
    totalSpan.textContent = formatPriceUZS(order.total);
    footerRow.append(statusSpan, totalSpan);

    card.append(headerRow, nameDiv, itemsDiv, footerRow);
    list.appendChild(card);
  });
}

function bindCartAndCheckout() {
  document.getElementById('open-cart-btn')?.addEventListener('click', () => openCartDrawer(false));
  document.getElementById('footer-open-cart-btn')?.addEventListener('click', () => openCartDrawer(false));
  document.getElementById('close-cart-btn')?.addEventListener('click', closeCartDrawer);
  document.getElementById('cart-drawer-backdrop')?.addEventListener('click', closeCartDrawer);

  document.getElementById('cart-browse-btn')?.addEventListener('click', () => {
    closeCartDrawer();
    document.getElementById('katalog')?.scrollIntoView({ behavior: 'smooth' });
  });

  document.getElementById('new-order-btn')?.addEventListener('click', () => {
    document.getElementById('order-success-view')?.classList.add('hidden');
    renderCart();
    closeCartDrawer();
  });

  document.getElementById('clear-orders-btn')?.addEventListener('click', () => {
    state.orders = [];
    saveJson(ORDERS_STORAGE_KEY, state.orders);
    renderOrderHistory();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeCartDrawer();
    }
  });

  const form = document.getElementById('telegram-checkout-form');
  const submitBtn = document.getElementById('submit-telegram-order-btn');

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.isSubmitting || state.cart.length === 0) return;

    clearCheckoutFeedback();

    const name = document.getElementById('order-name')?.value.trim() || '';
    const phone = document.getElementById('order-phone')?.value.trim() || '';
    const address = document.getElementById('order-address')?.value.trim() || '';
    const paymentMethod =
      document.getElementById('order-payment')?.value || 'Naqd pul (yetkazilganda)';
    const customerNote = document.getElementById('order-note')?.value.trim() || '';

    if (name.length < 2) {
      showCheckoutFeedback('Iltimos, ism va familiyangizni kiriting.');
      document.getElementById('order-name')?.focus();
      return;
    }

    const digits = phone.replace(/\D/g, '');
    if (digits.length < 9) {
      showCheckoutFeedback("Iltimos, to'g'ri telefon raqamini kiriting (masalan: +998 90 123 45 67).");
      document.getElementById('order-phone')?.focus();
      return;
    }

    if (address.length < 5) {
      showCheckoutFeedback("Iltimos, yetkazib berish manzilini to'liq kiriting.");
      document.getElementById('order-address')?.focus();
      return;
    }

    const { total } = getCartTotals();
    const orderId = `#MF-${Math.floor(1000 + Math.random() * 9000)}`;
    const now = new Date();
    const createdAtLabel = now.toLocaleString('uz-UZ', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const orderPayload = {
      orderId,
      customerName: name,
      customerPhone: phone,
      customerAddress: address,
      paymentMethod,
      customerNote,
      items: state.cart.map((item) => ({ ...item })),
      total,
      createdAtLabel,
    };

    state.isSubmitting = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Telegramga yuborilmoqda...';
    }

    try {
      await sendOrderToTelegramChannel(orderPayload);

      state.orders.unshift(orderPayload);
      saveJson(ORDERS_STORAGE_KEY, state.orders);
      renderOrderHistory();

      state.cart = [];
      saveJson(CART_STORAGE_KEY, state.cart);
      form.reset();

      const successIdEl = document.getElementById('success-order-id');
      const successTotalEl = document.getElementById('success-order-total');
      if (successIdEl) successIdEl.textContent = orderId;
      if (successTotalEl) successTotalEl.textContent = formatPriceUZS(total);

      document.getElementById('order-success-view')?.classList.remove('hidden');
      renderCart();
      showToast(`${orderId} buyurtma Telegram kanalga yuborildi!`);
    } catch (err) {
      showCheckoutFeedback(
        `Telegram kanalga yuborishda xatolik: ${err?.message || "Internet aloqasini tekshiring."}`,
      );
    } finally {
      state.isSubmitting = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Telegram orqali buyurtma berish';
      }
    }
  });
}

/* ==================== BOOTSTRAP ==================== */

document.addEventListener('DOMContentLoaded', () => {
  initStudio();
  bindCatalogFilters();
  renderCatalog();
  bindCartAndCheckout();
  renderCart();
  renderOrderHistory();
});
