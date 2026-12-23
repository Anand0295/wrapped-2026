import './style.css';
import { INK_PRESETS, PROMPTS } from './prompts';
import {
  exportReceiptPng,
  formatReceiptRows,
  getPaperTextureUrl,
  renderBarcodeSvg,
} from './receiptRenderer';
import { startSkyShader } from './sky';
import { createInitialState, encodeSharedState, saveState } from './state';
import { renderDitheredPhoto, renderDitheredSticker, STICKERS } from './stickers';
import type { AppState, PlacedSticker } from './types';

const skyCanvas = document.getElementById('sky') as HTMLCanvasElement;
startSkyShader(skyCanvas);

const appEl = document.getElementById('app') as HTMLDivElement;

let state: AppState = createInitialState();
let promptIdx = computeInitialPromptIndex(state);
let editingKey: keyof AppState['answers'] | null = null;
let selectedStickerId: string | null = null;
let loadedPhotoImg: HTMLImageElement | null = null;

if (state.photoDataUrl) {
  const img = new Image();
  img.onload = () => {
    loadedPhotoImg = img;
    render();
  };
  img.src = state.photoDataUrl;
}

function computeInitialPromptIndex(s: AppState): number {
  for (let i = 0; i < PROMPTS.length; i++) {
    if (!s.answers[PROMPTS[i].key]) return i;
  }
  return PROMPTS.length;
}

function setInk(hex: string) {
  state.ink = hex;
  document.documentElement.style.setProperty('--rink', hex);
  saveState(state);
}

setInk(state.ink);

function showToast(msg: string) {
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

function buildReceiptHtml(interactive: boolean): string {
  const custName = (state.answers.name || 'GUEST').trim().toUpperCase();
  const custHandle = (state.answers.handle || '@2026').trim().toUpperCase();
  const rows = formatReceiptRows(state);
  const seed = custName + custHandle + state.answers.topSong;

  const stickerHtml = state.stickers
    .map((st) => {
      const sel = interactive && st.id === selectedStickerId ? 'selected' : '';
      return `
        <div class="placed-sticker ${sel}" data-id="${st.id}"
          style="left:${st.x}%;top:${st.y}%;width:${st.size}px;height:${st.size}px;transform:translate(-50%,-50%) rotate(${st.rotation}deg)">
          <canvas data-sticker-id="${st.stickerId}" width="128" height="128"></canvas>
          <button class="sticker-del" type="button" aria-label="Remove sticker">×</button>
          <button class="sticker-resize" type="button" aria-label="Resize sticker">⤢</button>
        </div>`;
    })
    .join('');

  return `
    <div id="receipt" style="background-image:url('${getPaperTextureUrl()}')">
      <div class="r-head">
        <div class="r-tag">*** YEAR IN REVIEW ***</div>
        <h2 class="r-title">2026<br/>WRAPPED</h2>
        <div class="r-meta">
          JAN 01 - DEC 31 2026<br/>
          CUSTOMER: ${escapeHtml(custName)} · ${escapeHtml(custHandle)}
        </div>
      </div>
      ${loadedPhotoImg ? '<div class="r-photo-wrap" id="r-photo-wrap"></div>' : ''}
      <hr class="r-rule"/>
      <div class="r-row"><span>ITEM</span><span>VALUE</span></div>
      <hr class="r-rule"/>
      ${rows
        .map(
          (r) =>
            `<div class="r-row"><span>${r.label}</span><span class="val">${escapeHtml(r.value)}</span></div>`
        )
        .join('')}
      <hr class="r-rule"/>
      <div class="r-row"><span>SUBTOTAL</span><span class="val">365 DAYS</span></div>
      <div class="r-row"><span>TAX</span><span class="val">29.2 DAYS</span></div>
      <div class="r-row rating"><span>RATING</span><span class="val">${escapeHtml(
        (state.answers.rating || '10/10').trim().toUpperCase()
      )}</span></div>
      <hr class="r-rule"/>
      <div class="r-row"><span>NEXT YEAR</span><span class="val">${escapeHtml(
        (state.answers.nextYear || 'MORE JOY').trim().toUpperCase()
      )}</span></div>
      <hr class="r-rule"/>
      <div class="r-thanks">THANK YOU, SEE YOU IN 2027</div>
      ${renderBarcodeSvg(seed)}
      <div class="r-credit">INSPIRED BY @CATHERINEE.MD</div>
      ${stickerHtml}
      <div class="r-back">
        <div class="r-tag">*** 2026 WRAPPED ***</div>
        <div style="font-size:16px;font-weight:700">YEARLY RECEIPT</div>
        <div style="font-size:11px;opacity:0.85">hope your year was amazing ♡</div>
        <div style="font-size:10px;margin-top:14px">INSPIRED BY @CATHERINEE.MD</div>
      </div>
    </div>
  `;
}

function hydrateReceiptCanvases(root: HTMLElement) {
  const photoWrap = root.querySelector('#r-photo-wrap');
  if (photoWrap && loadedPhotoImg) {
    photoWrap.innerHTML = '';
    photoWrap.appendChild(renderDitheredPhoto(loadedPhotoImg, state.ink, 240));
  }

  root.querySelectorAll<HTMLCanvasElement>('.placed-sticker canvas').forEach((canvas) => {
    const id = canvas.dataset.stickerId;
    const def = STICKERS.find((s) => s.id === id);
    if (!def) return;
    const rendered = renderDitheredSticker(def, state.ink, 128);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(rendered, 0, 0, canvas.width, canvas.height);
    }
  });
}

function render() {
  saveState(state);
  if (state.stage === 'landing') renderLanding();
  else if (state.stage === 'chat') renderChat();
  else if (state.stage === 'printing') renderPrinting();
  else if (state.stage === 'studio') renderStudio();
  else renderView();
}

function renderLanding() {
  appEl.innerHTML = `
    <main class="landing">
      <div class="landing-hero">
        <h1 class="landing-title">2026 Wrapped</h1>
        <p class="landing-sub">Turn 2026 into a receipt. Decorate with stickers.</p>
        <button id="start-btn" class="sketch" type="button">Let’s go →</button>
      </div>
      <div class="folder-stage">
        <div class="mini-sample left">
          <strong>2026 WRAPPED</strong><br/>CUSTOMER: ANAND<br/>TOP SONG: LUTHER<br/>RATING: 9/10
        </div>
        <div class="mini-sample mid">
          <strong>2026 WRAPPED</strong><br/>CUSTOMER: CATHERINE<br/>TOP DRINK: MOLLY TEA<br/>RATING: 10/10
        </div>
        <div class="mini-sample right">
          <strong>2026 WRAPPED</strong><br/>CUSTOMER: ALEX<br/>BIGGEST WIN: SHIPPED<br/>NEXT YEAR: SLEEP
        </div>
        <div class="folder-front">
          <div class="folder-tab"></div>
          <div class="folder-clip"></div>
          <div class="folder-label">YEARLY RECEIPT</div>
        </div>
      </div>
      <div class="landing-credit">
        Inspired by <a href="https://www.instagram.com/catherinee.md/" target="_blank" rel="noreferrer">@catherinee.md</a>
      </div>
    </main>
  `;

  document.getElementById('start-btn')?.addEventListener('click', () => {
    state.stage = 'chat';
    render();
  });
}

function renderChat() {
  const answeredCount = PROMPTS.slice(2).filter((p) => state.answers[p.key].trim()).length;
  const activePrompt = editingKey
    ? PROMPTS.find((p) => p.key === editingKey) ?? null
    : promptIdx < PROMPTS.length
      ? PROMPTS[promptIdx]
      : null;

  const historyHtml: string[] = [];
  for (let i = 0; i < PROMPTS.length; i++) {
    const p = PROMPTS[i];
    const val = state.answers[p.key];
    if (i > promptIdx && !val) break;

    historyHtml.push(`
      <div class="msg-row bot">
        <span class="msg-badge">${p.badge}</span>
        <div class="bubble bot">${p.question}</div>
      </div>
    `);

    if (val && editingKey !== p.key) {
      historyHtml.push(`
        <div class="msg-row user">
          <button class="bubble user" type="button" data-edit-key="${p.key}">
            ${escapeHtml(val)}
            <span class="tap-edit">Tap to change</span>
          </button>
        </div>
      `);
    }
  }

  const isDone = !activePrompt;
  if (isDone) {
    const displayName = state.answers.name.trim() || 'Friend';
    historyHtml.push(`
      <div class="msg-row bot">
        <span class="msg-badge">✦</span>
        <div class="bubble bot">${escapeHtml(displayName)}, your year, itemised.</div>
      </div>
    `);
  }

  const miniLines = PROMPTS.slice(2)
    .filter((p) => state.answers[p.key].trim())
    .map(
      (p) =>
        `<div class="printer-line"><span>${p.receiptLabel}</span><span>${escapeHtml(
          state.answers[p.key].trim().toUpperCase().slice(0, 14)
        )}</span></div>`
    )
    .join('');

  appEl.innerHTML = `
    <div class="chat-screen">
      <div class="phone-frame">
        <div class="phone-header">
          <button class="hdr-btn" id="chat-back" type="button">Back</button>
          <div class="hdr-center">
            <div class="hdr-title">Yearly Receipt</div>
            <div class="hdr-sub">2026 · ${answeredCount} of 9 lines</div>
          </div>
          <button class="hdr-btn" id="chat-reset" type="button">Reset</button>
        </div>

        <div class="chat-log" id="chat-log">
          ${historyHtml.join('')}
        </div>

        <div class="chat-footer">
          ${
            activePrompt
              ? `
                <div class="chips-row">
                  ${(activePrompt.chips ?? [])
                    .map((c) => `<button class="chip" type="button" data-chip="${escapeHtml(c)}">${escapeHtml(c)}</button>`)
                    .join('')}
                  <button class="chip skip" type="button" id="skip-btn">skip</button>
                </div>
                <form class="composer" id="chat-form">
                  <input id="chat-input" type="text" placeholder="${activePrompt.placeholder}" autocomplete="off" />
                  <button class="send-btn" type="submit" aria-label="Send">↑</button>
                </form>
              `
              : `
                <div style="display:flex;justify-content:center;padding:6px 0">
                  <button id="print-btn" class="sketch" type="button">Print receipt →</button>
                </div>
              `
          }
        </div>
      </div>

      <aside class="mini-printer" aria-label="Live receipt preview">
        <div class="printer-slot"></div>
        <div class="printer-paper">
          <div style="text-align:center;font-weight:700;margin-bottom:4px">2026 WRAPPED</div>
          ${miniLines || '<div style="opacity:0.5;text-align:center;margin-top:24px">waiting for lines...</div>'}
        </div>
      </aside>
    </div>
  `;

  const log = document.getElementById('chat-log');
  if (log) log.scrollTop = log.scrollHeight;

  const input = document.getElementById('chat-input') as HTMLInputElement | null;
  if (input) {
    if (editingKey) input.value = state.answers[editingKey];
    input.focus();
  }

  document.getElementById('chat-back')?.addEventListener('click', () => {
    state.stage = 'landing';
    render();
  });

  document.getElementById('chat-reset')?.addEventListener('click', () => {
    Object.keys(state.answers).forEach((k) => {
      state.answers[k as keyof AppState['answers']] = '';
    });
    promptIdx = 0;
    editingKey = null;
    render();
  });

  document.querySelectorAll<HTMLElement>('[data-edit-key]').forEach((btn) => {
    btn.addEventListener('click', () => {
      editingKey = btn.dataset.editKey as keyof AppState['answers'];
      render();
    });
  });

  const submitAnswer = (val: string) => {
    if (!activePrompt) return;
    state.answers[activePrompt.key] = val.trim() || '—';
    if (editingKey) {
      editingKey = null;
    } else {
      promptIdx = Math.min(PROMPTS.length, promptIdx + 1);
    }
    render();
  };

  document.getElementById('chat-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    submitAnswer(input?.value ?? '');
  });

  document.querySelectorAll<HTMLElement>('[data-chip]').forEach((btn) => {
    btn.addEventListener('click', () => {
      submitAnswer(btn.dataset.chip ?? '');
    });
  });

  document.getElementById('skip-btn')?.addEventListener('click', () => {
    submitAnswer('—');
  });

  document.getElementById('print-btn')?.addEventListener('click', () => {
    state.stage = 'printing';
    render();
  });
}

function renderPrinting() {
  appEl.innerHTML = `
    <div class="printing-screen">
      <div class="printer-head"><div class="printer-mouth"></div></div>
      <div class="printing-clip">
        <div class="printing-slide">${buildReceiptHtml(false)}</div>
      </div>
      <div class="printing-label">Printing…</div>
    </div>
  `;
  hydrateReceiptCanvases(appEl);

  setTimeout(() => {
    state.stage = 'studio';
    render();
  }, 1750);
}

function renderStudio() {
  appEl.innerHTML = `
    <section id="out">
      <aside id="rail">
        <h2 class="rail-heading">Decorate</h2>
        <div>
          <div class="rail-section-label">PHOTO</div>
          <label class="photo-btn">
            <span>${loadedPhotoImg ? 'Change photo' : 'Add your photo'}</span>
            <span class="opt">optional</span>
            <input id="photo-input" type="file" accept="image/*" hidden />
          </label>
        </div>

        <div>
          <div class="rail-section-label">INK</div>
          <div class="ink-row">
            ${INK_PRESETS.map(
              (p) => `
              <button
                class="ink-swatch ${state.ink.toLowerCase() === p.color.toLowerCase() ? 'active' : ''}"
                type="button"
                title="${p.name}"
                data-ink="${p.color}"
                style="background:${p.color}"
              ></button>`
            ).join('')}
            <label class="ink-custom" title="Pick any colour">
              <input id="custom-ink" type="color" value="${state.ink}" />
            </label>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;flex:1;min-height:0">
          <div class="rail-section-label">STICKERS</div>
          <div class="stickers-grid" id="stickers-grid">
            ${STICKERS.map(
              (s) =>
                `<button class="sticker-thumb" type="button" title="${s.label}" data-add-sticker="${s.id}"></button>`
            ).join('')}
          </div>
        </div>
      </aside>

      <div class="studio-right">
        <div id="stage">
          <div id="shot">${buildReceiptHtml(true)}</div>
        </div>

        <div class="actions-row">
          <button id="edit-answers-btn" class="sketch" type="button">Edit answers</button>
          <button id="view-receipt-btn" class="sketch" type="button">View receipt</button>
          <button id="save-image-btn" class="sketch" type="button">Save image</button>
        </div>
      </div>
    </section>
  `;

  hydrateReceiptCanvases(appEl);

  // Hydrate sticker rail thumbnails
  document.querySelectorAll<HTMLElement>('[data-add-sticker]').forEach((btn) => {
    const id = btn.dataset.addSticker;
    const def = STICKERS.find((s) => s.id === id);
    if (!def) return;
    btn.appendChild(renderDitheredSticker(def, state.ink, 84));
    btn.addEventListener('click', () => {
      const newSticker: PlacedSticker = {
        id: `${id}-${Date.now()}`,
        stickerId: def.id,
        x: 35 + Math.random() * 35,
        y: 28 + Math.random() * 44,
        size: 86,
        rotation: Math.round((Math.random() - 0.5) * 26),
      };
      state.stickers.push(newSticker);
      selectedStickerId = newSticker.id;
      render();
    });
  });

  // Photo upload
  document.getElementById('photo-input')?.addEventListener('change', (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      state.photoDataUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        loadedPhotoImg = img;
        render();
      };
      img.src = state.photoDataUrl;
    };
    reader.readAsDataURL(file);
  });

  // Ink swatches
  document.querySelectorAll<HTMLElement>('[data-ink]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setInk(btn.dataset.ink || '#2a4fa6');
      render();
    });
  });

  document.getElementById('custom-ink')?.addEventListener('input', (e) => {
    setInk((e.target as HTMLInputElement).value);
    render();
  });

  // Sticker drag / resize / delete
  wireStickerInteractions();

  document.getElementById('edit-answers-btn')?.addEventListener('click', () => {
    state.stage = 'chat';
    render();
  });

  document.getElementById('view-receipt-btn')?.addEventListener('click', () => {
    selectedStickerId = null;
    state.stage = 'view';
    render();
  });

  document.getElementById('save-image-btn')?.addEventListener('click', async () => {
    await exportReceiptPng(state, loadedPhotoImg);
    showToast('Saved to your downloads');
  });
}

function wireStickerInteractions() {
  const receipt = document.getElementById('receipt');
  if (!receipt) return;

  receipt.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('.placed-sticker') === null) {
      if (selectedStickerId) {
        selectedStickerId = null;
        render();
      }
    }
  });

  receipt.querySelectorAll<HTMLElement>('.placed-sticker').forEach((el) => {
    const id = el.dataset.id;
    const st = state.stickers.find((s) => s.id === id);
    if (!st) return;

    el.querySelector('.sticker-del')?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      state.stickers = state.stickers.filter((s) => s.id !== id);
      selectedStickerId = null;
      render();
    });

    el.querySelector('.sticker-resize')?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const ev = e as PointerEvent;
      const startX = ev.clientX;
      const startSize = st.size;
      const onMove = (m: PointerEvent) => {
        st.size = Math.max(40, Math.min(180, startSize + (m.clientX - startX)));
        el.style.width = `${st.size}px`;
        el.style.height = `${st.size}px`;
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        saveState(state);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (selectedStickerId !== st.id) {
        selectedStickerId = st.id;
        receipt.querySelectorAll('.placed-sticker').forEach((n) => n.classList.remove('selected'));
        el.classList.add('selected');
      }
      const ev = e as PointerEvent;
      const rect = receipt.getBoundingClientRect();
      const startX = ev.clientX;
      const startY = ev.clientY;
      const origX = st.x;
      const origY = st.y;

      const onMove = (m: PointerEvent) => {
        const dx = ((m.clientX - startX) / rect.width) * 100;
        const dy = ((m.clientY - startY) / rect.height) * 100;
        st.x = Math.max(5, Math.min(95, origX + dx));
        st.y = Math.max(5, Math.min(95, origY + dy));
        el.style.left = `${st.x}%`;
        el.style.top = `${st.y}%`;
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        saveState(state);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  });
}

function renderView() {
  appEl.innerHTML = `
    <div class="view-screen">
      <button class="close-view" id="close-view" type="button" aria-label="Close">×</button>
      <div class="view-hint">hover to tilt · drag to spin it round</div>
      <div id="stage">
        <div id="shot">${buildReceiptHtml(false)}</div>
      </div>
      <div class="actions-row">
        <button id="share-btn" class="sketch" type="button">Share</button>
        <button id="view-save-btn" class="sketch" type="button">Save image</button>
      </div>
    </div>
  `;

  hydrateReceiptCanvases(appEl);

  const shot = document.getElementById('shot') as HTMLElement | null;
  let rotY = 0;
  let rotX = 0;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  if (shot) {
    const applyTransform = () => {
      shot.style.transform = `rotateX(${rotX}deg) rotateY(${rotY}deg)`;
    };

    shot.addEventListener('pointerdown', (e) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    });

    window.addEventListener('pointermove', (e) => {
      if (!dragging) {
        const rect = shot.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const tx = Math.max(-10, Math.min(10, ((e.clientY - cy) / 260) * -8));
        const ty = Math.max(-12, Math.min(12, ((e.clientX - cx) / 260) * 10));
        shot.style.transform = `rotateX(${rotX + tx}deg) rotateY(${rotY + ty}deg)`;
        return;
      }
      rotY += (e.clientX - lastX) * 0.65;
      rotX = Math.max(-28, Math.min(28, rotX - (e.clientY - lastY) * 0.35));
      lastX = e.clientX;
      lastY = e.clientY;
      applyTransform();
    });

    window.addEventListener('pointerup', () => {
      dragging = false;
    });
  }

  document.getElementById('close-view')?.addEventListener('click', () => {
    state.stage = 'studio';
    render();
  });

  document.getElementById('share-btn')?.addEventListener('click', async () => {
    const token = encodeSharedState(state);
    const url = `${window.location.origin}${window.location.pathname}?s=${token}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast('Link copied');
    } catch {
      showToast('Copy URL from address bar');
      window.history.replaceState(null, '', `?s=${token}`);
    }
  });

  document.getElementById('view-save-btn')?.addEventListener('click', async () => {
    await exportReceiptPng(state, loadedPhotoImg);
    showToast('Saved to your downloads');
  });
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

render();
