import { fetchAPI } from '../api.js';

function ensureGovernanceUiContainer() {
    let host = document.getElementById('governanceCustomUiHost');
    if (!host) {
        host = document.createElement('div');
        host.id = 'governanceCustomUiHost';
        document.body.appendChild(host);
    }
    return host;
}

export function showGovernanceToast(message, type = 'success') {
    const host = ensureGovernanceUiContainer();
    const toastId = `govToast-${Date.now()}`;
    const isError = type === 'error';

    const el = document.createElement('div');
    el.id = toastId;
    el.className = `fixed bottom-5 right-5 z-[9999] max-w-sm px-4 py-3 rounded-2xl shadow-xl border text-xs font-bold flex items-center gap-2.5 transition-all ${
        isError
            ? 'bg-rose-950 text-rose-100 border-rose-700'
            : 'bg-[#0A2540] text-white border-sky-500/40'
    }`;
    el.innerHTML = `
        <i class="fa-solid ${isError ? 'fa-circle-exclamation text-rose-400' : 'fa-circle-check text-emerald-400'} text-sm shrink-0"></i>
        <span class="flex-1">${message}</span>
        <button type="button" onclick="document.getElementById('${toastId}')?.remove()" class="text-white/60 hover:text-white cursor-pointer">
            <i class="fa-solid fa-xmark"></i>
        </button>
    `;
    host.appendChild(el);
    setTimeout(() => document.getElementById(toastId)?.remove(), 4000);
}

export function showJuryLinkModal(shareUrl, judgeName, tokenCode) {
    const host = ensureGovernanceUiContainer();
    const modalId = 'juryGeneratedLinkModal';
    document.getElementById(modalId)?.remove();

    const modal = document.createElement('div');
    modal.id = modalId;
    modal.className = 'fixed inset-0 z-[9998] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4';
    modal.innerHTML = `
        <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-5 space-y-4">
            <div class="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                    <span class="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-extrabold uppercase">Magic Token Juri Siap</span>
                    <h4 class="text-base font-extrabold text-slate-900 mt-1">${judgeName || 'Juri Eksternal'}</h4>
                </div>
                <button type="button" onclick="closeJuryLinkModal()" class="text-slate-400 hover:text-slate-700 cursor-pointer">
                    <i class="fa-solid fa-xmark text-base"></i>
                </button>
            </div>

            <div class="space-y-2 text-xs">
                <div class="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                    <span class="text-slate-500 font-semibold">Kode Token</span>
                    <code class="font-extrabold text-indigo-700">${tokenCode}</code>
                </div>
                <div>
                    <label class="text-[11px] font-bold text-slate-600 block mb-1">Tautan Akses Penjurian (Tanpa Login)</label>
                    <div class="flex items-center gap-2">
                        <input type="text" id="juryModalShareInput" readonly value="${shareUrl}"
                            class="flex-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800">
                        <button type="button" onclick="copyJuryShareLink('${shareUrl}')"
                            class="px-3.5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold rounded-xl cursor-pointer shrink-0">
                            <i class="fa-regular fa-copy mr-1"></i> Copy
                        </button>
                    </div>
                </div>
            </div>

            <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 text-xs">
                <a href="${shareUrl}" target="_blank"
                    class="px-4 py-2 bg-[#0097D7] hover:bg-[#0A2540] text-white font-extrabold rounded-xl inline-flex items-center gap-1.5">
                    <i class="fa-solid fa-arrow-up-right-from-square"></i> Buka Portal Juri
                </a>
                <button type="button" onclick="closeJuryLinkModal()"
                    class="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer">
                    Tutup
                </button>
            </div>
        </div>
    `;
    host.appendChild(modal);
}

export function closeJuryLinkModal() {
    document.getElementById('juryGeneratedLinkModal')?.remove();
}

export function copyJuryShareLink(url) {
    if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(url).then(() => {
            showGovernanceToast('Link Juri berhasil disalin ke clipboard.');
        }).catch(() => {
            showGovernanceToast('Gunakan tombol Copy / blok teks link yang tampil.');
        });
    } else {
        const inp = document.getElementById('juryModalShareInput');
        if (inp) {
            inp.select();
            document.execCommand('copy');
        }
        showGovernanceToast('Link Juri disalin.');
    }
}

export async function loadJuryTokensList(retryCount = 0) {
    const container = document.getElementById('juryTokensListContainer');
    if (!container) return;

    try {
        const res = await fetchAPI('/governance/jury-tokens');
        if (!res || !res.ok) {
            if (retryCount < 2) setTimeout(() => loadJuryTokensList(retryCount + 1), 400);
            return;
        }
        const tokens = await res.json();

        if (!tokens.length) {
            container.innerHTML = `<p class="py-2 text-slate-400">Belum ada tautan token juri yang dibuat.</p>`;
            return;
        }

        container.innerHTML = tokens.map(t => {
            const shareUrl = `${window.location.origin}/governance/jury-portal/${t.token}`;
            const safeName = (t.judge_name || '').replace(/'/g, "\\'");
            return `
                <div class="py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <span class="font-extrabold text-slate-900">${t.judge_name}</span>
                        <span class="text-slate-400 ml-1">(${t.judge_title || 'Judge'})</span>
                        <code class="ml-2 px-2 py-0.5 rounded bg-slate-100 text-indigo-700 font-bold">${t.token}</code>
                    </div>
                    <div class="flex items-center gap-2">
                        <button type="button" onclick="showJuryLinkModal('${shareUrl}', '${safeName}', '${t.token}')"
                            class="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded-lg cursor-pointer">
                            <i class="fa-solid fa-link mr-1"></i> Link & Copy
                        </button>
                        <button type="button" onclick="toggleJuryToken(${t.id})"
                            class="px-2.5 py-1 rounded-lg font-bold cursor-pointer ${t.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}">
                            ${t.is_active ? 'Aktif' : 'Nonaktif'}
                        </button>
                        <button type="button" onclick="deleteJuryToken(${t.id}, '${safeName}')"
                            class="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold rounded-lg cursor-pointer" title="Hapus Token Juri">
                            <i class="fa-solid fa-trash-can"></i>
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    } catch (err) {
        console.error('Gagal memuat daftar token juri:', err);
    }
}

export async function createNewJuryToken(btnEl) {
    const nameInput = document.getElementById('newJuryName');
    const titleInput = document.getElementById('newJuryTitle');
    const judge_name = nameInput?.value.trim();
    const judge_title = titleInput?.value.trim() || 'National Award Judge';

    if (!judge_name) {
        showGovernanceToast('Nama juri wajib diisi terlebih dahulu.', 'error');
        nameInput?.focus();
        return;
    }

    const origHtml = btnEl ? btnEl.innerHTML : '';
    if (btnEl) {
        btnEl.disabled = true;
        btnEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Membuat...';
    }

    try {
        const res = await fetchAPI('/governance/jury-tokens', {
            method: 'POST',
            body: JSON.stringify({ judge_name, judge_title })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Gagal membuat token juri');

        if (nameInput) nameInput.value = '';
        if (titleInput) titleInput.value = '';
        await loadJuryTokensList();
        window.loadSecurityAuditLogs?.();

        const tokenStr = data.token || data.data?.token || '';
        const shareUrl = `${window.location.origin}/governance/jury-portal/${tokenStr}`;
        showJuryLinkModal(shareUrl, data.judge_name || judge_name, tokenStr);
    } catch (err) {
        showGovernanceToast('Error: ' + err.message, 'error');
    } finally {
        if (btnEl) {
            btnEl.disabled = false;
            btnEl.innerHTML = origHtml;
        }
    }
}

export async function toggleJuryToken(id) {
    try {
        const res = await fetchAPI(`/governance/jury-tokens/${id}/toggle`, { method: 'PATCH' });
        const data = await res.json();
        await loadJuryTokensList();
        showGovernanceToast(data.message || 'Status token diperbarui.');
    } catch (err) {
        showGovernanceToast('Error: ' + err.message, 'error');
    }
}

export async function deleteJuryToken(id, name) {
    try {
        const res = await fetchAPI(`/governance/jury-tokens/${id}`, { method: 'DELETE' });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Gagal menghapus token');
        await loadJuryTokensList();
        window.loadSecurityAuditLogs?.();
        showGovernanceToast(data.message || `Token juri ${name} dihapus.`);
    } catch (err) {
        showGovernanceToast('Error: ' + err.message, 'error');
    }
}

export async function loadAwardJuryPanel(retryCount = 0) {
    const poolEl = document.getElementById('awardJuryPoolContainer');
    const recapEl = document.getElementById('awardWinnersRecapContainer');
    if (!poolEl) return;

    poolEl.innerHTML = `<div class="p-6 text-center text-xs text-slate-400 bg-white rounded-2xl border border-slate-200"><i class="fa-solid fa-spinner fa-spin mr-1.5"></i>Memuat daftar nominasi award...</div>`;

    try {
        const [poolRes, recapRes] = await Promise.all([
            fetchAPI('/governance/awards/jury-pool'),
            fetchAPI('/governance/awards/winners-recap')
        ]);

        if (!poolRes || !poolRes.ok) {
            if (retryCount < 2) {
                setTimeout(() => loadAwardJuryPanel(retryCount + 1), 400);
                return;
            }
            poolEl.innerHTML = `<div class="p-6 text-center text-xs text-rose-600 bg-white rounded-2xl border border-rose-200">Gagal memuat daftar nominasi. Klik tombol <strong>Refresh</strong> di atas.</div>`;
            return;
        }

        const items = await poolRes.json();
        if (!items.length) {
            poolEl.innerHTML = `<div class="p-6 text-center text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">Belum ada Project Report yang diajukan untuk National Convention Awards.</div>`;
        } else {
            poolEl.innerHTML = items.map(item => {
                const sections = item.sections_rubric || [];
                const secInputs = sections.length
                    ? sections.map(s => {
                        const prevVal = item.my_score?.section_scores?.[s.title] ?? '';
                        return `
                            <div class="flex items-center justify-between gap-2 bg-slate-50 p-2 rounded-xl border border-slate-200">
                                <span class="text-[11px] font-bold text-slate-700">${s.title} <span class="text-slate-400">(${s.weight}%)</span></span>
                                <input type="number" min="0" max="100" step="0.5" data-sec-title="${s.title}" value="${prevVal}"
                                    placeholder="0-100" class="w-20 p-1.5 text-center font-extrabold text-xs bg-white border border-slate-300 rounded-lg">
                            </div>
                        `;
                    }).join('')
                    : `<div class="flex items-center justify-between gap-2 bg-slate-50 p-2 rounded-xl border border-slate-200">
                           <span class="text-[11px] font-bold text-slate-700">Overall Award Score (100%)</span>
                           <input type="number" min="0" max="100" step="0.5" data-sec-title="Overall Score" value="${item.my_score?.total_score ?? ''}"
                               placeholder="0-100" class="w-20 p-1.5 text-center font-extrabold text-xs bg-white border border-slate-300 rounded-lg">
                       </div>`;

                const calibrationBadge = item.needs_calibration
                    ? `<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-extrabold"><i class="fa-solid fa-triangle-exclamation mr-1"></i>Selisih Juri ${item.score_spread} pts</span>`
                    : '';

                const judgesList = item.judges_breakdown || [];
                const juryScoreTableHtml = judgesList.length
                    ? `
                        <div class="overflow-x-auto rounded-xl border border-slate-200">
                            <table class="w-full text-left border-collapse text-xs">
                                <thead>
                                    <tr class="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold text-slate-600 uppercase">
                                        <th class="p-2.5">Nama Juri</th>
                                        <th class="p-2.5">Rincian Skor per Kriteria</th>
                                        <th class="p-2.5 text-right">Total Skor</th>
                                        <th class="p-2.5">Catatan Juri</th>
                                    </tr>
                                </thead>
                                <tbody class="divide-y divide-slate-100">
                                    ${judgesList.map(b => {
                                        const secBreakdown = Object.entries(b.section_scores || {})
                                            .map(([k, v]) => `<span class="inline-block mr-2 mb-1 px-1.5 py-0.5 rounded bg-slate-100 text-[10px]">${k}: <strong>${v}</strong></span>`)
                                            .join('') || '-';
                                        return `
                                            <tr class="hover:bg-slate-50/70">
                                                <td class="p-2.5 font-bold text-slate-800 whitespace-nowrap">${b.judge_name}</td>
                                                <td class="p-2.5 text-slate-600">${secBreakdown}</td>
                                                <td class="p-2.5 text-right font-extrabold text-emerald-700 whitespace-nowrap">${b.total_score} pts</td>
                                                <td class="p-2.5 text-slate-500 italic">${b.comments || '-'}</td>
                                            </tr>
                                        `;
                                    }).join('')}
                                </tbody>
                            </table>
                        </div>
                    `
                    : `<p class="text-[11px] text-slate-400 italic">Belum ada juri yang memasukkan nilai untuk nominasi ini.</p>`;

                return `
                    <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3" id="juryCard-${item.report_id}">
                        <div class="flex flex-wrap items-start justify-between gap-2">
                            <div>
                                <div class="flex flex-wrap items-center gap-2">
                                    <span class="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-extrabold">${item.nominee_code || `NOM-${item.report_id}`}</span>
                                    <span class="text-[11px] font-bold text-slate-500">${item.award_category}</span>
                                    ${calibrationBadge}
                                </div>
                                <h4 class="text-sm font-extrabold text-slate-900 mt-1">${item.project_title}</h4>
                                <p class="text-[11px] font-bold text-jci-blue">${item.chapter_name}</p>
                            </div>
                            <div class="text-right">
                                <div class="text-xs font-extrabold text-slate-900">Panel Avg: <span class="text-emerald-600">${item.avg_score} pts</span></div>
                                <div class="text-[10px] text-slate-400">${item.judge_count} Juri Menilai</div>
                            </div>
                        </div>

                        ${item.award_pitch ? `<p class="text-xs text-slate-600 bg-amber-50/60 border border-amber-200/70 p-3 rounded-xl italic">"${item.award_pitch}"</p>` : ''}

                        <div class="space-y-1.5">
                            <span class="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 block">Rekap Nilai Dewan Juri:</span>
                            ${juryScoreTableHtml}
                        </div>

                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                            ${secInputs}
                        </div>

                        <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-100">
                            <input type="text" id="juryComment-${item.report_id}" value="${item.my_score?.comments || ''}"
                                placeholder="Catatan penilaian juri (opsional)..."
                                class="flex-1 p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                            <button type="button" onclick="saveJuryScore(${item.report_id})"
                                class="px-4 py-2 bg-jci-blue hover:bg-jci-navy text-white font-extrabold text-xs rounded-xl cursor-pointer shrink-0">
                                <i class="fa-solid fa-gavel mr-1"></i> Simpan Skor Juri
                            </button>
                        </div>
                    </div>
                `;
            }).join('');
        }

        if (recapRes && recapRes.ok && recapEl) {
            const recaps = await recapRes.json();
            if (!recaps.length) {
                recapEl.innerHTML = `<div class="p-4 text-xs text-slate-400">Belum ada data peringkat award.</div>`;
            } else {
                recapEl.innerHTML = recaps.map(cat => `
                    <div class="bg-white p-4 rounded-2xl border border-slate-200 space-y-2">
                        <h4 class="text-xs font-extrabold text-jci-navy uppercase tracking-wide">${cat.category} (${cat.total_nominees} Nominasi)</h4>
                        <div class="divide-y divide-slate-100 text-xs">
                            ${cat.rankings.map(r => `
                                <div class="py-2 flex items-center justify-between gap-2">
                                    <div class="flex items-center gap-2 min-w-0">
                                        <span class="w-6 h-6 rounded-full flex items-center justify-center font-extrabold text-[11px] ${r.rank === 1 ? 'bg-amber-400 text-slate-900' : (r.rank <= 3 ? 'bg-slate-200 text-slate-800' : 'bg-slate-100 text-slate-500')}">#${r.rank}</span>
                                        <div class="truncate">
                                            <span class="font-extrabold text-slate-900">${r.chapter_name}</span>
                                            <span class="text-slate-500"> — ${r.project_title}</span>
                                        </div>
                                    </div>
                                    <div class="flex items-center gap-2 shrink-0">
                                        <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${r.predicate === 'WINNER' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}">${r.predicate}</span>
                                        <span class="font-extrabold text-jci-blue">${r.final_score} pts</span>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                `).join('');
            }
        }
    } catch (err) {
        console.error('Gagal memuat panel juri:', err);
        if (retryCount < 2) setTimeout(() => loadAwardJuryPanel(retryCount + 1), 400);
    }
}

export async function saveJuryScore(reportId) {
    const card = document.getElementById(`juryCard-${reportId}`);
    if (!card) return;

    const section_scores = {};
    card.querySelectorAll('input[data-sec-title]').forEach(inp => {
        section_scores[inp.dataset.secTitle] = parseFloat(inp.value || 0);
    });
    const comments = document.getElementById(`juryComment-${reportId}`)?.value || '';

    try {
        const res = await fetchAPI(`/governance/awards/${reportId}/jury-score`, {
            method: 'POST',
            body: JSON.stringify({ section_scores, comments })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Gagal menyimpan skor juri');
        showGovernanceToast(data.message || 'Skor juri berhasil disimpan.');
        await loadAwardJuryPanel();
        window.loadSecurityAuditLogs?.();
    } catch (err) {
        showGovernanceToast('Error: ' + err.message, 'error');
    }
}

Object.assign(window, {
    showGovernanceToast,
    showJuryLinkModal,
    closeJuryLinkModal,
    loadJuryTokensList,
    copyJuryShareLink,
    createNewJuryToken,
    toggleJuryToken,
    deleteJuryToken,
    loadAwardJuryPanel,
    saveJuryScore
});