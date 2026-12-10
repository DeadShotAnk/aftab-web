/* ==========================================================================
   Aftab.dev — Interactive Runtime (index.html + certificates.html)
   ========================================================================== */

(function () {
  'use strict';

  // ── Toast Helper ──────────────────────────────────────────────────────────
  const toastEl = document.getElementById('toast');
  let toastTimer = null;

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  // ── Sticky Navbar & Mobile Menu ───────────────────────────────────────────
  const nav = document.querySelector('.site-nav');
  if (nav) {
    const syncNav = () => nav.classList.toggle('scrolled', window.scrollY > 24);
    window.addEventListener('scroll', syncNav, { passive: true });
    syncNav();
  }

  const mobileBtn = document.getElementById('mobile-menu-btn');
  const mobileDrawer = document.getElementById('mobile-drawer');
  if (mobileBtn && mobileDrawer) {
    mobileBtn.addEventListener('click', () => {
      const open = mobileDrawer.classList.toggle('open');
      mobileBtn.setAttribute('aria-expanded', String(open));
    });
    mobileDrawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        mobileDrawer.classList.remove('open');
        mobileBtn.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // ── Spotlight Pointer Tracking on .bento-card ─────────────────────────────
  document.querySelectorAll('.bento-card').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - rect.left}px`);
      card.style.setProperty('--my', `${e.clientY - rect.top}px`);
    });
  });

  // ── Signature Morphing Contact Pill ───────────────────────────────────────
  const contactWrapper = document.getElementById('contact-wrapper');
  const mainContactBtn = document.getElementById('main-contact-btn');
  let revertTimer = null;

  function collapseContact() {
    if (!contactWrapper || !mainContactBtn) return;
    contactWrapper.classList.remove('expanded');
    mainContactBtn.setAttribute('aria-expanded', 'false');
    clearTimeout(revertTimer);
  }

  function expandContact(e) {
    if (!contactWrapper || !mainContactBtn) return;
    e.preventDefault();
    e.stopPropagation();
    contactWrapper.classList.add('expanded');
    mainContactBtn.setAttribute('aria-expanded', 'true');
    clearTimeout(revertTimer);
    revertTimer = setTimeout(collapseContact, 6000);
  }

  if (contactWrapper && mainContactBtn) {
    mainContactBtn.addEventListener('click', expandContact);
    document.addEventListener('click', (e) => {
      if (!contactWrapper.contains(e.target)) collapseContact();
    });
  }

  // ── Timeline Intersection Reveal ──────────────────────────────────────────
  const timelineCards = document.querySelectorAll('.timeline-card');
  if (timelineCards.length > 0 && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('reveal');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15 }
    );
    timelineCards.forEach((el, idx) => {
      el.style.transitionDelay = `${idx * 90}ms`;
      observer.observe(el);
    });
  } else {
    timelineCards.forEach((el) => el.classList.add('reveal'));
  }

  // ── MarkItDown Interactive Live Lab ───────────────────────────────────────
  const labInput = document.getElementById('lab-input');
  const labOutput = document.getElementById('lab-output');
  const labPreview = document.getElementById('lab-preview');
  const labDropZone = document.getElementById('lab-dropzone');
  const labFileInput = document.getElementById('lab-file');
  const labStats = document.getElementById('lab-stats');
  const labSourceName = document.getElementById('lab-source-name');
  const labCopyBtn = document.getElementById('lab-copy-btn');
  const labArchBtn = document.getElementById('lab-arch-btn');
  const labArchDrawer = document.getElementById('lab-arch-drawer');
  const labModeTabs = document.querySelectorAll('[data-lab-view]');
  const labPresetBtns = document.querySelectorAll('[data-lab-preset]');

  const PRESETS = {
    invoice: {
      name: 'invoice-oci-sample.html',
      raw: `<h1>Cloud Infrastructure Summary</h1>
<p>Prepared for <strong>Aftab Hossain</strong> (<code>vnic-main</code>) — Oracle Cloud Always-Free ARM.</p>
<table>
  <thead>
    <tr><th>Service</th><th>Route</th><th>Status</th></tr>
  </thead>
  <tbody>
    <tr><td>Portfolio</td><td>/</td><td>TLS 1.3 Active</td></tr>
    <tr><td>Vaultwarden</td><td>/vault/</td><td>Docker :8080</td></tr>
    <tr><td>MarkItDown</td><td>/markitdown/</td><td>Staging Hook Ready</td></tr>
  </tbody>
</table>
<ul>
  <li>4x Ampere Altra ARM64 cores · Ubuntu LTS</li>
  <li>Automated Let's Encrypt renewal via Certbot</li>
</ul>`
    },
    csv: {
      name: 'benchmarks.csv',
      raw: `Component,Engine,Payload_KB,Markdown_KB,Latency_ms
HTML Parser,Client DOM,18.4,2.1,3
CSV Matrix,Table Emitter,12.0,1.8,2
PDF / DOCX,MarkItDown Server,840.0,6.4,190`
    },
    notes: {
      name: 'cse-lecture-notes.html',
      raw: `<h2>Systems Architecture Notes</h2>
<p>Reverse proxies decouple public TLS termination from internal application containers.</p>
<ul>
  <li><strong>Rate limiting:</strong> Enforce <code>client_max_body_size 25M;</code> on file conversion routes.</li>
  <li><strong>Isolation:</strong> Run MarkItDown workers inside an unprivileged container with read-only rootfs.</li>
</ul>
<blockquote>"Simple infrastructure scales further than clever complexity."</blockquote>`
    }
  };

  let currentMarkdown = '';
  let currentView = 'raw';

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function convertCsvToMarkdown(csvText) {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return '';

    const parseRow = (line) => {
      const cells = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === ',' && !inQuotes) {
          cells.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      cells.push(cur.trim());
      return cells;
    };

    const rows = lines.map(parseRow);
    const header = rows[0];
    const separator = header.map(() => '---');
    const body = rows.slice(1);
    const fmt = (r) => `| ${r.map((c) => c.replace(/\|/g, '\\|')).join(' | ')} |`;

    return [fmt(header), fmt(separator), ...body.map(fmt)].join('\n');
  }

  function convertHtmlNodeToMd(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent.replace(/\s+/g, ' ');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const tag = node.tagName.toLowerCase();
    const inner = () => Array.from(node.childNodes).map(convertHtmlNodeToMd).join('');

    switch (tag) {
      case 'script':
      case 'style':
        return '';
      case 'h1':
        return `# ${inner().trim()}\n\n`;
      case 'h2':
        return `## ${inner().trim()}\n\n`;
      case 'h3':
        return `### ${inner().trim()}\n\n`;
      case 'p':
        return `${inner().trim()}\n\n`;
      case 'br':
        return '\n';
      case 'strong':
      case 'b':
        return `**${inner().trim()}**`;
      case 'em':
      case 'i':
        return `*${inner().trim()}*`;
      case 'code':
        return `\`${node.textContent.trim()}\``;
      case 'pre':
        return `\`\`\`\n${node.textContent.trim()}\n\`\`\`\n\n`;
      case 'blockquote':
        return `> ${inner().trim().replace(/\n+/g, '\n> ')}\n\n`;
      case 'a': {
        const href = node.getAttribute('href') || '#';
        return `[${inner().trim()}](${href})`;
      }
      case 'ul':
        return (
          Array.from(node.children)
            .map((li) => `- ${convertHtmlNodeToMd(li).trim()}`)
            .join('\n') + '\n\n'
        );
      case 'ol':
        return (
          Array.from(node.children)
            .map((li, i) => `${i + 1}. ${convertHtmlNodeToMd(li).trim()}`)
            .join('\n') + '\n\n'
        );
      case 'li':
        return inner();
      case 'table': {
        const rows = Array.from(node.querySelectorAll('tr')).map((tr) =>
          Array.from(tr.children).map((cell) => cell.textContent.trim().replace(/\|/g, '\\|'))
        );
        if (rows.length === 0) return '';
        const header = rows[0];
        const sep = header.map(() => '---');
        const fmt = (r) => `| ${r.join(' | ')} |`;
        return [fmt(header), fmt(sep), ...rows.slice(1).map(fmt)].join('\n') + '\n\n';
      }
      default:
        return inner();
    }
  }

  function convertInputToMarkdown(text, sourceName = '') {
    const trimmed = text.trim();
    if (!trimmed) return '';

    const ext = sourceName.split('.').pop().toLowerCase();
    if (ext === 'md' || ext === 'txt') {
      return trimmed;
    }

    if (ext === 'json' || (trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
      try {
        const parsed = JSON.parse(trimmed);
        return `\`\`\`json\n${JSON.stringify(parsed, null, 2)}\n\`\`\``;
      } catch (_) {
        // fallback below
      }
    }

    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim());
    const looksTabularCsv =
      lines.length >= 2 &&
      !trimmed.includes('<') &&
      !/^[#*\->]/.test(trimmed) &&
      lines[0].includes(',') &&
      lines.slice(0, 3).every((l) => l.split(',').length === lines[0].split(',').length);

    if (ext === 'csv' || looksTabularCsv) {
      return convertCsvToMarkdown(trimmed);
    }

    if (/<[a-z][\s\S]*>/i.test(trimmed)) {
      const parser = new DOMParser();
      const doc = parser.parseFromString(trimmed, 'text/html');
      return Array.from(doc.body.childNodes)
        .map(convertHtmlNodeToMd)
        .join('')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    }

    return trimmed;
  }

  function renderMarkdownSafely(md) {
    const lines = md.split(/\r?\n/);
    let html = '';
    let inList = false;
    let inTable = false;
    let inCode = false;
    let codeBuf = [];

    const inlineFormat = (s) => {
      let out = escapeHtml(s);
      out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
      out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
      return out;
    };

    const closeLists = () => {
      if (inList) {
        html += '</ul>';
        inList = false;
      }
      if (inTable) {
        html += '</tbody></table>';
        inTable = false;
      }
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      if (line.startsWith('```')) {
        closeLists();
        if (!inCode) {
          inCode = true;
          codeBuf = [];
        } else {
          inCode = false;
          html += `<pre><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>`;
        }
        continue;
      }
      if (inCode) {
        codeBuf.push(line);
        continue;
      }

      if (!line.trim()) {
        closeLists();
        continue;
      }

      if (line.startsWith('# ')) {
        closeLists();
        html += `<h1>${inlineFormat(line.slice(2))}</h1>`;
      } else if (line.startsWith('## ')) {
        closeLists();
        html += `<h2>${inlineFormat(line.slice(3))}</h2>`;
      } else if (line.startsWith('### ')) {
        closeLists();
        html += `<h3>${inlineFormat(line.slice(4))}</h3>`;
      } else if (line.startsWith('> ')) {
        closeLists();
        html += `<blockquote><p>${inlineFormat(line.slice(2))}</p></blockquote>`;
      } else if (/^[-*] /.test(line)) {
        if (inTable) {
          html += '</tbody></table>';
          inTable = false;
        }
        if (!inList) {
          html += '<ul>';
          inList = true;
        }
        html += `<li>${inlineFormat(line.slice(2))}</li>`;
      } else if (line.startsWith('|') && line.endsWith('|')) {
        if (inList) {
          html += '</ul>';
          inList = false;
        }
        const cells = line.slice(1, -1).split('|').map((c) => c.trim());
        const isSep = cells.every((c) => /^:?-{2,}:?$/.test(c));
        if (isSep) continue;
        if (!inTable) {
          inTable = true;
          html += `<table><thead><tr>${cells.map((c) => `<th>${inlineFormat(c)}</th>`).join('')}</tr></thead><tbody>`;
        } else {
          html += `<tr>${cells.map((c) => `<td>${inlineFormat(c)}</td>`).join('')}</tr>`;
        }
      } else {
        closeLists();
        html += `<p>${inlineFormat(line)}</p>`;
      }
    }
    closeLists();
    if (inCode) {
      html += `<pre><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>`;
    }
    return html || '<p class="mono" style="color:var(--text-3)">Output will appear here...</p>';
  }

  function updateLabOutput() {
    if (!labInput || !labOutput || !labPreview) return;
    const raw = labInput.value;
    const srcName = labSourceName ? labSourceName.textContent : '';
    currentMarkdown = convertInputToMarkdown(raw, srcName);

    labOutput.textContent = currentMarkdown || '// Waiting for input...';
    labPreview.innerHTML = renderMarkdownSafely(currentMarkdown);

    if (labStats) {
      const inBytes = new Blob([raw]).size;
      const outBytes = new Blob([currentMarkdown]).size;
      const estTokens = Math.max(1, Math.round(currentMarkdown.length / 4));
      labStats.textContent = `${inBytes} B in → ${outBytes} B MD (~${estTokens} tok)`;
    }
  }

  function loadPreset(key) {
    const preset = PRESETS[key];
    if (!preset || !labInput) return;
    labInput.value = preset.raw;
    if (labSourceName) labSourceName.textContent = preset.name;
    labPresetBtns.forEach((btn) => btn.classList.toggle('active', btn.dataset.labPreset === key));
    updateLabOutput();
  }

  function setLabView(mode) {
    currentView = mode;
    labModeTabs.forEach((btn) => btn.classList.toggle('active', btn.dataset.labView === mode));
    if (labOutput && labPreview) {
      labOutput.hidden = mode !== 'raw';
      labPreview.hidden = mode !== 'preview';
    }
  }

  async function handleLabFile(file) {
    if (!file || !labInput) return;
    const ext = file.name.split('.').pop().toLowerCase();
    if (labSourceName) labSourceName.textContent = file.name;
    labPresetBtns.forEach((btn) => btn.classList.remove('active'));

    if (['html', 'htm', 'csv', 'json', 'txt', 'md', 'xml', 'svg'].includes(ext)) {
      const text = await file.text();
      labInput.value = text;
      updateLabOutput();
      showToast(`Converted ${file.name} locally`);
      return;
    }

    // For binary office/PDF docs, try live /markitdown/ backend hook if deployed
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/markitdown/api/convert', { method: 'POST', body: formData });
      if (res.ok) {
        const data = await res.json();
        labInput.value = `[Uploaded binary document: ${file.name} (${file.size} bytes)]`;
        currentMarkdown = data.markdown || '';
        if (labOutput) labOutput.textContent = currentMarkdown;
        if (labPreview) labPreview.innerHTML = renderMarkdownSafely(currentMarkdown);
        if (labStats) {
          const outBytes = new Blob([currentMarkdown]).size;
          const estTokens = Math.max(1, Math.round(currentMarkdown.length / 4));
          labStats.textContent = `${file.size} B in → ${outBytes} B MD (~${estTokens} tok)`;
        }
        showToast(`Converted ${file.name} via /markitdown/`);
        return;
      }
    } catch (_) {
      // Backend not live yet — explain cleanly
    }

    labInput.value = `<!-- Binary file selected: ${file.name} (${file.size} bytes) -->\n<!-- /markitdown/ backend service is not live yet. -->\n<!-- Try .html, .csv, .json, or .txt files in the client sandbox, or select a sample preset above. -->`;
    updateLabOutput();
    showToast('Binary parsers activate once /markitdown/ is deployed');
  }

  if (labInput) {
    labInput.addEventListener('input', () => {
      labPresetBtns.forEach((btn) => btn.classList.remove('active'));
      if (labSourceName) labSourceName.textContent = 'custom-input';
      updateLabOutput();
    });

    labPresetBtns.forEach((btn) => {
      btn.addEventListener('click', () => loadPreset(btn.dataset.labPreset));
    });

    labModeTabs.forEach((btn) => {
      btn.addEventListener('click', () => setLabView(btn.dataset.labView));
    });

    if (labDropZone) {
      ['dragenter', 'dragover'].forEach((evt) =>
        labDropZone.addEventListener(evt, (e) => {
          e.preventDefault();
          labDropZone.classList.add('dragover');
        })
      );
      ['dragleave', 'drop'].forEach((evt) =>
        labDropZone.addEventListener(evt, (e) => {
          e.preventDefault();
          labDropZone.classList.remove('dragover');
        })
      );
      labDropZone.addEventListener('drop', (e) => {
        const file = e.dataTransfer?.files?.[0];
        if (file) handleLabFile(file);
      });
    }

    if (labFileInput) {
      labFileInput.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (file) handleLabFile(file);
      });
    }

    if (labCopyBtn) {
      labCopyBtn.addEventListener('click', async () => {
        if (!currentMarkdown) return;
        try {
          await navigator.clipboard.writeText(currentMarkdown);
          showToast('Markdown copied to clipboard');
        } catch (_) {
          showToast('Clipboard blocked by browser');
        }
      });
    }

    if (labArchBtn && labArchDrawer) {
      labArchBtn.addEventListener('click', () => {
        const isOpen = labArchDrawer.classList.toggle('open');
        labArchBtn.setAttribute('aria-expanded', String(isOpen));
      });
    }

    loadPreset('invoice');
    setLabView('raw');
  }

  // ── Certificates Filter & Keyboard Lightbox ───────────────────────────────
  const certFilterBtns = document.querySelectorAll('[data-cert-filter]');
  const certCards = Array.from(document.querySelectorAll('.cert-item'));
  const modal = document.getElementById('cert-modal');
  const modalImg = document.getElementById('modal-img');
  const modalTitle = document.getElementById('modal-title');
  const modalDesc = document.getElementById('modal-desc');
  const modalOpen = document.getElementById('modal-open');
  const modalCloseBtn = document.getElementById('modal-close-btn');
  const modalPrevBtn = document.getElementById('modal-prev-btn');
  const modalNextBtn = document.getElementById('modal-next-btn');

  let activeCertIdx = -1;

  function visibleCerts() {
    return certCards.filter((card) => card.style.display !== 'none');
  }

  function showCertModal(card) {
    if (!modal || !card) return;
    const vis = visibleCerts();
    activeCertIdx = vis.indexOf(card);
    modalImg.src = card.dataset.src || '';
    modalImg.alt = card.dataset.title || 'Certificate';
    modalTitle.textContent = card.dataset.title || '';
    modalDesc.textContent = card.dataset.desc || '';
    modalOpen.href = card.dataset.src || '#';
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeCertModal() {
    if (!modal) return;
    modal.classList.remove('open');
    document.body.style.overflow = '';
    activeCertIdx = -1;
  }

  if (certCards.length > 0) {
    certCards.forEach((card) => {
      card.addEventListener('click', () => showCertModal(card));
    });

    certFilterBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const filter = btn.dataset.certFilter;
        certFilterBtns.forEach((b) => b.classList.toggle('active', b === btn));
        certCards.forEach((card) => {
          const cat = card.dataset.category || '';
          card.style.display = filter === 'all' || cat === filter ? '' : 'none';
        });
      });
    });

    if (modalCloseBtn) modalCloseBtn.addEventListener('click', closeCertModal);
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeCertModal();
      });
    }
    if (modalPrevBtn) {
      modalPrevBtn.addEventListener('click', () => {
        const vis = visibleCerts();
        if (vis.length === 0) return;
        const nextIdx = (activeCertIdx - 1 + vis.length) % vis.length;
        showCertModal(vis[nextIdx]);
      });
    }
    if (modalNextBtn) {
      modalNextBtn.addEventListener('click', () => {
        const vis = visibleCerts();
        if (vis.length === 0) return;
        const nextIdx = (activeCertIdx + 1) % vis.length;
        showCertModal(vis[nextIdx]);
      });
    }
  }

  // ── Command Palette (Ctrl/Cmd + K) ────────────────────────────────────────
  const cmdOverlay = document.getElementById('cmd-overlay');
  const cmdInput = document.getElementById('cmd-input');
  const cmdList = document.getElementById('cmd-list');
  const cmdTrigger = document.getElementById('cmd-trigger');
  const isCertPage = Boolean(document.getElementById('cert-modal'));

  const COMMANDS = [
    {
      label: 'Jump to MarkItDown Live Lab',
      hint: '#labs',
      icon: 'fa-solid fa-terminal',
      action: () => {
        if (isCertPage) window.location.href = 'index.html#work';
        else document.getElementById('work')?.scrollIntoView({ behavior: 'smooth' });
      }
    },
    {
      label: 'Open Certificates Archive',
      hint: 'certificates.html',
      icon: 'fa-solid fa-award',
      action: () => {
        if (isCertPage) window.scrollTo({ top: 0, behavior: 'smooth' });
        else window.location.href = 'certificates.html';
      }
    },
    {
      label: 'Jump to Education Journey',
      hint: '#journey',
      icon: 'fa-solid fa-graduation-cap',
      action: () => {
        if (isCertPage) window.location.href = 'index.html#journey';
        else document.getElementById('journey')?.scrollIntoView({ behavior: 'smooth' });
      }
    },
    {
      label: 'Jump to About & Channels',
      hint: '#about',
      icon: 'fa-solid fa-user-astronaut',
      action: () => {
        if (isCertPage) window.location.href = 'index.html#about';
        else document.getElementById('about')?.scrollIntoView({ behavior: 'smooth' });
      }
    },
    {
      label: 'Copy Email (mohammad.aftab1674@gmail.com)',
      hint: 'clipboard',
      icon: 'fa-regular fa-envelope',
      action: async () => {
        try {
          await navigator.clipboard.writeText('mohammad.aftab1674@gmail.com');
          showToast('Email copied to clipboard');
        } catch (_) {
          window.location.href = 'mailto:mohammad.aftab1674@gmail.com';
        }
      }
    },
    {
      label: 'Open GitHub Profile (DeadShotAnk)',
      hint: 'external',
      icon: 'fab fa-github',
      action: () => window.open('https://github.com/DeadShotAnk', '_blank', 'noopener')
    },
    {
      label: 'Open Discord Server',
      hint: 'external',
      icon: 'fab fa-discord',
      action: () => window.open('https://discord.gg/BZTs6M8p', '_blank', 'noopener')
    },
    {
      label: 'Message on WhatsApp',
      hint: 'external',
      icon: 'fab fa-whatsapp',
      action: () => window.open('https://wa.me/8801340862641', '_blank', 'noopener')
    }
  ];

  let filteredCmds = COMMANDS.slice();
  let selectedCmdIdx = 0;

  function renderCmdList() {
    if (!cmdList) return;
    cmdList.innerHTML = '';
    if (filteredCmds.length === 0) {
      cmdList.innerHTML = '<div style="padding:18px;text-align:center;color:var(--text-3);font-size:0.84rem;">No matching command</div>';
      return;
    }
    filteredCmds.forEach((cmd, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cmd-item${idx === selectedCmdIdx ? ' selected' : ''}`;
      btn.innerHTML = `<span class="cmd-item-left"><i class="${escapeHtml(cmd.icon)}" style="width:16px;text-align:center;color:var(--accent-soft)"></i><span>${escapeHtml(cmd.label)}</span></span><span class="cmd-item-hint">${escapeHtml(cmd.hint)}</span>`;
      btn.addEventListener('click', () => {
        closeCmdPalette();
        cmd.action();
      });
      cmdList.appendChild(btn);
    });
  }

  function openCmdPalette() {
    if (!cmdOverlay || !cmdInput) return;
    filteredCmds = COMMANDS.slice();
    selectedCmdIdx = 0;
    cmdInput.value = '';
    renderCmdList();
    cmdOverlay.classList.add('open');
    setTimeout(() => cmdInput.focus(), 10);
  }

  function closeCmdPalette() {
    if (!cmdOverlay) return;
    cmdOverlay.classList.remove('open');
  }

  if (cmdTrigger && cmdOverlay && cmdInput) {
    cmdTrigger.addEventListener('click', openCmdPalette);
    cmdOverlay.addEventListener('click', (e) => {
      if (e.target === cmdOverlay) closeCmdPalette();
    });
    cmdInput.addEventListener('input', () => {
      const q = cmdInput.value.trim().toLowerCase();
      filteredCmds = COMMANDS.filter(
        (c) => c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q)
      );
      selectedCmdIdx = 0;
      renderCmdList();
    });
  }

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (cmdOverlay?.classList.contains('open')) closeCmdPalette();
      else openCmdPalette();
      return;
    }

    if (e.key === 'Escape') {
      if (cmdOverlay?.classList.contains('open')) closeCmdPalette();
      if (modal?.classList.contains('open')) closeCertModal();
      collapseContact();
      return;
    }

    if (cmdOverlay?.classList.contains('open')) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        selectedCmdIdx = (selectedCmdIdx + 1) % Math.max(1, filteredCmds.length);
        renderCmdList();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        selectedCmdIdx = (selectedCmdIdx - 1 + filteredCmds.length) % Math.max(1, filteredCmds.length);
        renderCmdList();
      } else if (e.key === 'Enter' && filteredCmds[selectedCmdIdx]) {
        e.preventDefault();
        const chosen = filteredCmds[selectedCmdIdx];
        closeCmdPalette();
        chosen.action();
      }
      return;
    }

    if (modal?.classList.contains('open')) {
      if (e.key === 'ArrowLeft') modalPrevBtn?.click();
      if (e.key === 'ArrowRight') modalNextBtn?.click();
    }
  });
})();
