(() => {
  'use strict';

  const doc = document;
  const root = doc.documentElement;
  const $ = (s, r = doc) => r.querySelector(s);
  const $$ = (s, r = doc) => [...r.querySelectorAll(s)];

  const appRoot = $('#app-root');
  const overlay = $('#matrix-overlay');
  const canvas = $('#matrix-canvas');
  const card = $('#matrix-card');
  const modeCss = $('#mode-css');
  const gfontsLink = $('#mode-gfonts');
  const faLink = $('#mode-fa');

  let activeMode = root.dataset.mode === 'dev' ? 'dev' : 'simple';
  let modeAbort = null;
  let isTransitioning = false;

  // ── Shared Utilities ──────────────────────────────────────────────────────
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const showToast = (msg) => {
    const el = $('#toast', appRoot);
    if (!el) return;
    el.textContent = msg;
    if ('hidden' in el && el.classList.contains('toast') && activeMode === 'dev') {
      el.hidden = false;
      clearTimeout(el._t);
      el._t = setTimeout(() => { el.hidden = true; }, 2200);
    } else {
      el.classList.add('show');
      clearTimeout(el._t);
      el._t = setTimeout(() => el.classList.remove('show'), 2400);
    }
  };

  const copyText = (txt, msg) => {
    if (!txt || !navigator.clipboard) return;
    navigator.clipboard.writeText(txt).then(() => showToast(msg)).catch(() => {});
  };

  // ── Shared MarkItDown Engine ──────────────────────────────────────────────
  const mdTable = (rows) => {
    if (!rows.length) return '';
    const r = (a) => `| ${a.map((c) => c.replace(/\|/g, '\\|')).join(' | ')} |`;
    return [r(rows[0]), r(rows[0].map(() => '---')), ...rows.slice(1).map(r)].join('\n');
  };

  const csvToMd = (txt) => mdTable(
    txt.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((line) => {
      const cells = [];
      let cur = '', q = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') (q && line[i + 1] === '"') ? (cur += '"', i++) : (q = !q);
        else if (ch === ',' && !q) (cells.push(cur.trim()), cur = '');
        else cur += ch;
      }
      return [...cells, cur.trim()];
    })
  );

  const WRAP = { strong: '**', b: '**', em: '*', i: '*' };
  const nodeToMd = (n) => {
    if (n.nodeType === 3) return n.textContent.replace(/\s+/g, ' ');
    if (n.nodeType !== 1) return '';
    const t = n.tagName.toLowerCase();
    if (t === 'script' || t === 'style') return '';
    if (t === 'br') return '\n';
    if (t === 'code') return `\`${n.textContent.trim()}\``;
    if (t === 'pre') return `\`\`\`\n${n.textContent.trim()}\n\`\`\`\n\n`;
    if (t === 'table') return mdTable([...n.querySelectorAll('tr')].map((tr) => [...tr.children].map((td) => td.textContent.trim()))) + '\n\n';
    if (t === 'ul' || t === 'ol') return `${[...n.children].map((li, i) => `${t === 'ol' ? `${i + 1}.` : '-'} ${nodeToMd(li).trim()}`).join('\n')}\n\n`;
    const s = [...n.childNodes].map(nodeToMd).join('').trim();
    if (WRAP[t]) return `${WRAP[t]}${s}${WRAP[t]}`;
    if (/^h[1-3]$/.test(t)) return `${'#'.repeat(+t[1])} ${s}\n\n`;
    if (t === 'p') return `${s}\n\n`;
    if (t === 'blockquote') return `> ${s.replace(/\n+/g, '\n> ')}\n\n`;
    if (t === 'a') return `[${s}](${n.getAttribute('href') || '#'})`;
    return s ? `${s} ` : '';
  };

  const toMarkdown = (txt, name = '') => {
    const s = txt.trim();
    if (!s) return '';
    const ext = name.split('.').pop().toLowerCase();
    if (ext === 'md' || ext === 'txt') return s;
    if (ext === 'json' || ((s[0] === '{' || s[0] === '[') && '}]'.includes(s.at(-1)))) {
      try { return `\`\`\`json\n${JSON.stringify(JSON.parse(s), null, 2)}\n\`\`\``; } catch {}
    }
    const ls = s.split(/\r?\n/).filter((l) => l.trim());
    if (ext === 'csv' || (ls.length >= 2 && !s.includes('<') && !/^[#*\->]/.test(s) && ls[0].includes(',') && ls.slice(0, 3).every((l) => l.split(',').length === ls[0].split(',').length))) {
      return csvToMd(s);
    }
    if (/<[a-z][\s\S]*>/i.test(s)) {
      return [...new DOMParser().parseFromString(s, 'text/html').body.childNodes].map(nodeToMd).join('').replace(/\n{3,}/g, '\n\n').trim();
    }
    return s;
  };

  const renderMarkdownPreview = (src) => {
    const fmt = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>');
    let h = '', ul = false, tb = false, pre = false, buf = [];
    const end = () => { if (ul) (h += '</ul>', ul = false); if (tb) (h += '</tbody></table>', tb = false); };
    for (const l of src.split(/\r?\n/)) {
      if (l.startsWith('```')) { end(); pre ? (pre = false, h += `<pre><code>${esc(buf.join('\n'))}</code></pre>`) : (pre = true, buf = []); continue; }
      if (pre) { buf.push(l); continue; }
      if (!l.trim()) { end(); continue; }
      if (/^#{1,3} /.test(l)) { end(); const n = l.indexOf(' '); h += `<h${n}>${fmt(l.slice(n + 1))}</h${n}>`; }
      else if (l.startsWith('> ')) { end(); h += `<blockquote><p>${fmt(l.slice(2))}</p></blockquote>`; }
      else if (/^[-*] /.test(l)) { if (tb) (h += '</tbody></table>', tb = false); if (!ul) (h += '<ul>', ul = true); h += `<li>${fmt(l.slice(2))}</li>`; }
      else if (l.startsWith('|') && l.endsWith('|')) {
        if (ul) (h += '</ul>', ul = false);
        const cs = l.slice(1, -1).split('|').map((c) => c.trim());
        if (cs.every((c) => /^:?-{2,}:?$/.test(c))) continue;
        tb ? (h += `<tr>${cs.map((c) => `<td>${fmt(c)}</td>`).join('')}</tr>`) : (tb = true, h += `<table><thead><tr>${cs.map((c) => `<th>${fmt(c)}</th>`).join('')}</tr></thead><tbody>`);
      } else { end(); h += `<p>${fmt(l)}</p>`; }
    }
    end();
    return (pre ? `${h}<pre><code>${esc(buf.join('\n'))}</code></pre>` : h) || '<p>Waiting for input...</p>';
  };

  const bindMarkItDown = (signal, presets) => {
    const labIn = $('#lab-input', appRoot);
    const labOut = $('#lab-output', appRoot);
    const labPrev = $('#lab-preview', appRoot);
    const labDrop = $('#lab-dropzone', appRoot);
    const labFile = $('#lab-file', appRoot);
    const labStats = $('#lab-stats', appRoot);
    const labSrc = $('#lab-source-name', appRoot);
    const pBtns = $$('[data-lab-preset]', appRoot);
    const vBtns = $$('[data-lab-view]', appRoot);
    if (!labIn) return;

    let md = '';
    const syncStats = (inB) => {
      if (!labStats) return;
      const outB = new Blob([md]).size;
      const tok = Math.max(1, Math.round(md.length / 4));
      labStats.textContent = `${inB} B -> ${outB} B md (~${tok} tok)`;
    };
    const refresh = () => {
      md = toMarkdown(labIn.value, labSrc?.textContent || '');
      labOut.textContent = md || '// waiting for input';
      labPrev.innerHTML = renderMarkdownPreview(md);
      syncStats(new Blob([labIn.value]).size);
    };
    const loadBtn = (btn) => {
      if (!btn) return;
      const key = btn.dataset.labPreset;
      const p = presets?.[key];
      if (labSrc) labSrc.textContent = btn.dataset.name || p?.[0] || 'sample';
      labIn.value = btn.dataset.sample || p?.[1] || '';
      pBtns.forEach((b) => b.classList.toggle('active', b === btn));
      refresh();
    };
    const setView = (m) => {
      vBtns.forEach((b) => b.classList.toggle('active', b.dataset.labView === m));
      if (labOut && labPrev) { labOut.hidden = m !== 'raw'; labPrev.hidden = m !== 'preview'; }
    };
    const handleFile = async (f) => {
      if (!f) return;
      const ext = f.name.split('.').pop().toLowerCase();
      if (labSrc) labSrc.textContent = f.name;
      pBtns.forEach((b) => b.classList.remove('active'));
      if (['html', 'htm', 'csv', 'json', 'txt', 'md', 'xml', 'svg'].includes(ext)) {
        labIn.value = await f.text();
        refresh();
        return showToast(`Converted ${f.name}`);
      }
      try {
        const fd = new FormData();
        fd.append('file', f);
        const r = await fetch('/markitdown/api/convert', { method: 'POST', body: fd });
        if (!r.ok) throw 0;
        md = (await r.json()).markdown || '';
        labIn.value = `[Uploaded: ${f.name} (${f.size} B)]`;
        labOut.textContent = md;
        labPrev.innerHTML = renderMarkdownPreview(md);
        syncStats(f.size);
        showToast(`Converted via /markitdown/`);
      } catch {
        labIn.value = `<!-- Binary: ${f.name} (${f.size} B). /markitdown/ backend not deployed yet; drop .html, .csv, .json, or .txt to test locally. -->`;
        refresh();
        showToast('Binary parser activates on /markitdown/ deploy');
      }
    };

    labIn.addEventListener('input', () => {
      pBtns.forEach((b) => b.classList.remove('active'));
      if (labSrc) labSrc.textContent = 'custom-input';
      refresh();
    }, { signal });

    pBtns.forEach((b) => b.addEventListener('click', () => loadBtn(b), { signal }));
    vBtns.forEach((b) => b.addEventListener('click', () => setView(b.dataset.labView), { signal }));

    if (labDrop) {
      ['dragenter', 'dragover'].forEach((ev) => labDrop.addEventListener(ev, (e) => { e.preventDefault(); labDrop.classList.add('dragover'); }, { signal }));
      ['dragleave', 'drop'].forEach((ev) => labDrop.addEventListener(ev, (e) => { e.preventDefault(); labDrop.classList.remove('dragover'); }, { signal }));
      labDrop.addEventListener('drop', (e) => e.dataTransfer?.files[0] && handleFile(e.dataTransfer.files[0]), { signal });
    }
    labFile?.addEventListener('change', (e) => e.target.files[0] && handleFile(e.target.files[0]), { signal });
    $('#lab-copy-btn', appRoot)?.addEventListener('click', () => copyText(md, 'Markdown copied to clipboard'), { signal });

    loadBtn(pBtns[0]);
    setView('raw');
  };

  // ── Matrix Digital-Rain Canvas + 2s Forced Loading Screen ─────────────────
  const startMatrixRain = () => {
    if (!canvas) return () => {};
    const ctx = canvas.getContext('2d');
    const glyphs = '01DEADSHOTANK@VNIC-MAIN:/$#<>[]{}アイウエオカキクケコサシスセソ';
    const fontSize = 14;
    let width = 0, height = 0, drops = [], rafId = 0, lastDraw = 0;

    const resize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
      const cols = Math.max(1, Math.floor(width / fontSize));
      const old = drops;
      drops = Array.from({ length: cols }, (_, i) => old[i] ?? Math.floor(Math.random() * -30));
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });
    ctx.fillStyle = '#030604';
    ctx.fillRect(0, 0, width, height);

    const tick = (now) => {
      rafId = requestAnimationFrame(tick);
      if (now - lastDraw < 34) return;
      lastDraw = now;

      ctx.fillStyle = 'rgba(3, 6, 4, 0.14)';
      ctx.fillRect(0, 0, width, height);
      ctx.font = `${fontSize}px "IBM Plex Mono", ui-monospace, monospace`;

      for (let i = 0; i < drops.length; i++) {
        const y = drops[i] * fontSize;
        if (y >= 0 && y < height + fontSize) {
          const ch = glyphs[(Math.random() * glyphs.length) | 0];
          const x = i * fontSize;
          ctx.fillStyle = '#eafff0';
          ctx.fillText(ch, x, y);
          if (y - fontSize >= 0) {
            ctx.fillStyle = Math.random() > 0.25 ? '#22c55e' : '#4ade80';
            ctx.fillText(glyphs[(Math.random() * glyphs.length) | 0], x, y - fontSize);
          }
        }
        if (y > height && Math.random() > 0.968) drops[i] = 0;
        else drops[i]++;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  };

  const renderLoaderCard = (target) => {
    if (!card) return;
    card.dataset.target = target;
    if (target === 'dev') {
      card.innerHTML =
        '<span class="ml-badge">Developer Mode</span>' +
        '<div class="ml-title">deadshotank@vnic-main:~$ switch --mode=dev</div>' +
        '<div class="ml-logs">' +
        '  <div class="ml-log-line" id="ml-l1">[0.00s] loading IBM Plex Mono + Newsreader...</div>' +
        '  <div class="ml-log-line" id="ml-l2" hidden>[0.65s] mounting DEADSHOTANK(1) man pages &amp; pixel icons...</div>' +
        '  <div class="ml-log-line" id="ml-l3" hidden>[1.30s] wiring /markitdown/ hook &amp; Ctrl+K prompt...</div>' +
        '  <div class="ml-log-line done" id="ml-l4" hidden>[2.00s] shell ready.</div>' +
        '</div>' +
        '<div class="ml-bar-track"><div class="ml-bar-fill" id="ml-fill"></div></div>' +
        '<div class="ml-foot"><span>matrix transition</span><span id="ml-pct">0.0s / 2.0s</span></div>';
    } else {
      card.innerHTML =
        '<span class="ml-badge">User Friendly Mode</span>' +
        '<div class="ml-title">Simple Mode</div>' +
        '<div class="ml-sub">Loading visual portfolio, MarkItDown studio &amp; channels...</div>' +
        '<div class="ml-bar-track"><div class="ml-bar-fill" id="ml-fill"></div></div>' +
        '<div class="ml-foot"><span>Preparing interface</span><span id="ml-pct">0%</span></div>';
    }
  };

  const runMatrixTransition = (targetMode, { swap = false } = {}) => {
    if (isTransitioning || !overlay) return;
    isTransitioning = true;
    renderLoaderCard(targetMode);
    overlay.hidden = false;
    requestAnimationFrame(() => overlay.classList.add('active'));

    const stopRain = startMatrixRain();
    const fill = $('#ml-fill', card);
    const pct = $('#ml-pct', card);
    const l2 = $('#ml-l2', card);
    const l3 = $('#ml-l3', card);
    const l4 = $('#ml-l4', card);
    const DURATION = 2000;
    const t0 = performance.now();
    let swapped = !swap;

    const frame = (now) => {
      const elapsed = now - t0;
      const ratio = Math.min(1, elapsed / DURATION);
      if (fill) fill.style.width = `${(ratio * 100).toFixed(1)}%`;

      if (targetMode === 'dev') {
        if (pct) pct.textContent = `${(ratio * 2).toFixed(1)}s / 2.0s`;
        if (elapsed >= 620 && l2) l2.hidden = false;
        if (elapsed >= 1250 && l3) l3.hidden = false;
        if (elapsed >= 1820 && l4) l4.hidden = false;
      } else if (pct) {
        pct.textContent = `${Math.round(ratio * 100)}%`;
      }

      if (!swapped && elapsed >= 380) {
        swapped = true;
        mountMode(targetMode, true);
      }

      if (ratio < 1) {
        requestAnimationFrame(frame);
      } else {
        overlay.classList.remove('active');
        setTimeout(() => {
          stopRain();
          overlay.hidden = true;
          isTransitioning = false;
        }, 230);
      }
    };

    requestAnimationFrame(frame);
  };

  // ── Simple Mode (User Friendly Mode) Initializer ──────────────────────────
  const SIMPLE_PRESETS = {
    invoice: ['invoice-oci-sample.html', '<h1>Cloud Infrastructure Summary</h1>\n<p>Prepared for <strong>Aftab Hossain</strong> (<code>vnic-main</code>) — Oracle Cloud Always-Free ARM.</p>\n<table><thead><tr><th>Service</th><th>Route</th><th>Status</th></tr></thead><tbody><tr><td>Portfolio</td><td>/</td><td>TLS 1.3 Active</td></tr><tr><td>Vaultwarden</td><td>/vault/</td><td>Docker :8080</td></tr><tr><td>MarkItDown</td><td>/markitdown/</td><td>Staging Hook Ready</td></tr></tbody></table>'],
    csv: ['benchmarks.csv', 'Component,Engine,Payload_KB,Markdown_KB,Latency_ms\nHTML Parser,Client DOM,18.4,2.1,3\nCSV Matrix,Table Emitter,12.0,1.8,2\nPDF / DOCX,MarkItDown Server,840.0,6.4,190'],
    notes: ['cse-lecture-notes.html', '<h2>Systems Architecture Notes</h2>\n<ul><li><strong>Rate limiting:</strong> Enforce <code>client_max_body_size 25M;</code> on file conversion routes.</li><li><strong>Isolation:</strong> Run MarkItDown workers inside an unprivileged container.</li></ul>\n<blockquote>"Simple infrastructure scales further than clever complexity."</blockquote>']
  };

  function initSimple(signal) {
    const nav = $('.site-nav', appRoot);
    if (nav) {
      const syncNav = () => nav.classList.toggle('scrolled', window.scrollY > 24);
      window.addEventListener('scroll', syncNav, { passive: true, signal });
      syncNav();
    }

    const mBtn = $('#mobile-menu-btn', appRoot);
    const mDraw = $('#mobile-drawer', appRoot);
    if (mBtn && mDraw) {
      mBtn.addEventListener('click', () => {
        const open = mDraw.classList.toggle('open');
        mBtn.setAttribute('aria-expanded', String(open));
      }, { signal });
      $$('a, button', mDraw).forEach((el) => el.addEventListener('click', () => {
        mDraw.classList.remove('open');
        mBtn.setAttribute('aria-expanded', 'false');
      }, { signal }));
    }

    $$('.bento-card', appRoot).forEach((c) => {
      c.addEventListener('pointermove', (e) => {
        const r = c.getBoundingClientRect();
        c.style.setProperty('--mx', `${e.clientX - r.left}px`);
        c.style.setProperty('--my', `${e.clientY - r.top}px`);
      }, { signal });
    });

    const cWrap = $('#contact-wrapper', appRoot);
    const cMain = $('#main-contact-btn', appRoot);
    let revTm = null;
    const collapseContact = () => {
      if (!cWrap || !cMain) return;
      cWrap.classList.remove('expanded');
      cMain.setAttribute('aria-expanded', 'false');
      clearTimeout(revTm);
    };
    if (cWrap && cMain) {
      cMain.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        cWrap.classList.add('expanded');
        cMain.setAttribute('aria-expanded', 'true');
        clearTimeout(revTm);
        revTm = setTimeout(collapseContact, 6000);
      }, { signal });
      doc.addEventListener('click', (e) => { if (!cWrap.contains(e.target)) collapseContact(); }, { signal });
    }

    const tCards = $$('.timeline-card', appRoot);
    if (tCards.length && 'IntersectionObserver' in window) {
      const obs = new IntersectionObserver((entries) => {
        entries.forEach((ent) => {
          if (ent.isIntersecting) { ent.target.classList.add('reveal'); obs.unobserve(ent.target); }
        });
      }, { threshold: 0.15 });
      tCards.forEach((el, i) => { el.style.transitionDelay = `${i * 90}ms`; obs.observe(el); });
      signal.addEventListener('abort', () => obs.disconnect(), { once: true });
    } else {
      tCards.forEach((el) => el.classList.add('reveal'));
    }

    const archBtn = $('#lab-arch-btn', appRoot);
    const archDrawer = $('#lab-arch-drawer', appRoot);
    archBtn?.addEventListener('click', () => {
      const open = archDrawer.classList.toggle('open');
      archBtn.setAttribute('aria-expanded', String(open));
    }, { signal });

    bindMarkItDown(signal, SIMPLE_PRESETS);

    // Certificates filter & lightbox
    const certCards = $$('.cert-item', appRoot);
    const certFilterBtns = $$('[data-cert-filter]', appRoot);
    const modal = $('#cert-modal', appRoot);
    const modalImg = $('#modal-img', appRoot);
    const modalTitle = $('#modal-title', appRoot);
    const modalDesc = $('#modal-desc', appRoot);
    const modalOpen = $('#modal-open', appRoot);
    const prevBtn = $('#modal-prev-btn', appRoot);
    const nextBtn = $('#modal-next-btn', appRoot);
    let activeIdx = -1;
    const visCerts = () => certCards.filter((c) => c.style.display !== 'none');
    const openModal = (c) => {
      if (!modal || !c) return;
      activeIdx = visCerts().indexOf(c);
      modalImg.src = c.dataset.src || '';
      modalImg.alt = c.dataset.title || 'Certificate';
      modalTitle.textContent = c.dataset.title || '';
      modalDesc.textContent = c.dataset.desc || '';
      modalOpen.href = c.dataset.src || '#';
      modal.classList.add('open');
      doc.body.style.overflow = 'hidden';
    };
    const closeModal = () => {
      if (!modal) return;
      modal.classList.remove('open');
      doc.body.style.overflow = '';
      activeIdx = -1;
    };
    if (certCards.length) {
      certCards.forEach((c) => c.addEventListener('click', () => openModal(c), { signal }));
      certFilterBtns.forEach((b) => b.addEventListener('click', () => {
        const f = b.dataset.certFilter;
        certFilterBtns.forEach((x) => x.classList.toggle('active', x === b));
        certCards.forEach((c) => { c.style.display = f === 'all' || c.dataset.category === f ? '' : 'none'; });
      }, { signal }));
      $('#modal-close-btn', appRoot)?.addEventListener('click', closeModal, { signal });
      modal?.addEventListener('click', (e) => { if (e.target === modal) closeModal(); }, { signal });
      prevBtn?.addEventListener('click', () => { const v = visCerts(); v.length && openModal(v[(activeIdx - 1 + v.length) % v.length]); }, { signal });
      nextBtn?.addEventListener('click', () => { const v = visCerts(); v.length && openModal(v[(activeIdx + 1) % v.length]); }, { signal });
    }

    // Command Palette
    const cmdOv = $('#cmd-overlay', appRoot);
    const cmdIn = $('#cmd-input', appRoot);
    const cmdList = $('#cmd-list', appRoot);
    const isCert = Boolean(modal);
    const jump = (id) => {
      if (isCert) { markInternalNav(); location.href = `index.html#${id}`; }
      else $(`#${id}`, appRoot)?.scrollIntoView({ behavior: 'smooth' });
    };
    const CMDS = [
      ['Switch to Developer Mode', 'Matrix transition (2s)', () => runMatrixTransition('dev', { swap: true })],
      ['Jump to MarkItDown Live Lab', '#work', () => jump('work')],
      ['Open Certificates Archive', 'certificates.html', () => { markInternalNav(); location.href = 'certificates.html'; }],
      ['Jump to Education Journey', '#journey', () => jump('journey')],
      ['Jump to About & Channels', '#about', () => jump('about')],
      ['Copy Email (mohammad.aftab1674@gmail.com)', 'clipboard', () => copyText('mohammad.aftab1674@gmail.com', 'Email copied to clipboard')],
      ['Open GitHub Profile (DeadShotAnk)', 'external', () => open('https://github.com/DeadShotAnk', '_blank', 'noopener')],
      ['Open Discord Server', 'external', () => open('https://discord.gg/ZGQ5tVJHNw', '_blank', 'noopener')],
      ['Message on WhatsApp', 'external', () => open('https://wa.me/8801340862641', '_blank', 'noopener')]
    ];
    let flt = CMDS.slice(), sel = 0;

    const renderCmds = () => {
      if (!cmdList) return;
      if (!flt.length) {
        cmdList.innerHTML = '<div style="padding:18px;text-align:center;color:var(--text-3);font-size:0.84rem;">No matching command</div>';
        return;
      }
      cmdList.innerHTML = '';
      flt.forEach(([label, hint, act], i) => {
        const b = doc.createElement('button');
        b.type = 'button';
        b.className = `cmd-item${i === sel ? ' selected' : ''}`;
        b.innerHTML = `<span class="cmd-item-left"><span>${esc(label)}</span></span><span class="cmd-item-hint">${esc(hint)}</span>`;
        b.addEventListener('click', () => { cmdOv.classList.remove('open'); act(); }, { signal });
        cmdList.appendChild(b);
      });
    };
    const openCmd = () => {
      if (!cmdOv || !cmdIn) return;
      flt = CMDS.slice(); sel = 0; cmdIn.value = '';
      renderCmds();
      cmdOv.classList.add('open');
      setTimeout(() => cmdIn.focus(), 10);
    };
    const closeCmd = () => cmdOv?.classList.remove('open');

    $('#cmd-trigger', appRoot)?.addEventListener('click', openCmd, { signal });
    cmdOv?.addEventListener('click', (e) => { if (e.target === cmdOv) closeCmd(); }, { signal });
    cmdIn?.addEventListener('input', () => {
      const q = cmdIn.value.trim().toLowerCase();
      flt = CMDS.filter(([l, h]) => l.toLowerCase().includes(q) || h.toLowerCase().includes(q));
      sel = 0;
      renderCmds();
    }, { signal });

    doc.addEventListener('keydown', (e) => {
      if (isTransitioning) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        cmdOv?.classList.contains('open') ? closeCmd() : openCmd();
        return;
      }
      if (e.key === 'Escape') {
        if (cmdOv?.classList.contains('open')) closeCmd();
        if (modal?.classList.contains('open')) closeModal();
        collapseContact();
        return;
      }
      if (cmdOv?.classList.contains('open')) {
        if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % Math.max(1, flt.length); renderCmds(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + flt.length) % Math.max(1, flt.length); renderCmds(); }
        else if (e.key === 'Enter' && flt[sel]) { e.preventDefault(); const fn = flt[sel][2]; closeCmd(); fn(); }
        return;
      }
      if (modal?.classList.contains('open')) {
        if (e.key === 'ArrowLeft') prevBtn?.click();
        if (e.key === 'ArrowRight') nextBtn?.click();
      }
    }, { signal });

    $$('[data-switch-mode="dev"]', appRoot).forEach((b) => {
      b.addEventListener('click', () => runMatrixTransition('dev', { swap: true }), { signal });
    });
  }

  // ── Developer Mode Initializer ────────────────────────────────────────────
  function initDev(signal) {
    const tBtn = $('#theme-toggle', appRoot);
    const TH = ['auto', 'light', 'dark'];
    const getT = () => { try { const v = localStorage.getItem('aftab_theme'); return TH.includes(v) ? v : 'auto'; } catch { return 'auto'; } };
    const setT = (m) => {
      m === 'auto' ? delete root.dataset.theme : (root.dataset.theme = m);
      try { m === 'auto' ? localStorage.removeItem('aftab_theme') : localStorage.setItem('aftab_theme', m); } catch {}
      if (tBtn) tBtn.textContent = `theme: ${m}`;
    };
    const cycleT = () => { const n = TH[(TH.indexOf(getT()) + 1) % 3]; setT(n); showToast(`theme: ${n}`); };
    setT(getT());
    tBtn?.addEventListener('click', cycleT, { signal });

    const cBtn = $('#contact-btn', appRoot);
    const cPop = $('#contact-pop', appRoot);
    const placePop = () => {
      if (!cBtn || !cPop) return;
      const r = cBtn.getBoundingClientRect();
      const w = Math.min(310, innerWidth - 24);
      cPop.style.top = `${r.bottom + 6}px`;
      cPop.style.left = `${Math.max(12, Math.min(r.right - w, innerWidth - w - 12))}px`;
      cPop.style.right = 'auto';
    };
    if (cBtn && cPop) {
      'popover' in HTMLElement.prototype
        ? cPop.addEventListener('toggle', (e) => e.newState === 'open' && placePop(), { signal })
        : cBtn.addEventListener('click', () => { cPop.hidden = !cPop.hidden; placePop(); }, { signal });
      window.addEventListener('resize', placePop, { passive: true, signal });
    }

    const stEl = $('#vm-status', appRoot);
    if (stEl && window.fetch) {
      const ctrl = window.AbortController ? new AbortController() : null;
      const tm = ctrl ? setTimeout(() => ctrl.abort(), 2500) : null;
      fetch('/status.json', { cache: 'no-store', signal: ctrl?.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          clearTimeout(tm);
          if (!d || (!d.uptime && !d.load && !d.last_deploy)) return;
          const lbl = doc.createElement('span');
          lbl.className = 'label';
          lbl.textContent = 'vnic-main: ';
          const txt = [d.uptime && `up ${d.uptime}`, d.load && `load ${d.load}`, d.last_deploy && `deploy ${d.last_deploy}`].filter(Boolean).join(' · ');
          stEl.replaceChildren(lbl, doc.createTextNode(txt));
          stEl.hidden = false;
        }).catch(() => clearTimeout(tm));
    }

    bindMarkItDown(signal);

    // Certificates filter & <dialog>
    const certDlg = $('#cert-dialog', appRoot);
    const certs = $$('.cert-entry', appRoot);
    const fBtns = $$('[data-cert-filter]', appRoot);
    const prevB = $('#modal-prev-btn', appRoot);
    const nextB = $('#modal-next-btn', appRoot);
    let curCert = -1;
    const vis = () => certs.filter((c) => !c.hidden);
    const openCert = (c) => {
      if (!certDlg || !c) return;
      curCert = vis().indexOf(c);
      $('#modal-img', appRoot).src = c.dataset.src || '';
      $('#modal-img', appRoot).alt = c.dataset.title || 'Certificate';
      $('#modal-title', appRoot).textContent = c.dataset.title || '';
      $('#modal-desc', appRoot).textContent = c.dataset.desc || '';
      $('#modal-open', appRoot).href = c.dataset.src || '#';
      certDlg.showModal?.();
    };
    if (certs.length) {
      certs.forEach((c) => c.addEventListener('click', () => openCert(c), { signal }));
      fBtns.forEach((b) => b.addEventListener('click', () => {
        const f = b.dataset.certFilter;
        fBtns.forEach((x) => x.classList.toggle('active', x === b));
        certs.forEach((c) => { c.hidden = !(f === 'all' || c.dataset.category === f); });
      }, { signal }));
      $('#modal-close-btn', appRoot)?.addEventListener('click', () => certDlg.close(), { signal });
      certDlg?.addEventListener('click', (e) => { if (e.target === certDlg) certDlg.close(); }, { signal });
      prevB?.addEventListener('click', () => { const v = vis(); v.length && openCert(v[(curCert - 1 + v.length) % v.length]); }, { signal });
      nextB?.addEventListener('click', () => { const v = vis(); v.length && openCert(v[(curCert + 1) % v.length]); }, { signal });
    }

    // Terminal Command Prompt (<dialog>)
    const cmdDlg = $('#cmd-dialog', appRoot);
    const cmdIn = $('#cmd-input', appRoot);
    const cmdList = $('#cmd-results', appRoot);
    const isCert = Boolean(certDlg);
    const jump = (id) => {
      if (isCert) { markInternalNav(); location.href = `index.html#${id}`; }
      else $(`#${id}`, appRoot)?.scrollIntoView();
    };
    const CMDS = [
      ['switch simple', 'User Friendly Mode (2s)', () => runMatrixTransition('simple', { swap: true })],
      ['open markitdown', '#markitdown', () => jump('markitdown')],
      ['open projects', '#work', () => jump('work')],
      ['open certificates', 'certificates.html', () => { markInternalNav(); location.href = 'certificates.html'; }],
      ['open education', '#journey', () => jump('journey')],
      ['theme toggle', 'light / dark / auto', cycleT],
      ['copy email', 'mohammad.aftab1674@gmail.com', () => copyText('mohammad.aftab1674@gmail.com', 'copied email')],
      ['open github', 'DeadShotAnk', () => open('https://github.com/DeadShotAnk', '_blank', 'noopener')],
      ['open discord', 'discord.gg/ZGQ5tVJHNw', () => open('https://discord.gg/ZGQ5tVJHNw', '_blank', 'noopener')],
      ['open whatsapp', '+880 1340-862641', () => open('https://wa.me/8801340862641', '_blank', 'noopener')]
    ];
    let flt = CMDS.slice(), sel = 0;

    const renderCmds = () => {
      if (!cmdList) return;
      if (!flt.length) return void (cmdList.innerHTML = '<div class="cmd-row">no matching command</div>');
      cmdList.replaceChildren(...flt.map(([lbl, hnt, fn], i) => {
        const b = doc.createElement('button');
        b.type = 'button';
        b.className = `cmd-row${i === sel ? ' selected' : ''}`;
        b.setAttribute('role', 'option');
        b.setAttribute('aria-selected', String(i === sel));
        const l = doc.createElement('span'); l.textContent = `> ${lbl}`;
        const r = doc.createElement('span'); r.className = 'cmd-hint'; r.textContent = hnt;
        b.append(l, r);
        b.addEventListener('click', () => { cmdDlg.close(); fn(); }, { signal });
        return b;
      }));
    };
    const openCmd = () => {
      if (!cmdDlg || !cmdIn) return;
      flt = CMDS.slice(); sel = 0; cmdIn.value = '';
      renderCmds();
      cmdDlg.showModal?.();
      cmdIn.focus();
    };

    $('#cmd-trigger', appRoot)?.addEventListener('click', openCmd, { signal });
    $('#cmd-close', appRoot)?.addEventListener('click', () => cmdDlg?.close(), { signal });
    cmdDlg?.addEventListener('click', (e) => { if (e.target === cmdDlg) cmdDlg.close(); }, { signal });
    cmdIn?.addEventListener('input', () => {
      const q = cmdIn.value.trim().toLowerCase();
      flt = CMDS.filter(([l, h]) => l.includes(q) || h.includes(q));
      sel = 0;
      renderCmds();
    }, { signal });

    window.addEventListener('keydown', (e) => {
      if (isTransitioning) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        cmdDlg?.open ? cmdDlg.close() : openCmd();
        return;
      }
      if (cmdDlg?.open) {
        if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % Math.max(1, flt.length); renderCmds(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + flt.length) % Math.max(1, flt.length); renderCmds(); }
        else if (e.key === 'Enter' && flt[sel]) { e.preventDefault(); const fn = flt[sel][2]; cmdDlg.close(); fn(); }
        return;
      }
      if (certDlg?.open) {
        if (e.key === 'ArrowLeft') prevB?.click();
        if (e.key === 'ArrowRight') nextB?.click();
        return;
      }
      const tag = doc.activeElement?.tagName;
      if (e.key === 't' && !e.ctrlKey && !e.metaKey && !e.altKey && tag !== 'INPUT' && tag !== 'TEXTAREA') cycleT();
    }, { signal });

    $$('[data-switch-mode="simple"]', appRoot).forEach((b) => {
      b.addEventListener('click', () => runMatrixTransition('simple', { swap: true }), { signal });
    });
  }

  // ── Mode Mounting & Navigation Tracking ───────────────────────────────────
  function markInternalNav() {
    try { sessionStorage.setItem('aftab_nav_internal', '1'); } catch {}
  }

  function mountMode(mode, persist = false) {
    modeAbort?.abort();
    modeAbort = new AbortController();
    activeMode = mode === 'dev' ? 'dev' : 'simple';
    root.dataset.mode = activeMode;
    if (persist) {
      try { localStorage.setItem('aftab_site_mode', activeMode); } catch {}
    }

    const isDev = activeMode === 'dev';
    if (modeCss) modeCss.href = isDev ? 'dev.css' : 'simple.css';
    if (gfontsLink) gfontsLink.disabled = isDev;
    if (faLink) faLink.disabled = isDev;

    const tpl = $(isDev ? '#tpl-dev' : '#tpl-simple');
    if (tpl && appRoot) {
      appRoot.replaceChildren(tpl.content.cloneNode(true));
    }

    const pageBase = location.pathname.endsWith('certificates.html') ? 'Certificates' : 'Aftab Hossain (DeadShotAnk)';
    doc.title = `${pageBase} — ${isDev ? 'Developer Mode' : 'User Friendly Mode'}`;

    if (isDev) initDev(modeAbort.signal);
    else initSimple(modeAbort.signal);

    if (persist) window.scrollTo(0, 0);
  }

  // Mark same-site navigation links so switching index <-> certificates stays instant
  appRoot?.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a) return;
    const href = a.getAttribute('href') || '';
    if (href.startsWith('index.html') || href.startsWith('certificates.html')) {
      markInternalNav();
    }
  });

  // Boot sequence on load
  mountMode(activeMode, false);

  let internalNav = false;
  try {
    internalNav = sessionStorage.getItem('aftab_nav_internal') === '1';
    sessionStorage.removeItem('aftab_nav_internal');
  } catch {}

  if (!internalNav) {
    runMatrixTransition(activeMode, { swap: false });
  }
})();
